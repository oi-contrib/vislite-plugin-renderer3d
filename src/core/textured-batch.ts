import { Buffer as BufferClass, Shader as ShaderClass } from "vislite"

import type BufferType from "vislite/types/Buffer"
import type ShaderType from "vislite/types/Shader"

import type Camera3D from "./camera"
import type Scene3D from "./scene"
import type { Scene3DPrimitiveType, Scene3DBoxPrimitiveType, Scene3DMeshPrimitiveType } from "../../types/Renderer3D"
import parseColor from "./color"
import { highlightTint } from "./highlight"
import type { HighlightStyleType } from "./highlight"
import { primitiveSphere } from "./vertex-batch"
import { applyNormal, applyTransform, hasTransform } from "./transform"
import { TEXTURE_FRAGMENT_SHADER, TEXTURE_VERTEX_SHADER } from "./texture-shader"

/** 贴图顶点：position(3) + normal(3) + color(4) + size(1) + uv(2)。 */
const TEXTURE_STRIDE = 13

interface TextureData {
    data: number[]
    count: number
}

/**
 * 贴图图元的高亮：纹理已经带颜色，因此只做"乘系数 + 调透明度 + 放大"，
 * 不去改图元本身的 color / opacity 字段。
 */
interface TexturePaint {
    tint: number[]
    opacity: number
    place(point: number[]): number[]
}

function paintOf(primitive: Scene3DPrimitiveType, style: HighlightStyleType | null): TexturePaint {
    if (!style) {
        return {
            tint: [1, 1, 1],
            opacity: primitive.opacity,
            place: function (point) { return point }
        }
    }

    let center: number[] | null = null
    if (style.grow > 0) {
        const sphere = primitiveSphere(primitive)
        center = sphere ? sphere.center : null
    }
    const factor = 1 + style.grow

    return {
        tint: highlightTint(style),
        opacity: style.opacity === null ? primitive.opacity : style.opacity,
        place: function (point) {
            if (!center) return point
            return [
                center[0] + (point[0] - center[0]) * factor,
                center[1] + (point[1] - center[1]) * factor,
                center[2] + (point[2] - center[2]) * factor
            ]
        }
    }
}

// 顶点色在着色器里是"乘数"：允许超过 255（即 >1 的系数），
// 否则白色底色的贴图乘 1.22 会被夹回 1.0，高亮就看不出来了
function tinted(rgba: number[], paint: TexturePaint) {
    return [
        rgba[0] * paint.tint[0],
        rgba[1] * paint.tint[1],
        rgba[2] * paint.tint[2],
        rgba[3]
    ]
}

const textures = new WeakMap<TexImageSource, WebGLTexture>()

function isPowerOfTwo(value: number) {
    return value > 0 && (value & (value - 1)) === 0
}

function nextPowerOfTwo(value: number) {
    let size = 1
    while (size < value) size *= 2
    return size
}

function uploadSource(image: TexImageSource) {
    const width = (image as any).width as number
    const height = (image as any).height as number
    if (!width || !height || (isPowerOfTwo(width) && isPowerOfTwo(height))) return image

    // WebGL1 的 REPEAT 只对 2 的幂纹理有效；地面图 168×168 先补到 256×256。
    const canvas = document.createElement("canvas")
    canvas.width = nextPowerOfTwo(width)
    canvas.height = nextPowerOfTwo(height)
    const context = canvas.getContext("2d")
    if (!context) return image
    context.drawImage(image as CanvasImageSource, 0, 0, canvas.width, canvas.height)
    return canvas
}

function getTexture(gl: WebGLRenderingContext, image: TexImageSource): WebGLTexture | null {
    const cached = textures.get(image)
    if (cached) {
        gl.bindTexture(gl.TEXTURE_2D, cached)
        return cached
    }

    const texture = gl.createTexture()
    if (!texture) return null

    // UNPACK_FLIP_Y_WEBGL 是全局 pixelStore 状态，上传完必须还原，
    // 否则后面业务自己创建的纹理会被莫名其妙地翻转。
    const previousFlipY = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL)

    try {
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, uploadSource(image))
        // 允许地面等大面积平面用大于 1 的 UV 平铺。
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    } catch (error) {
        gl.deleteTexture(texture)
        return null
    } finally {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, previousFlipY ? 1 : 0)
    }

    textures.set(image, texture)
    return texture
}

function pushVertex(target: number[], point: number[], normal: number[], rgba: number[], opacity: number, uv: number[]) {
    target.push(
        point[0], point[1], point[2],
        normal[0], normal[1], normal[2],
        rgba[0] / 255, rgba[1] / 255, rgba[2] / 255, rgba[3] / 255 * opacity,
        0,
        uv[0], uv[1]
    )
}

function buildBoxData(scene: Scene3D, primitive: Scene3DBoxPrimitiveType, paint: TexturePaint): TextureData {
    const data: number[] = []
    const rgba = tinted(parseColor(primitive.color), paint)
    const faces = scene.getBoxFaces(primitive)
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
    const indices = [0, 1, 2, 0, 2, 3]
    const transform = primitive.transform
    const moved = hasTransform(transform)

    for (let f = 0; f < faces.length; f++) {
        const face = faces[f]
        const normal = moved ? applyNormal(face.normal, transform!) : face.normal
        for (let i = 0; i < indices.length; i++) {
            const raw = face.points[indices[i]]
            const point = moved ? applyTransform(raw, transform!) : raw
            pushVertex(data, paint.place(point), normal, rgba, paint.opacity, uv[indices[i]])
        }
    }

    return { data: data, count: data.length / TEXTURE_STRIDE }
}

