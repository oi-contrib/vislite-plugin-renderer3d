/**
 * 3D 渲染器类型定义
 */

import type { ModelAssetType } from "./ModelAsset"

export type Renderer3DProjectionType = "perspective" | "orthographic"

export interface Camera3DType {
    width: number
    height: number
    fov: number
    near: number
    far: number
    projection: Renderer3DProjectionType
    orthoSize: number
    center: number[]
    distance: number
    alpha: number
    beta: number
    setSize(width: number, height: number): this
    update(): this
    eye(): number[]
    matrix(): number[]
    project(x: number, y: number, z: number): number[]
}

export interface Renderer3DBoxOptionsType {
    x?: number
    y?: number
    z?: number
    width?: number
    height?: number
    depth?: number
    color?: string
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
    clear(): this
    addBox(options: Renderer3DBoxOptionsType): this
    addPoint(options: Renderer3DPointOptionsType): this
    addLine(options: Renderer3DLineOptionsType): this
    addMesh(options: Renderer3DMeshOptionsType): this
    addSurface(options: Renderer3DSurfaceOptionsType): this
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
    light: { ambient: number, intensity: number, direction: number[], color: number[] }
    resize(width?: number, height?: number): this
    begin(): this
    addBox(options: Renderer3DBoxOptionsType): this
    addPoint(options: Renderer3DPointOptionsType): this
    addLine(options: Renderer3DLineOptionsType): this
    addMesh(options: Renderer3DMeshOptionsType): this
    addSurface(options: Renderer3DSurfaceOptionsType): this
    addModel(asset: ModelAssetType, options?: Renderer3DModelOptionsType): this
    addAnimatedModel(asset: ModelAssetType, options?: Renderer3DModelOptionsType): Renderer3DAnimationControllerType
    addAxes(options?: Renderer3DAxesOptionsType): this
    setLight(light?: Renderer3DLightOptionsType): this
    readonly lastPrimitive: Scene3DPrimitiveType | null
    getPrimitive(index: number): Scene3DPrimitiveType | null
    update<T extends Scene3DPrimitiveType>(primitive: T, patch: Partial<Omit<T, "kind">>): this
    remove(primitiveOrIndex: Scene3DPrimitiveType | number): this
    render(): this
    project(x: number, y: number, z: number): number[]
    hitTest(x: number, y: number): Renderer3DHitType | null
    dispose(): this
}

export interface NewRenderer3DType extends Renderer3DType {
    new (el: HTMLElement, options?: Renderer3DOptionsType): Renderer3DType
}
