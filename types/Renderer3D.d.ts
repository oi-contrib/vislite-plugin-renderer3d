/**
 * 3D 渲染器类型定义
 */

import type { ModelAssetType } from "./ModelAsset"

export type Renderer3DProjectionType = "perspective" | "orthographic"

/**
 * 图元变换：先缩放、再按 X→Y→Z（角度）旋转、最后平移
 */
export interface Renderer3DTransformType {
    /** 平移 [x, y, z] */
    position?: number[]
    /** 旋转角度（度）[rx, ry, rz] */
    rotation?: number[]
    /** 缩放，单个数表示等比缩放 */
    scale?: number | number[]
}

/**
 * vislite/geometry 生成的几何数据（position / normal / uv / index）
 */
export interface Renderer3DGeometryDataType {
    position: Float32Array
    normal: Float32Array
    uv: Float32Array
    index: Uint16Array | Uint32Array
}

export interface Renderer3DGeometryOptionsType extends Renderer3DTransformType {
    color?: string
    /** 贴图；需要几何本身带 UV（vislite/geometry 生成的都带） */
    texture?: TexImageSource
    opacity?: number
    wireframe?: boolean
    seriesIndex?: number
    dataIndex?: number
    userData?: any
}

/** 一个实例：自己的变换 + 可选颜色 + 可选业务数据 */
export interface Renderer3DInstanceType extends Renderer3DTransformType {
    color?: string
    userData?: any
}

export interface Renderer3DInstancesOptionsType extends Renderer3DTransformType {
    color?: string
    texture?: TexImageSource
    opacity?: number
    wireframe?: boolean
    seriesIndex?: number
    dataIndex?: number
    userData?: any
}

/** 分组枢轴：position 就是枢轴位置，子图元用相对枢轴的本地坐标添加 */
export interface Renderer3DGroupOptionsType extends Renderer3DTransformType {
}

/**
 * addGroup() 返回的分组句柄。
 * 修改分组 transform 时，组内图元会绕 position 指定的枢轴一起变换；分组可以嵌套。
 */
export interface Renderer3DGroupType {
    readonly parent: Renderer3DGroupType | null
    readonly transform: Required<Renderer3DTransformType>
    readonly children: Scene3DPrimitiveType[]
    setTransform(transform: Renderer3DTransformType): this
    setPosition(position: number[]): this
    setRotation(rotation: number[]): this
    setScale(scale: number | number[]): this
    addBox(options: Renderer3DBoxOptionsType): Scene3DBoxPrimitiveType
    addPoint(options: Renderer3DPointOptionsType): Scene3DPointPrimitiveType
    addLine(options: Renderer3DLineOptionsType): Scene3DLinePrimitiveType
    addMesh(options: Renderer3DMeshOptionsType): Scene3DMeshPrimitiveType
    addSurface(options: Renderer3DSurfaceOptionsType): Scene3DMeshPrimitiveType
    addGeometry(source: Renderer3DGeometryDataType, options?: Renderer3DGeometryOptionsType): Scene3DMeshPrimitiveType
    addInstances(source: Renderer3DGeometryDataType, instances: Renderer3DInstanceType[], options?: Renderer3DInstancesOptionsType): Scene3DMeshPrimitiveType
    addGroup(options?: Renderer3DGroupOptionsType): Renderer3DGroupType
    remove(primitive: Scene3DPrimitiveType): this
    clear(): this
    destroy(): this
}

export interface Renderer3DLabelOptionsType {
    x?: number
    y?: number
    z?: number
    color?: string
    fontSize?: number
    /** 背景色，例如 "rgba(15,23,42,.7)" */
    background?: string
    /** 相对投影点的像素偏移 [dx, dy] */
    offset?: number[]
    /** 是否在画布边缘裁剪，默认 true */
    clip?: boolean
    userData?: any
}

export interface Renderer3DFogOptionsType {
    color?: string
    near?: number
    far?: number
}

