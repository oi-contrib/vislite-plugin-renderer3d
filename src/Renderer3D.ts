import { getWebGLContext } from "vislite"
import orbitControl from "vislite/orbit"

import Camera3D from "./core/camera"
import Scene3D from "./core/scene"
import Group3D from "./core/group"
import { buildAxes } from "./core/axes"
import AxesOverlay from "./core/axes-overlay"
import LabelOverlay from "./core/labels"
import WebGLBatch from "./core/webgl-batch"
import TexturedBatch from "./core/textured-batch"
import { hitTest as hitTestProjected, projectScene, raycast as raycastScene } from "./core/hit"
import { addModelToScene } from "./core/model"
import ModelAnimationController from "./core/animation"
import { boundsOfPoints, worldBounds } from "./core/bounds"
import { resolveHighlight } from "./core/highlight"
import type { HighlightStyleType } from "./core/highlight"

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
    Renderer3DGeometryOptionsType,
    Renderer3DInstancesOptionsType,
    Renderer3DInstanceType,
    Renderer3DGroupOptionsType,
    Renderer3DLabelOptionsType,
    Renderer3DFogOptionsType,
    Renderer3DShadowOptionsType,
    Renderer3DControlsOptionsType,
    Renderer3DHighlightOptionsType,
    Renderer3DHighlightStyleType,
    Scene3DPrimitiveType
} from "../types/Renderer3D"
import type { ProjectedItem } from "./core/hit"
import type { ModelAssetType } from "../types/ModelAsset"
import type { GeometryDataType } from "./core/geometry"

