import { Buffer as BufferClass, Shader as ShaderClass } from "vislite"

import type BufferType from "vislite/types/Buffer"
import type ShaderType from "vislite/types/Shader"

import type Camera3D from "./camera"
import type Scene3D from "./scene"
import { buildVertexData, VERTEX_STRIDE } from "./vertex-batch"
import { FRAGMENT_SHADER, VERTEX_SHADER } from "./shader-source"

export interface BatchLight {
    ambient: number
    intensity: number
    direction?: number[]
    color?: number[]
}

/**
 * WebGL 批次：所有图元共享一个交错缓冲，按三角形/线/点三段绘制。
 * Renderer3D 只负责场景与交互，这里只关心 GL 资源和 draw call。
 */
export default class WebGLBatch {

    private __shader: ShaderType | null = null
    private __buffer: BufferType | null = null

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

    render(scene: Scene3D, camera: Camera3D, light: BatchLight, dpr: number) {
        const gl = this.gl
        if (!this.__shader || !this.__buffer) return

        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        camera.update()

        const vertexData = buildVertexData(scene, true)

        if (vertexData.triangleCount + vertexData.lineCount + vertexData.pointCount > 0) {
            this.__buffer.use().write(new Float32Array(vertexData.data), gl.DYNAMIC_DRAW)
            this.__shader.use()

            const aPosition = this.__shader.attribute("aPosition")
            const aNormal = this.__shader.attribute("aNormal")
            const aColor = this.__shader.attribute("aColor")
            const aSize = this.__shader.attribute("aSize")

            this.__buffer.divide(aPosition, 3, VERTEX_STRIDE, 0)
            this.__buffer.divide(aNormal, 3, VERTEX_STRIDE, 3)
            this.__buffer.divide(aColor, 4, VERTEX_STRIDE, 6)
            this.__buffer.divide(aSize, 1, VERTEX_STRIDE, 10)

            const direction = light.direction || [0.4, 0.75, 0.5]
            const color = light.color || [1, 1, 1]
            this.__shader
                .matrix4("uMvp", camera.matrix())
                .vec3("uLight", direction[0], direction[1], direction[2])
                .vec3("uLightColor", color[0], color[1], color[2])
                .float("uAmbient", light.ambient)
                .float("uLightIntensity", light.intensity)
                .float("uPointScale", dpr)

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
    }

    dispose() {
        if (this.__shader) this.__shader.destroy()
        if (this.__buffer) this.__buffer.dispose()
        this.__shader = null
        this.__buffer = null
    }
}