export interface Renderer3DShadowOptionsType {
    /** 投影平面的高度 y，默认 0 */
    plane?: number
    /** 阴影浓度，默认 0.18 */
    opacity?: number
    color?: string
}

/**
 * 悬停 / 选中的高亮样式。
 *
 * 不传任何字段等价于"什么都不改"；每一项都是可选的，可以只改其中一项，
 * 也可以全部关掉（在 setHighlight 里传 false），让场景保持原样。
 */
export interface Renderer3DHighlightStyleType {
    /** 高亮色。写了就固定用它，不再按原色计算 */
    color?: string
    /** 颜色混合比例 0-1，默认 0.32；只在不写 color 时生效 */
    amount?: number
    /** 颜色混合方向：light 朝白提亮（默认），dark 朝黑压暗 */
    toward?: "light" | "dark"
    /** 覆盖透明度 0-1；不传则保持原透明度 */
    opacity?: number
    /** 围绕图元包围盒中心放大的比例，例如 0.03；适合"浮起来一点"的提示，默认 0 */
    grow?: number
    /** 点、线额外增加的像素：点变大、宽线变粗；不传则不变 */
    size?: number
}

/**
 * 高亮配置：hover（鼠标悬停）与 select（点击选中）分别配置。
 * 传 false 表示这一类完全不改样式。
 */
export interface Renderer3DHighlightOptionsType {
    hover?: Renderer3DHighlightStyleType | false | null
    select?: Renderer3DHighlightStyleType | false | null
    /** 状态变化后是否立即重绘，默认 true */
    redraw?: boolean
}

/**
 * 轨道交互配置，直接透传给 vislite/orbit
 */
export interface Renderer3DControlsOptionsType {
    rotateSpeed?: number
    zoomSpeed?: number
    minDistance?: number
    maxDistance?: number
    /** 惯性阻尼，0 表示关闭（默认） */
    damping?: number
    pan?: boolean
    wheel?: boolean
    touch?: boolean
    invertX?: boolean
    invertY?: boolean
}

export interface Camera3DType {
    width: number
    height: number
    fov: number
    near: number
    far: number
    projection: Renderer3DProjectionType
    /** vislite/orbit 使用的投影字段别名，和 projection 同步 */
    projectionType: Renderer3DProjectionType
    orthoSize: number
    center: number[]
    distance: number
    alpha: number
    beta: number
    /** 内部的 vislite 轨道相机（需要直接用 vislite API 时可以拿它） */
    orbit: any
    setSize(width: number, height: number): this
    update(): this
    eye(): number[]
    matrix(): number[]
    project(x: number, y: number, z: number): number[]
    /** 屏幕点 -> 世界射线，raycast 用的就是它 */
    ray(px: number, py: number): { origin: number[], direction: number[] }
    fit(min: number[], max: number[], padding?: number): this
}

export interface Renderer3DBoxOptionsType {
    x?: number
    y?: number
    z?: number
    width?: number
    height?: number
    depth?: number
    color?: string
    /** 图元变换：{ position, rotation, scale }，不用自己算顶点 */
    transform?: Renderer3DTransformType
    /**
     * 可选的贴图；传入已加载的 HTMLImageElement / ImageBitmap。
     * 盒子的五个可见面会共用这张图。
     */
    texture?: TexImageSource
    opacity?: number
    seriesIndex?: number
    dataIndex?: number
    userData?: any
}

export interface Renderer3DPointOptionsType {
    x?: number
    y?: number
    z?: number
    color?: string
    transform?: Renderer3DTransformType
    /**
     * 散点直径，逻辑像素；默认 10
     */
    size?: number
    opacity?: number
    seriesIndex?: number
    dataIndex?: number
    userData?: any
}

export interface Renderer3DLineOptionsType {
    /**
     * 折线顶点；数组形式为 [x, y, z]，对象形式为 { x, y, z }
     */
    points: Array<number[] | { x: number, y: number, z: number }>
    color?: string
    /**
     * 与 points 一一对应的逐顶点颜色；优先级高于 color
     */
    colors?: string[]
    opacity?: number
    /** 线宽（像素）。大于 1 时按屏幕像素展开成带状面，浏览器对 gl.lineWidth 的限制就绕开了 */
    width?: number
    transform?: Renderer3DTransformType
    seriesIndex?: number
    dataIndex?: number
    userData?: any
}

