import { getWebGLContext } from "vislite"

import Camera3D from "./core/camera"
import Scene3D from "./core/scene"
import { buildAxes } from "./core/axes"
import AxesOverlay from "./core/axes-overlay"
import WebGLBatch from "./core/webgl-batch"
import TexturedBatch from "./core/textured-batch"
import { hitTest as hitTestProjected, projectScene } from "./core/hit"
import { addModelToScene } from "./core/model"
import ModelAnimationController from "./core/animation"

import type Renderer3DType from "../types/Renderer3D"
import type {
    Renderer3DAxesOptionsType,
    Renderer3DOptionsType,
    Renderer3DLightOptionsType,
    Renderer3DBoxOptionsType,
    Renderer3DPointOptionsType,
    Renderer3DLineOptionsType,
    Renderer3DMeshOptionsType,
    Renderer3DSurfaceOptionsType,
    Renderer3DModelOptionsType,
    Renderer3DHitType,
    Scene3DPrimitiveType
} from "../types/Renderer3D"
import type { ProjectedItem } from "./core/hit"
import type { ModelAssetType } from "../types/ModelAsset"

/**
 * WebGL 批次渲染器：
 * - 场景只收集图元，顶点拼装由 core/vertex-batch 负责；
 * - 拾取由 core/hit 负责，只缓存柱体与散点；
 * - 坐标轴文字用 DOM overlay，避免在 WebGL 里生成文字纹理。
 */
class Renderer3D implements Renderer3DType {

    el: HTMLElement

    width: number = 1
    height: number = 1
    dpr: number = 1

    canvas: HTMLCanvasElement | null = null
    gl: WebGLRenderingContext | null = null

    camera: Camera3D
    scene: Scene3D = new Scene3D()
    light = { ambient: 0.55, intensity: 0.65, direction: [0.4, 0.75, 0.5], color: [1, 1, 1] }

    private __batch: WebGLBatch | null = null
    private __texturedBatch: TexturedBatch | null = null
    private __projected: ProjectedItem[] = []

    private __axes: AxesOverlay | null = null

    constructor(el: HTMLElement, options: Renderer3DOptionsType = {}) {
        if (!el) {
            throw new Error("VISLite Renderer3D:The mount point requires an HTMLElement type but encountered null.")
        }

        this.el = el
        this.dpr = options.dpr !== undefined
            ? options.dpr
            : (options.pixelRatio !== undefined ? options.pixelRatio : 1)
        if (this.dpr <= 0) this.dpr = 1

        this.width = options.width !== undefined ? options.width : el.clientWidth
        this.height = options.height !== undefined ? options.height : el.clientHeight

        this.camera = new Camera3D(options.camera)
        this.camera.setSize(this.width, this.height)

        if (options.light) this.setLight(options.light)

        try {
            this.initWebGL(options)
        } catch (error) {
            // getWebGLContext 可能已经插入画布但还没返回给实例，失败时一并清掉。
            const stray = (this.el as any)._vislite_webgl_canvas_
            if (stray && stray.parentNode === this.el) {
                this.el.removeChild(stray)
            }
            delete (this.el as any)._vislite_webgl_canvas_

            this.dispose()
            throw new Error("VISLite Renderer3D: WebGL is not available. " +
                "This renderer no longer falls back to Canvas; check the device/browser WebGL support.")
        }
    }

    private initWebGL(options: Renderer3DOptionsType) {
        const gl = getWebGLContext(this.el, 1, "scaleToFill", {
            pixelRatio: this.dpr,
            prepend: options.prepend !== undefined ? options.prepend : true,
            zIndex: options.zIndex !== undefined ? options.zIndex : 0,
            context: options.context || {
                alpha: true,
                antialias: true,
                premultipliedAlpha: false
            }
        })

        this.gl = gl
        this.canvas = gl.canvas as HTMLCanvasElement
        this.canvas.style.position = "absolute"
        this.canvas.style.left = "0"
        this.canvas.style.top = "0"

        this.__batch = new WebGLBatch(gl)

        this.resize(this.width, this.height)
    }