function buildMeshData(primitive: Scene3DMeshPrimitiveType, paint: TexturePaint): TextureData {
    const data: number[] = []
    const vertices = primitive.vertices
    const uvs = primitive.uvs || []
    const transform = primitive.transform
    const moved = hasTransform(transform)
    let count = 0

    for (let v = 0; v < vertices.length; v += 3) {
        const raw0 = vertices[v]
        const raw1 = vertices[v + 1]
        const raw2 = vertices[v + 2]
        if (!raw0 || !raw1 || !raw2) break

        const p0 = moved ? applyTransform(raw0, transform!) : raw0
        const p1 = moved ? applyTransform(raw1, transform!) : raw1
        const p2 = moved ? applyTransform(raw2, transform!) : raw2

        // 没有显式法线时用世界坐标的三角面绕序计算，旋转/非等比缩放后方向才正确。
        let faceNormal = [0, 1, 0]
        if (!primitive.normals) {
            const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2]
            const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2]
            const nx = ay * bz - az * by
            const ny = az * bx - ax * bz
            const nz = ax * by - ay * bx
            const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
            faceNormal = [nx / length, ny / length, nz / length]
        }

        const points = [p0, p1, p2]
        for (let k = 0; k < 3; k++) {
            // 有显式法线时，它还在本地空间，需要跟随 transform；
            // 没有显式法线时，faceNormal 已经由世界坐标算好，不能再变换第二次。
            let normal = faceNormal
            if (primitive.normals) {
                const rawNormal = primitive.normals[v + k]
                normal = (moved && rawNormal) ? applyNormal(rawNormal, transform!) : (rawNormal || faceNormal)
            }

            const rgba = tinted(parseColor(primitive.colors[v + k] || primitive.color), paint)
            pushVertex(data, paint.place(points[k]), normal, rgba, paint.opacity, uvs[v + k] || [0, 0])
            count++
        }
    }

    return { data: data, count: count }
}

/**
 * 带贴图的图元按纹理逐次 draw。纹理数量通常很少，机房这类小场景
 * 用逐图元 draw 换取实现简单，也避免为一个批次引入多纹理槽位。
 */
export default class TexturedBatch {

    private __shader: ShaderType | null = null
    private __buffer: BufferType | null = null
    // 复用同一块 Float32Array，尺寸未变化时不再逐帧分配
    private __vertices: Float32Array | null = null

    constructor(gl: WebGLRenderingContext) {
        this.gl = gl
        this.__shader = new ShaderClass(gl).compile(TEXTURE_VERTEX_SHADER, TEXTURE_FRAGMENT_SHADER)
        this.__buffer = new BufferClass(gl)
    }

    gl: WebGLRenderingContext

    render(
        scene: Scene3D,
        camera: Camera3D,
        light: { ambient: number, intensity: number, direction?: number[], color?: number[] },
        style?: (primitive: Scene3DPrimitiveType) => HighlightStyleType | null
    ) {
        const gl = this.gl
        if (!this.__shader || !this.__buffer) return

        camera.update()
        this.__shader.use()
        const direction = light.direction || [0.4, 0.75, 0.5]
        const color = light.color || [1, 1, 1]
        this.__shader
            .matrix4("uMvp", camera.matrix())
            .vec3("uLight", direction[0], direction[1], direction[2])
            .vec3("uLightColor", color[0], color[1], color[2])
            .float("uAmbient", light.ambient)
            .float("uLightIntensity", light.intensity)
            .int("uTexture", 0)

        for (let i = 0; i < scene.primitives.length; i++) {
            const primitive = scene.primitives[i]
            if (primitive.kind !== "box" && primitive.kind !== "mesh") continue
            if (!primitive.texture) continue

            let result: TextureData | null = null
            const paint = paintOf(primitive, style ? style(primitive) : null)
            if (primitive.kind === "box" && primitive.height > 0) {
                result = buildBoxData(scene, primitive, paint)
            } else if (primitive.kind === "mesh") {
                result = buildMeshData(primitive, paint)
            }
            if (!result || result.count === 0) continue

            const texture = getTexture(gl, primitive.texture)
            if (!texture) continue

            let vertices = this.__vertices
            if (!vertices || vertices.length !== result.data.length) {
                vertices = this.__vertices = new Float32Array(result.data.length)
            }
            for (let k = 0; k < result.data.length; k += 1) vertices[k] = result.data[k]

            this.__buffer.use().write(vertices, gl.DYNAMIC_DRAW)
            const aPosition = this.__shader.attribute("aPosition")
            const aNormal = this.__shader.attribute("aNormal")
            const aColor = this.__shader.attribute("aColor")
            const aUv = this.__shader.attribute("aUv")

            this.__buffer.divide(aPosition, 3, TEXTURE_STRIDE, 0)
            this.__buffer.divide(aNormal, 3, TEXTURE_STRIDE, 3)
            this.__buffer.divide(aColor, 4, TEXTURE_STRIDE, 6)
            this.__buffer.divide(aUv, 2, TEXTURE_STRIDE, 11)

            gl.drawArrays(gl.TRIANGLES, 0, result.count)
        }
    }

    dispose() {
        if (this.__shader) this.__shader.destroy()
        if (this.__buffer) this.__buffer.dispose()
        this.__shader = null
        this.__buffer = null
    }
}