export interface Renderer3DMeshOptionsType {
    /**
     * 顶点坐标；每 3 个顶点组成一个三角形
     */
    vertices: number[][]
    color?: string
    /**
     * 与 vertices 一一对应的逐顶点颜色
     */
    colors?: string[]
    /**
     * 与 vertices 一一对应的法线；不传时按三角面计算
     */
    normals?: number[][]
    /**
     * 与 vertices 一一对应的 UV；texture 存在时必须提供
     */
    uvs?: number[][]
    /**
     * 贴图；与 uvs 配合使用
     */
    texture?: TexImageSource
    opacity?: number
    wireframe?: boolean
    transform?: Renderer3DTransformType
    seriesIndex?: number
    dataIndex?: number
    userData?: any
}

export interface Renderer3DSurfaceOptionsType {
    /**
     * X 轴网格坐标
     */
    x: number[]
    /**
     * Z 轴网格坐标
     */
    z: number[]
    /**
     * values[zIndex][xIndex] 映射为 Y 轴高度
     */
    values: number[][]
    color?: string | ((x: number, y: number, z: number) => string)
    /**
     * 与 values 同形的逐顶点颜色；优先级高于 color
     */
    colors?: string[][]
    opacity?: number
    wireframe?: boolean
    transform?: Renderer3DTransformType
    seriesIndex?: number
    dataIndex?: number
    userData?: any
}

export interface Renderer3DModelOptionsType {
    /**
     * 是否使用模型里的纹理；默认 true。设为 false 时只使用材质基色。
     */
    textures?: boolean
}

/** addAnimatedModel() 返回的控制器；播放节点 TRS 动画，并支持 JOINTS_0 / WEIGHTS_0 + JOINTS_1 / WEIGHTS_1 的 8 权重蒙皮。 */
export interface Renderer3DAnimationControllerType {
    readonly clips: string[]
    readonly clipName: string
    readonly duration: number
    readonly currentTime: number
    readonly playing: boolean
    play(): this
    pause(): this
    seek(seconds: number): this
    update(deltaSeconds: number): this
    selectClip(nameOrIndex: string | number): this
    dispose(): void
}

export interface Scene3DPrimitiveBaseType {
    kind: string
    seriesIndex?: number
    dataIndex?: number
    userData?: any
    opacity: number
    /** 图元变换（顶点在写缓冲与拾取时统一按它变换） */
    transform?: Renderer3DTransformType
}

export interface Scene3DBoxPrimitiveType extends Scene3DPrimitiveBaseType {
    kind: "box"
    x: number
    y: number
    z: number
    width: number
    height: number
    depth: number
    color: string
    size: 0
    texture?: TexImageSource
}

export interface Scene3DPointPrimitiveType extends Scene3DPrimitiveBaseType {
    kind: "point"
    x: number
    y: number
    z: number
    width: 0
    height: 0
    depth: 0
    color: string
    size: number
}

export interface Scene3DLinePrimitiveType extends Scene3DPrimitiveBaseType {
    kind: "line"
    points: number[][]
    colors: string[]
    color: string
    width?: number
}

export interface Scene3DMeshPrimitiveType extends Scene3DPrimitiveBaseType {
    kind: "mesh"
    vertices: number[][]
    bounds?: { min: number[], max: number[] }
    colors: string[]
    normals: number[][] | null
    uvs: number[][] | null
    texture?: TexImageSource
    wireframe: boolean
    color: string
    /** addInstances() 烘焙后，每个实例对应的顶点区间 */
    instanceRanges?: Array<{ start: number, count: number, userData?: any }>
}

export type Scene3DPrimitiveType =
    | Scene3DBoxPrimitiveType
    | Scene3DPointPrimitiveType
    | Scene3DLinePrimitiveType
    | Scene3DMeshPrimitiveType