    resize(width?: number, height?: number) {
        const nextWidth = width !== undefined ? width : this.el.clientWidth
        const nextHeight = height !== undefined ? height : this.el.clientHeight

        this.width = nextWidth
        this.height = nextHeight
        this.camera.setSize(nextWidth, nextHeight)
        this.__projected = []

        if (this.canvas && this.gl) {
            const pixelWidth = Math.max(1, Math.round(nextWidth * this.dpr))
            const pixelHeight = Math.max(1, Math.round(nextHeight * this.dpr))

            this.canvas.style.width = nextWidth + "px"
            this.canvas.style.height = nextHeight + "px"
            this.canvas.width = pixelWidth
            this.canvas.height = pixelHeight

            this.gl.viewport(0, 0, pixelWidth, pixelHeight)
        }

        if (this.__axes) this.__axes.resize(nextWidth, nextHeight)

        return this
    }

    begin() {
        this.scene.clear()
        this.__projected = []
        if (this.__axes) this.__axes.clear()
        return this
    }

    addBox(options: Renderer3DBoxOptionsType) {
        this.scene.addBox(options)
        return this
    }

    addPoint(options: Renderer3DPointOptionsType) {
        this.scene.addPoint(options)
        return this
    }

    addLine(options: Renderer3DLineOptionsType) {
        this.scene.addLine(options)
        return this
    }

    addMesh(options: Renderer3DMeshOptionsType) {
        this.scene.addMesh(options)
        return this
    }

    addSurface(options: Renderer3DSurfaceOptionsType) {
        this.scene.addSurface(options)
        return this
    }

    /** 最近一次 add 方法产生的图元，便于保存句柄后更新或删除。 */
    get lastPrimitive(): Scene3DPrimitiveType | null {
        const primitives = this.scene.primitives
        return primitives.length > 0 ? primitives[primitives.length - 1] : null
    }

    getPrimitive(index: number): Scene3DPrimitiveType | null {
        return this.scene.primitives[index] || null
    }

    /**
     * 原地修改一个图元字段并清空拾取缓存；下一次 render() 会按新字段重建批次。
     * 不要修改 kind；需要换类型时请 remove 后重新 add。
     */
    update<T extends Scene3DPrimitiveType>(primitive: T, patch: Partial<Omit<T, "kind">>) {
        if (this.scene.primitives.indexOf(primitive) < 0) {
            throw new Error("Renderer3D.update: primitive is not in the current scene.")
        }

        if (primitive.kind === "mesh") {
            const nextTexture = (patch as any).texture !== undefined
                ? (patch as any).texture
                : primitive.texture
            const nextUvs = (patch as any).uvs !== undefined
                ? (patch as any).uvs
                : primitive.uvs
            if (nextTexture && !nextUvs) {
                throw new Error("Renderer3D.update: mesh uvs are required when texture is provided.")
            }
        }

        Object.assign(primitive, patch)
        if (patch.opacity !== undefined) {
            const opacity = Number(patch.opacity)
            primitive.opacity = opacity < 0 ? 0 : (opacity > 1 ? 1 : opacity)
        }

        this.__projected = []
        return this
    }

    /** 按图元引用或数组下标删除；下次 render() 生效。 */
    remove(primitiveOrIndex: Scene3DPrimitiveType | number) {
        const primitives = this.scene.primitives
        const index = typeof primitiveOrIndex === "number"
            ? primitiveOrIndex
            : primitives.indexOf(primitiveOrIndex)

        if (index >= 0 && index < primitives.length) {
            primitives.splice(index, 1)
            this.__projected = []
        }
        return this
    }

    /**
     * 把 ModelAsset 的网格挂到当前场景；通常紧接着 gltf.load() 使用。
     * 不会清空已有图元，节点矩阵在加入时烘焙成世界坐标。
     */
    addModel(asset: ModelAssetType, options: Renderer3DModelOptionsType = {}) {
        addModelToScene(this.scene, asset, options)
        return this
    }

