import { Buffer as BufferClass, Shader as ShaderClass } from "vislite"

import type BufferType from "vislite/types/Buffer"
import type ShaderType from "vislite/types/Shader"

import type Camera3D from "./camera"
import type Scene3D from "./scene"
import type { Scene3DBoxPrimitiveType, Scene3DMeshPrimitiveType } from "../../types/Renderer3D"
import parseColor from "./color"
import { TEXTURE_FRAGMENT_SHADER, TEXTURE_VERTEX_SHADER } from "./texture-shader"

/** 贴图顶点：position(3) + normal(3) + color(4) + size(1) + uv(2)。 */
const TEXTURE_STRIDE = 13

interface TextureData {
    data: number[]
    count: number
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

function buildBoxData(scene: Scene3D, primitive: Scene3DBoxPrimitiveType): TextureData {
    const data: number[] = []
    const rgba = parseColor(primitive.color)
    const faces = scene.getBoxFaces(primitive)
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
    const indices = [0, 1, 2, 0, 2, 3]

    for (let f = 0; f < faces.length; f++) {
        const face = faces[f]
        for (let i = 0; i < indices.length; i++) {
            pushVertex(data, face.points[indices[i]], face.normal, rgba, primitive.opacity, uv[indices[i]])
        }
    }

    return { data: data, count: data.length / TEXTURE_STRIDE }
}

function buildMeshData(primitive: Scene3DMeshPrimitiveType): TextureData {
    const data: number[] = []
    const vertices = primitive.vertices
    const uvs = primitive.uvs || []
    let count = 0

    for (let v = 0; v < vertices.length; v += 3) {
        const p0 = vertices[v]
        const p1 = vertices[v + 1]
        const p2 = vertices[v + 2]
        if (!p0 || !p1 || !p2) break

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
            const normal = primitive.normals ? primitive.normals[v + k] : faceNormal
            const rgba = parseColor(primitive.colors[v + k] || primitive.color)
            pushVertex(data, points[k], normal || faceNormal, rgba, primitive.opacity, uvs[v + k] || [0, 0])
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

    constructor(gl: WebGLRenderingContext) {
        this.gl = gl
        this.__shader = new ShaderClass(gl).compile(TEXTURE_VERTEX_SHADER, TEXTURE_FRAGMENT_SHADER)
        this.__buffer = new BufferClass(gl)
    }

    gl: WebGLRenderingContext

    render(scene: Scene3D, camera: Camera3D, light: { ambient: number, intensity: number, direction?: number[], color?: number[] }) {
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
            if (primitive.kind === "box" && primitive.height > 0) {
                result = buildBoxData(scene, primitive)
            } else if (primitive.kind === "mesh") {
                result = buildMeshData(primitive)
            }
            if (!result || result.count === 0) continue

            const texture = getTexture(gl, primitive.texture)
            if (!texture) continue

            this.__buffer.use().write(new Float32Array(result.data), gl.DYNAMIC_DRAW)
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