export interface Box3DFaceType {
    normal: number[]
    points: number[][]
    shade: number
}

export interface Scene3DType {
    primitives: Scene3DPrimitiveType[]
    /** 场景内容版本号，内容变化时递增 */
    readonly version: number
    clear(): this
    touch(): this
    addBox(options: Renderer3DBoxOptionsType): this
    addPoint(options: Renderer3DPointOptionsType): this
    addLine(options: Renderer3DLineOptionsType): this
    addMesh(options: Renderer3DMeshOptionsType): this
    addSurface(options: Renderer3DSurfaceOptionsType): this
    addGeometry(source: Renderer3DGeometryDataType, options?: Renderer3DGeometryOptionsType): this
    addInstances(source: Renderer3DGeometryDataType, instances: Renderer3DInstanceType[], options?: Renderer3DInstancesOptionsType): this
    getBoxFaces(primitive: Scene3DBoxPrimitiveType): Box3DFaceType[]
}

export interface Renderer3DCameraOptionsType {
    fov?: number
    near?: number
    far?: number
    projection?: Renderer3DProjectionType
    orthoSize?: number
    center?: number[]
    distance?: number
    alpha?: number
    beta?: number
}

export interface Renderer3DLightOptionsType {
    /**
     * 环境光强度，默认 0.55；设为 0 时只有主光。
     */
    ambient?: number | { intensity?: number }
    /**
     * 主光强度，默认 0.65。
     */
    intensity?: number
    /**
     * 主光方向，世界坐标向量；长度不限，渲染时会归一化。零向量会被忽略并保留原方向。
     */
    direction?: number[]
    /**
     * 主光颜色，RGB 分量数组；默认 [1, 1, 1]。
     */
    color?: number[]
    main?: { intensity?: number }
}

export interface Renderer3DAxisOptionsType {
    min?: number
    max?: number
    /**
     * 刻度数量（包含两端），或直接给刻度数组
     */
    ticks?: number | number[]
    /**
     * 轴名，例如 "X"；不传则不单独显示轴名
     */
    label?: string
    formatter?: (value: number) => string
    showLabels?: boolean
}

export interface Renderer3DAxesOptionsType {
    x?: Renderer3DAxisOptionsType
    y?: Renderer3DAxisOptionsType
    z?: Renderer3DAxisOptionsType
    /** 三条主轴的交点，默认 [0, 0, 0]；传 "min" 可回到旧的地面左下角原点。 */
    origin?: [number, number, number] | "min"
    color?: string
    gridColor?: string
    labelColor?: string
    fontSize?: number
    showGrid?: boolean
    showTicks?: boolean
    showLabels?: boolean
}

export interface Renderer3DOptionsType {
    width?: number
    height?: number
    dpr?: number
    pixelRatio?: number
    camera?: Renderer3DCameraOptionsType
    light?: Renderer3DLightOptionsType
    prepend?: boolean
    zIndex?: number
    context?: WebGLContextAttributes
    /** 雾：给远距离图元混一层雾色 */
    fog?: Renderer3DFogOptionsType
    /** 平面投影阴影 */
    shadow?: Renderer3DShadowOptionsType
    /** 视锥剔除，默认 false */
    cull?: boolean
    /** 构造时直接挂鼠标交互：true 用默认参数，或给一份配置 */
    controls?: boolean | Renderer3DControlsOptionsType
}

export interface Renderer3DHitType {
    seriesIndex?: number
    dataIndex?: number
    seriesType?: string
    kind?: string
    /** 命中点的世界坐标，用于悬浮提示显示 x/y/z。 */
    point?: number[]
    /** 折线命中的线段索引；柱体、散点、网格为 undefined。 */
    segmentIndex?: number
    /** 网格命中的起始顶点索引（每 3 个顶点一个三角形）；非网格为 undefined。 */
    vertexIndex?: number
    /** addInstances() 烘焙后的实例下标；普通图元为 undefined。 */
    instanceIndex?: number
    /** addInstances() 中该实例携带的 userData。 */
    instanceUserData?: any
    userData?: any
    primitive?: Scene3DPrimitiveType
}