    /**
     * 播放 ModelAsset 里的节点 TRS 动画。控制器需要业务在渲染循环里调用
     * `controller.update(deltaSeconds)`；它只替换自己加入的图元，不清空场景。
     */
    addAnimatedModel(asset: ModelAssetType, options: Renderer3DModelOptionsType = {}) {
        return new ModelAnimationController(this.scene, asset, options)
    }

    /**
     * 坐标轴只添加折线；刻度文字稍后由 render() 投影到 DOM overlay。
     * 每帧调用一次即可，和 begin() 的节奏保持一致。
     */
    addAxes(options: Renderer3DAxesOptionsType = {}) {
        const axes = buildAxes(options)

        for (let i = 0; i < axes.lines.length; i++) {
            this.scene.addLine(axes.lines[i])
        }

        if (!this.__axes) {
            this.__axes = new AxesOverlay(this.el, this.width, this.height)
        }
        this.__axes.setLabels(axes.labels, {
            color: options.labelColor || "#aeb9c8",
            fontSize: options.fontSize || 11
        })

        return this
    }

    setLight(light?: Renderer3DLightOptionsType) {
        if (!light) return this

        if (typeof light.ambient === "number") {
            this.light.ambient = light.ambient
        } else if (light.ambient && light.ambient.intensity !== undefined) {
            this.light.ambient = light.ambient.intensity
        }

        if (light.intensity !== undefined) {
            this.light.intensity = light.intensity
        } else if (light.main && light.main.intensity !== undefined) {
            this.light.intensity = light.main.intensity
        }

        if (Array.isArray(light.direction) && light.direction.length >= 3) {
            const direction = [
                Number(light.direction[0]) || 0,
                Number(light.direction[1]) || 0,
                Number(light.direction[2]) || 0
            ]
            // 零向量会让着色器里的 normalize 得到 NaN，保留上一方向更安全。
            if (Math.hypot(direction[0], direction[1], direction[2]) > 1e-6) {
                this.light.direction = direction
            }
        }
        if (Array.isArray(light.color) && light.color.length >= 3) {
            this.light.color = [
                Number(light.color[0]) || 0,
                Number(light.color[1]) || 0,
                Number(light.color[2]) || 0
            ]
        }

        return this
    }

    render() {
        this.renderWebGL()
        return this
    }

    private __hasTextured() {
        for (let i = 0; i < this.scene.primitives.length; i++) {
            const primitive = this.scene.primitives[i]
            if (primitive.kind === "box" || primitive.kind === "mesh") {
                if (primitive.texture) return true
            }
        }
        return false
    }

    private renderWebGL() {
        if (!this.__batch) return

        this.__batch.render(this.scene, this.camera, this.light, this.dpr)
        if (this.__hasTextured() && this.gl) {
            if (!this.__texturedBatch) this.__texturedBatch = new TexturedBatch(this.gl)
            this.__texturedBatch.render(this.scene, this.camera, this.light)
        }

        this.__projected = projectScene(this.scene, this.camera)
        if (this.__axes) this.__axes.update(this.camera, this.scene)
    }

    project(x: number, y: number, z: number) {
        this.camera.update()
        return this.camera.project(x, y, z)
    }

    hitTest(x: number, y: number): Renderer3DHitType | null {
        return hitTestProjected(this.__projected, x, y, this.camera)
    }

    dispose() {
        const gl = this.gl

        if (this.__batch) {
            this.__batch.dispose()
            this.__batch = null
        }
        if (this.__texturedBatch) {
            this.__texturedBatch.dispose()
            this.__texturedBatch = null
        }

        if (this.__axes) {
            this.__axes.dispose()
            this.__axes = null
        }

        if (this.canvas) {
            if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas)

            const el = this.el as any
            if (el._vislite_webgl_canvas_ === this.canvas) delete el._vislite_webgl_canvas_
            if (el._vislite_canvas_ === this.canvas) delete el._vislite_canvas_
        }

        if (gl) {
            try {
                const ext = gl.getExtension("WEBGL_lose_context")
                if (ext) ext.loseContext()
            } catch (e) {
                // 上下文丢失失败不影响资源清理
            }
        }

        this.gl = null
        this.canvas = null
        this.scene.clear()
        this.__projected = []
        return this
    }
}

export default Renderer3D
