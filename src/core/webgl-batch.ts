import { Buffer as BufferClass, Shader as ShaderClass } from "vislite"

import type BufferType from "vislite/types/Buffer"
import type ShaderType from "vislite/types/Shader"

import type Camera3D from "./camera"
import type Scene3D from "./scene"
import { buildShadowData, buildVertexData, VERTEX_STRIDE } from "./vertex-batch"
import type { VertexData } from "./vertex-batch"
import type { HighlightStyleType } from "./highlight"
import type { Scene3DPrimitiveType } from "../../types/Renderer3D"
import { FRAGMENT_SHADER, VERTEX_SHADER } from "./shader-source"
import parseColor from "./color"

export interface BatchLight {
    ambient: number
    intensity: number
    direction?: number[]
    color?: number[]
}

export interface BatchFog {
    color?: string
    near?: number
    far?: number
}

export interface BatchShadow {
    plane?: number
    opacity?: number
    color?: string
}

export interface BatchOptions {
    fog?: BatchFog | null
    shadow?: BatchShadow | null
    cull?: boolean
    width?: number
    height?: number
    /** 悬停 / 选中的高亮样式：返回 null 表示这个图元不改样式 */
    style?: (primitive: Scene3DPrimitiveType) => HighlightStyleType | null
}

/**
 * WebGL 批次：所有图元共享一个交错缓冲。
 * 每帧按「平面阴影 -> 不透明 -> 半透明（远到近）」的顺序画，
 * 半透明用 depthMask(false) 叠加，避免透明物体之间互相遮挡出错。
 */
export default class WebGLBatch {

    private __shader: ShaderType | null = null
    private __buffer: BufferType | null = null
    // 每帧复用同一块 Float32Array，避免稳定场景下反复分配（顶点数变化时才重建）
    private __vertices: Float32Array | null = null

    constructor(gl: WebGLRenderingContext) {
        this.gl = gl
        this.__shader = new ShaderClass(gl).compile(VERTEX_SHADER, FRAGMENT_SHADER)
        this.__buffer = new BufferClass(gl)

        gl.enable(gl.DEPTH_TEST)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        gl.clearColor(0, 0, 0, 0)
    }

    gl: WebGLRenderingContext

    render(scene: Scene3D, camera: Camera3D, light: BatchLight, dpr: number, options: BatchOptions = {}) {
        const gl = this.gl
        if (!this.__shader || !this.__buffer) return

        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        camera.update()

        // 必须先切到自己的 program，再写 uniform（否则 uniform 会落到别的 program 上）
        this.__shader.use()

        const width = options.width || camera.width
        const height = options.height || camera.height
        const direction = light.direction || [0.4, 0.75, 0.5]
        const color = light.color || [1, 1, 1]

        this.__shader
            .matrix4("uMvp", camera.matrix())
            .matrix4("uView", this.__viewValues(camera))
            .vec3("uLight", direction[0], direction[1], direction[2])
            .vec3("uLightColor", color[0], color[1], color[2])
            .float("uAmbient", light.ambient)
            .float("uLightIntensity", light.intensity)
            .float("uPointScale", dpr)

        this.__applyFog(options.fog)

        // 1) 不透明：三角形/线/点三段连续绘制
        const opaque = buildVertexData(scene, true, {
            transparent: false,
            camera: camera,
            width: width,
            height: height,
            cull: options.cull === true,
            style: options.style
        })

        gl.enable(gl.DEPTH_TEST)
        gl.depthMask(true)
        this.__draw(opaque, camera, dpr)

        // 2) 半透明：按深度从远到近，关闭深度写入；平面阴影作为半透明几何插在最前
        let transparent = buildVertexData(scene, true, {
            transparent: true,
            camera: camera,
            width: width,
            height: height,
            cull: options.cull === true,
            style: options.style
        })

        if (options.shadow) {
            const shadowData = buildShadowData(scene, camera, {
                plane: options.shadow.plane,
                opacity: options.shadow.opacity,
                color: options.shadow.color,
                light: direction
            })

            if (shadowData.triangleCount > 0) {
                // 走和其他半透明几何同一条通道，才不会被地面深度挡掉
                transparent = {
                    data: shadowData.data.concat(transparent.data),
                    triangleCount: shadowData.triangleCount + transparent.triangleCount,
                    lineCount: transparent.lineCount,
                    pointCount: transparent.pointCount
                }
            }
        }

        if (transparent.triangleCount + transparent.lineCount + transparent.pointCount > 0) {
            gl.depthMask(false)
            this.__draw(transparent, camera, dpr)
            gl.depthMask(true)
        }
    }

    private __viewValues(camera: Camera3D) {
        // vislite/camera 的 view() 直接返回列主序数组
        return camera.orbit.view().value()
    }

    private __applyFog(fog?: BatchFog | null) {
        if (!this.__shader) return

        if (!fog || fog.far === undefined || fog.far <= 0) {
            this.__shader.vec3("uFogColor", 0, 0, 0).float("uFogNear", 0).float("uFogFar", 0)
            return
        }

        const rgb = parseColor(fog.color || "#ffffff")
        this.__shader
            .vec3("uFogColor", rgb[0] / 255, rgb[1] / 255, rgb[2] / 255)
            .float("uFogNear", fog.near === undefined ? 0 : fog.near)
            .float("uFogFar", fog.far)
    }

    private __draw(vertexData: VertexData, camera: Camera3D, dpr: number) {
        const gl = this.gl
        if (!this.__shader || !this.__buffer) return

        const total = vertexData.triangleCount + vertexData.lineCount + vertexData.pointCount
        if (total <= 0) return

        const data = vertexData.data
        let vertices = this.__vertices
        if (!vertices || vertices.length !== data.length) {
            vertices = this.__vertices = new Float32Array(data.length)
        }
        for (let i = 0; i < data.length; i += 1) vertices[i] = data[i]

        this.__buffer.use().write(vertices, gl.DYNAMIC_DRAW)
        this.__shader.use()

        const aPosition = this.__shader.attribute("aPosition")
        const aNormal = this.__shader.attribute("aNormal")
        const aColor = this.__shader.attribute("aColor")
        const aSize = this.__shader.attribute("aSize")

        this.__buffer.divide(aPosition, 3, VERTEX_STRIDE, 0)
        this.__buffer.divide(aNormal, 3, VERTEX_STRIDE, 3)
        this.__buffer.divide(aColor, 4, VERTEX_STRIDE, 6)
        this.__buffer.divide(aSize, 1, VERTEX_STRIDE, 10)

        this.__shader.matrix4("uMvp", camera.matrix()).float("uPointScale", dpr)

        let offset = 0
        if (vertexData.triangleCount > 0) {
            gl.drawArrays(gl.TRIANGLES, offset, vertexData.triangleCount)
            offset += vertexData.triangleCount
        }
        if (vertexData.lineCount > 0) {
            gl.drawArrays(gl.LINES, offset, vertexData.lineCount)
            offset += vertexData.lineCount
        }
        if (vertexData.pointCount > 0) {
            gl.drawArrays(gl.POINTS, offset, vertexData.pointCount)
        }
    }

    dispose() {
        if (this.__shader) this.__shader.destroy()
        if (this.__buffer) this.__buffer.dispose()
        this.__shader = null
        this.__buffer = null
    }
}