export default interface Renderer3DType {
    el: HTMLElement
    width: number
    height: number
    dpr: number
    canvas: HTMLCanvasElement | null
    gl: WebGLRenderingContext | null
    camera: Camera3DType
    scene: Scene3DType
    /** 视锥剔除开关 */
    cull: boolean
    light: { ambient: number, intensity: number, direction: number[], color: number[] }
    resize(width?: number, height?: number): this
    begin(): this
    addBox(options: Renderer3DBoxOptionsType): this
    addPoint(options: Renderer3DPointOptionsType): this
    addLine(options: Renderer3DLineOptionsType): this
    addMesh(options: Renderer3DMeshOptionsType): this
    addSurface(options: Renderer3DSurfaceOptionsType): this
    addGeometry(source: Renderer3DGeometryDataType, options?: Renderer3DGeometryOptionsType): this
    addInstances(source: Renderer3DGeometryDataType, instances: Renderer3DInstanceType[], options?: Renderer3DInstancesOptionsType): this
    addGroup(options?: Renderer3DGroupOptionsType): Renderer3DGroupType
    addModel(asset: ModelAssetType, options?: Renderer3DModelOptionsType): this
    addAnimatedModel(asset: ModelAssetType, options?: Renderer3DModelOptionsType): Renderer3DAnimationControllerType
    addAxes(options?: Renderer3DAxesOptionsType): this
    addLabel(text: string, options?: Renderer3DLabelOptionsType): this
    clearLabels(): this
    attachControls(options?: Renderer3DControlsOptionsType): this
    detachControls(): this
    fitView(padding?: number): this
    toDataURL(type?: string, quality?: number): string
    setFog(fog?: Renderer3DFogOptionsType | null): this
    setShadow(shadow?: Renderer3DShadowOptionsType | null): this
    setLight(light?: Renderer3DLightOptionsType): this
    readonly lastPrimitive: Scene3DPrimitiveType | null
    getPrimitive(index: number): Scene3DPrimitiveType | null
    update<T extends Scene3DPrimitiveType>(primitive: T, patch: Partial<Omit<T, "kind">>): this
    remove(primitiveOrIndex: Scene3DPrimitiveType | number): this
    render(): this
    project(x: number, y: number, z: number): number[]
    hitTest(x: number, y: number): Renderer3DHitType | null
    raycast(x: number, y: number): Renderer3DHitType | null

    /** 配置悬停 / 选中的高亮样式；某项传 false 表示这一类不做任何改动 */
    setHighlight(options?: Renderer3DHighlightOptionsType): this
    /** 读取当前高亮配置（返回的是归一化后的副本） */
    getHighlight(): Renderer3DHighlightOptionsType
    /** 悬停：按屏幕坐标做命中判断并应用 hover 样式，返回命中的图元信息 */
    hover(x: number, y: number): Renderer3DHitType | null
    /** 清掉悬停高亮 */
    clearHover(): this
    /** 当前悬停的图元（没有则返回 null） */
    getHover(): Scene3DPrimitiveType | null
    /** 当前悬停的完整命中信息（包含 point / segmentIndex / instanceIndex 等） */
    getHoverHit(): Renderer3DHitType | null
    /** 选中：按屏幕坐标做命中判断并应用 select 样式，返回命中的图元信息 */
    select(x: number, y: number): Renderer3DHitType | null
    /** 清掉选中高亮 */
    clearSelect(): this
    /** 当前选中的图元（没有则返回 null） */
    getSelect(): Scene3DPrimitiveType | null
    /** 当前选中的完整命中信息（包含 point / segmentIndex / instanceIndex 等） */
    getSelectHit(): Renderer3DHitType | null
    dispose(): this
}

export interface NewRenderer3DType extends Renderer3DType {
    new (el: HTMLElement, options?: Renderer3DOptionsType): Renderer3DType
}