/**
 * WebGL 批次渲染器：
 * - 场景只收集图元，顶点拼装由 core/vertex-batch 负责；
 * - 拾取由 core/hit 负责，只缓存柱体与散点；
 * - 相机、轨道交互、拾取数学、颜色都来自 vislite，渲染器本身只做场景与批次。
 * - 坐标轴与标签文字用 DOM overlay，避免在 WebGL 里生成文字纹理。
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

    /** 视锥剔除开关，默认关闭；打开后完全出画的图元不再进缓冲 */
    cull: boolean = false

    private __batch: WebGLBatch | null = null
    private __texturedBatch: TexturedBatch | null = null
    private __projected: ProjectedItem[] = []
    private __projectedSceneVersion: number = -1
    private __projectedCameraMatrix: number[] | null = null

    private __axes: AxesOverlay | null = null
    private __labels: LabelOverlay | null = null

    private __fog: Renderer3DFogOptionsType | null = null
    private __shadow: Renderer3DShadowOptionsType | null = null
    private __controls: { destroy(): void, enable(): any, disable(): any } | null = null

    /** 高亮样式（已归一化），null 表示这一类不做任何改动 */
    private __hoverStyle: HighlightStyleType | null = null
    private __selectStyle: HighlightStyleType | null = null
    private __highlightRedraw: boolean = true

    private __hoverPrim: Scene3DPrimitiveType | null = null
    private __hoverHit: Renderer3DHitType | null = null
    private __selectPrim: Scene3DPrimitiveType | null = null
    private __selectHit: Renderer3DHitType | null = null

    constructor(el: HTMLElement, options: Renderer3DOptionsType = {}) {
        if (!el) {
            throw new Error("VISLite Renderer3D:The mount point requires an HTMLElementType but encountered null.")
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

        if (options.fog) this.setFog(options.fog)
        if (options.shadow) this.setShadow(options.shadow)
        if (options.cull !== undefined) this.cull = options.cull === true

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

            // 真正的失败原因（例如 WebGL 上下文创建失败）先打到控制台，方便排查
            if (typeof console !== "undefined" && console.error) console.error(error)

            throw new Error("VISLite Renderer3D: WebGL is not available. " +
                "This renderer no longer falls back to Canvas; check the device/browser WebGL support.")
        }

        // 构造参数里给了 controls 就直接挂上鼠标交互
        if (options.controls) {
            this.attachControls(options.controls === true ? {} : options.controls)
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
                premultipliedAlpha: false,
                preserveDrawingBuffer: true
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
        if (this.__labels) this.__labels.resize(nextWidth, nextHeight)

        return this
    }

    begin() {
        this.scene.clear()
        this.__projected = []
        // 场景重建后旧的图元引用已经失效，顺手清掉高亮状态
        this.__hoverPrim = null
        this.__hoverHit = null
        this.__selectPrim = null
        this.__selectHit = null
        if (this.__axes) this.__axes.clear()
        if (this.__labels) this.__labels.clear()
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

    /**
     * 加入一份 vislite/geometry 几何（box / sphere / cone / capsule / tube / lathe / torusKnot / heightmap…）
     * options 里可以直接给 transform：{ position, rotation, scale }，不必自己算顶点坐标。
     */
    addGeometry(source: GeometryDataType, options: Renderer3DGeometryOptionsType = {}) {
        this.scene.addGeometry(source, options)
        return this
    }

    /**
     * 同一份几何铺多个实例（林海、塔群、护栏这类重复结构），一次 draw call 画完。
     */
    addInstances(source: GeometryDataType, instances: Renderer3DInstanceType[], options: Renderer3DInstancesOptionsType = {}) {
        this.scene.addInstances(source, instances, options)
        return this
    }

    /**
     * 建一个可复用的枢轴 / 分组。position 就是枢轴，组内子图元用本地坐标添加；
     * 之后改 group 的 rotation / scale，整组零件会绕枢轴一起动，适合关节、车门、机械臂。
     */
    addGroup(options: Renderer3DGroupOptionsType = {}) {
        return new Group3D(this, options)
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
            // 用 in 判断字段是否被显式传入：texture: undefined 表示移除贴图，
            // 而 uvs: undefined 仍应视为“改成了没有 UV”，不能回退到旧值。
            const nextTexture = "texture" in (patch as any)
                ? (patch as any).texture
                : primitive.texture
            const nextUvs = "uvs" in (patch as any)
                ? (patch as any).uvs
                : primitive.uvs
            if (nextTexture && !nextUvs) {
                throw new Error("Renderer3D.update: mesh uvs are required when texture is provided.")
            }
            if (nextTexture && nextUvs && (patch as any).vertices !== undefined &&
                nextUvs.length !== (patch as any).vertices.length) {
                throw new Error("Renderer3D.update: mesh uvs must match vertices when texture is provided.")
            }
        }

        Object.assign(primitive, patch)
        if (patch.opacity !== undefined) {
            const opacity = Number(patch.opacity)
            primitive.opacity = !Number.isFinite(opacity)
                ? 1
                : (opacity < 0 ? 0 : (opacity > 1 ? 1 : opacity))
        }

        // mesh / line 的颜色存在逐顶点 colors 里；只改 color 时必须同步铺开，
        // 否则渲染仍会优先读到旧的 colors，页面上看不到变化。
        if (!(patch as any).colors) {
            if (primitive.kind === "mesh" &&
                ((patch as any).color !== undefined || (patch as any).vertices !== undefined)) {
                primitive.colors = primitive.vertices.map(function () { return primitive.color })
            } else if (primitive.kind === "line" && (patch as any).color !== undefined) {
                primitive.colors = primitive.points.map(function () { return primitive.color })
            }
        }

        // 改了顶点就必须重算本地包围盒，否则 fitView / hover 预筛还在用旧范围。
        if (primitive.kind === "mesh" && Array.isArray((patch as any).vertices)) {
            primitive.bounds = boundsOfPoints(primitive.vertices)
        }

        this.scene.touch()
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
            const removed = primitives[index]
            primitives.splice(index, 1)
            if (this.__hoverPrim === removed) {
                this.__hoverPrim = null
                this.__hoverHit = null
            }
            if (this.__selectPrim === removed) {
                this.__selectPrim = null
                this.__selectHit = null
            }
            this.scene.touch()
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

    /**
     * 加一条正对屏幕的文字标签（billboard 文字），位置是三维世界坐标。
     * 不会清空已有图元；每帧由 render() 更新位置。
     */
    addLabel(text: string, options: Renderer3DLabelOptionsType = {}) {
        if (!this.__labels) {
            this.__labels = new LabelOverlay(this.el, this.width, this.height)
        }

        this.__labels.add({
            text: text,
            x: options.x || 0,
            y: options.y || 0,
            z: options.z || 0,
            color: options.color,
            fontSize: options.fontSize,
            background: options.background,
            offset: options.offset,
            clip: options.clip,
            userData: options.userData
        })

        return this
    }

    /** 清空全部标签 */
    clearLabels() {
        if (this.__labels) this.__labels.clear()
        return this
    }

    /**
     * 挂上鼠标/触摸轨道交互（基于 vislite/orbit）。
     * 默认关闭惯性阻尼；想更"滑"一点就传 { damping: 0.1 }。
     */
    attachControls(options: Renderer3DControlsOptionsType = {}) {
        if (this.__controls) this.__controls.destroy()

        this.__controls = orbitControl(this.el, this.camera, options)
        return this
    }

    /** 卸掉轨道交互 */
    detachControls() {
        if (this.__controls) {
            this.__controls.destroy()
            this.__controls = null
        }
        return this
    }

    /** 按当前场景内容自动定位相机（把整幅画面装进视口） */
    fitView(padding: number = 1.2) {
        const min = [Infinity, Infinity, Infinity]
        const max = [-Infinity, -Infinity, -Infinity]

        this.camera.update()

        for (let i = 0; i < this.scene.primitives.length; i++) {
            const primitive = this.scene.primitives[i]
            const bounds = primitiveBounds(primitive)
            if (!bounds) continue

            for (let c = 0; c < 3; c++) {
                if (bounds.min[c] < min[c]) min[c] = bounds.min[c]
                if (bounds.max[c] > max[c]) max[c] = bounds.max[c]
            }
        }

        if (min[0] === Infinity) return this

        this.camera.fit(min, max, padding)
        return this
    }

    /** 导出当前画面为 dataURL（内部会先渲染一帧，保证拿到的是最新内容） */
    toDataURL(type?: string, quality?: number) {
        this.render()
        if (!this.canvas) return ""
        return this.canvas.toDataURL(type || "image/png", quality)
    }

    setFog(fog?: Renderer3DFogOptionsType | null) {
        this.__fog = fog || null
        return this
    }

    setShadow(shadow?: Renderer3DShadowOptionsType | null) {
        this.__shadow = shadow || null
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

        this.__batch.render(this.scene, this.camera, this.light, this.dpr, {
            fog: this.__fog,
            shadow: this.__shadow,
            cull: this.cull,
            width: this.width,
            height: this.height,
            style: this.__styleOf.bind(this)
        })

        if (this.__hasTextured() && this.gl) {
            if (!this.__texturedBatch) this.__texturedBatch = new TexturedBatch(this.gl)
            this.__texturedBatch.render(this.scene, this.camera, this.light, this.__styleOf.bind(this))
        }

        this.__projected = projectScene(this.scene, this.camera)
        this.__projectedSceneVersion = this.scene.version
        this.__projectedCameraMatrix = this.camera.matrix().slice()
        if (this.__axes) this.__axes.update(this.camera, this.scene)
        if (this.__labels) this.__labels.update(this.camera)
    }

    project(x: number, y: number, z: number) {
        this.camera.update()
        return this.camera.project(x, y, z)
    }

    hitTest(x: number, y: number): Renderer3DHitType | null {
        const matrix = this.camera.matrix()
        if (this.__projectedSceneVersion !== this.scene.version ||
            !sameMatrix(this.__projectedCameraMatrix, matrix)) {
            this.__projected = projectScene(this.scene, this.camera)
            this.__projectedSceneVersion = this.scene.version
            this.__projectedCameraMatrix = matrix.slice()
        }

        return hitTestProjected(this.__projected, x, y, this.camera)
    }

    /**
     * 精确射线拾取：从相机穿过屏幕点打一条射线，返回最近的三角面交点。
     * 需要交点世界坐标、或者要做"点击地面确定位置"时用它；
     * 只是悬停高亮用 hitTest 更快。
     */
    raycast(x: number, y: number): Renderer3DHitType | null {
        this.camera.update()
        return raycastScene(this.scene, this.camera, x, y)
    }

    /**
     * 配置悬停 / 选中的高亮样式。
     *
     * ```js
     * renderer.setHighlight({ hover: { amount: 0.4 }, select: { color: "#ffd166", grow: 0.02 } })
     * renderer.setHighlight({ hover: false, select: false })   // 完全不要高亮
     * ```
     *
     * 每一项都是可选的：只改颜色就传 amount / color，只想"浮起来"就传 grow，
     * 想弱化就传 opacity，什么都不传等价于不改样式。
     */
    setHighlight(options: Renderer3DHighlightOptionsType = {}) {
        if (options.redraw !== undefined) this.__highlightRedraw = options.redraw !== false

        if (options.hover !== undefined) {
            this.__hoverStyle = resolveHighlight(options.hover)
            // 关掉高亮后，旧的悬停状态就没有意义了
            if (!this.__hoverStyle) this.__hoverPrim = null
        }

        if (options.select !== undefined) {
            this.__selectStyle = resolveHighlight(options.select)
            if (!this.__selectStyle) this.__selectPrim = null
        }

        if (this.__highlightRedraw && (options.hover !== undefined || options.select !== undefined)) {
            this.render()
        }

        return this
    }

    getHighlight(): Renderer3DHighlightOptionsType {
        return {
            hover: toHighlightOptions(this.__hoverStyle),
            select: toHighlightOptions(this.__selectStyle),
            redraw: this.__highlightRedraw
        }
    }

    /**
     * 悬停命中：坐标是相对画布的像素坐标。
     * 命中后按 hover 样式重绘，返回命中信息；没配 hover 样式时只做命中、不动画面。
     */
    hover(x: number, y: number): Renderer3DHitType | null {
        const hit = this.hitTest(x, y)
        const primitive = hit && hit.primitive ? hit.primitive : null

        if (primitive !== this.__hoverPrim) {
            this.__hoverPrim = primitive
            this.__hoverHit = hit
            if (this.__highlightRedraw) this.render()
        } else {
            this.__hoverHit = hit
        }

        return hit
    }

    clearHover() {
        if (this.__hoverPrim) {
            this.__hoverPrim = null
            this.__hoverHit = null
            if (this.__highlightRedraw) this.render()
        }
        return this
    }

    getHover(): Scene3DPrimitiveType | null {
        return this.__hoverPrim
    }

    /** 当前悬停的完整命中信息（包含 point / segmentIndex / instanceIndex 等） */
    getHoverHit(): Renderer3DHitType | null {
        return this.__hoverHit
    }

    /** 选中命中：和 hover 一样是屏幕坐标，选中样式优先于悬停样式 */
    select(x: number, y: number): Renderer3DHitType | null {
        const hit = this.hitTest(x, y)

        // 点空白处取消选中，方便做"点外面收起"
        this.__selectPrim = hit && hit.primitive ? hit.primitive : null
        this.__selectHit = hit

        if (this.__highlightRedraw) this.render()
        return hit
    }

    clearSelect() {
        if (this.__selectPrim) {
            this.__selectPrim = null
            this.__selectHit = null
            if (this.__highlightRedraw) this.render()
        }
        return this
    }

    getSelect(): Scene3DPrimitiveType | null {
        return this.__selectPrim
    }

    /** 当前选中的完整命中信息（包含 point / segmentIndex / instanceIndex 等） */
    getSelectHit(): Renderer3DHitType | null {
        return this.__selectHit
    }

    /** 给批次用的样式解析：选中的图元优先，其次悬停 */
    private __styleOf(primitive: Scene3DPrimitiveType): HighlightStyleType | null {
        if (primitive === this.__selectPrim && this.__selectStyle) return this.__selectStyle
        if (primitive === this.__hoverPrim && this.__hoverStyle) return this.__hoverStyle
        return null
    }

    dispose() {
        const gl = this.gl

        this.detachControls()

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
        if (this.__labels) {
            this.__labels.dispose()
            this.__labels = null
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

/** 把归一化后的高亮样式还原成用户可见的配置对象（null 字段不输出） */
function toHighlightOptions(style: HighlightStyleType | null) {
    if (!style) return false as const

    const options: Renderer3DHighlightStyleType = {}

    if (style.color) options.color = style.color
    if (style.opacity !== null) options.opacity = style.opacity
    if (style.grow > 0) options.grow = style.grow
    if (style.size > 0) options.size = style.size
    options.amount = style.amount
    options.toward = style.toward

    return options
}
/** 图元的世界轴对齐包围盒（含 transform） */
function primitiveBounds(primitive: Scene3DPrimitiveType): { min: number[], max: number[] } | null {
    return worldBounds(primitive)
}

function sameMatrix(a: number[] | null, b: number[] | null): boolean {
    if (!a || !b || a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) {
        if (Math.abs(a[i] - b[i]) > 1e-6) return false
    }
    return true
}


export default Renderer3D

