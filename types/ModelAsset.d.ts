/**
 * ModelAsset：所有模型适配器与渲染器之间的统一中间格式。
 *
 * 几何数据使用扁平数组：POSITION 每 3 个数一个顶点，TEXCOORD_0 每 2 个数一个 UV；
 * indices 按 primitive 的 mode 解释。纹理 source 是已经解码完成的图片对象，
 * bytes 保留原始字节，供导出或调试使用。
 */

export type ModelPrimitiveMode = "triangles" | "lines" | "points"
export type ModelAlphaMode = "OPAQUE" | "MASK" | "BLEND"

export interface ModelTextureType {
    id?: string
    name?: string
    mimeType?: string
    bytes?: Uint8Array | null
    source?: TexImageSource | null
}

export interface ModelMaterialType {
    id?: string
    name?: string
    /** [r, g, b, a]，0–1 */
    baseColorFactor?: number[]
    baseColorTexture?: number
    metallicFactor?: number
    roughnessFactor?: number
    metallicRoughnessTexture?: number
    emissiveFactor?: number[]
    emissiveTexture?: number
    normalTexture?: number
    normalTextureScale?: number
    occlusionTexture?: number
    occlusionTextureStrength?: number
    alphaMode?: ModelAlphaMode
    alphaCutoff?: number
    doubleSided?: boolean
}

export interface ModelPrimitiveAttributesType {
    POSITION: Float32Array | number[]
    NORMAL?: Float32Array | number[]
    TEXCOORD_0?: Float32Array | number[]
    /** 每个顶点 4 个关节索引，展开为 length = vertexCount * 4。 */
    JOINTS_0?: Float32Array | number[]
    /** 每个顶点 4 个权重，展开为 length = vertexCount * 4。 */
    WEIGHTS_0?: Float32Array | number[]
    /** 第二组关节索引，用于 glTF 的 8 权重蒙皮；每顶点 4 个。 */
    JOINTS_1?: Float32Array | number[]
    /** 第二组权重，与 JOINTS_1 一一对应；每顶点 4 个。 */
    WEIGHTS_1?: Float32Array | number[]
    [name: string]: Float32Array | number[] | undefined
}

export interface ModelMorphTargetType {
    /** 相对基础 POSITION 的顶点增量，每 3 个数一个顶点。 */
    POSITION?: Float32Array | number[]
    /** 相对基础 NORMAL 的顶点增量，每 3 个数一个顶点。 */
    NORMAL?: Float32Array | number[]
}

export interface ModelPrimitiveType {
    attributes: ModelPrimitiveAttributesType
    /** 三角面为每 3 个一组；lines 为每 2 个一组；points 为逐点索引 */
    indices?: Uint32Array | number[] | null
    material?: number
    mode?: ModelPrimitiveMode
    primitiveIndex?: number
    /** glTF morph targets，按 target 顺序与节点 weights 对应。 */
    targets?: ModelMorphTargetType[]
}

/** glTF 蒙皮：joints 是节点 id，inverseBindMatrices 每个关节一个 4×4 矩阵。 */
export interface ModelSkinType {
    id?: string
    name?: string
    joints: string[]
    inverseBindMatrices?: number[][]
    skeleton?: string
}

export interface ModelMeshType {
    id?: string
    name?: string
    primitives: ModelPrimitiveType[]
    /** glTF mesh.weights；节点没有 weights 时作为默认 morph 权重。 */
    weights?: number[]
}

export interface ModelNodeType {
    id?: string
    name?: string
    parent?: string
    translation?: number[]
    rotation?: number[]
    scale?: number[]
    matrix?: number[]
    mesh?: number
    skin?: number
    weights?: number[]
    extras?: any
}

export type ModelAnimationPathType = "translation" | "rotation" | "scale" | "weights"
export type ModelAnimationInterpolationType = "LINEAR" | "STEP" | "CUBICSPLINE"

/** 一条节点动画通道；input 为秒，output 为按帧展开的分量；weights 为每个 morph target 的权重。 */
export interface ModelAnimationChannelType {
    node: string
    path: ModelAnimationPathType
    input: number[]
    output: number[]
    interpolation?: ModelAnimationInterpolationType
}

export interface ModelAnimationType {
    id?: string
    name?: string
    /** 剪辑时长（秒）；可大于最后一个关键帧，空尾段保持末帧姿态。 */
    duration?: number
    channels: ModelAnimationChannelType[]
}

export interface ModelBoundsType {
    min: number[]
    max: number[]
}

export interface ModelMetadataType {
    upAxis?: "X" | "Y" | "Z" | string
    unit?: string
    generator?: string
    sourceFormat?: string
    warnings?: string[]
    bounds?: ModelBoundsType
    [name: string]: any
}

export interface ModelAssetType {
    assetVersion: "1.0" | string
    nodes: ModelNodeType[]
    meshes: ModelMeshType[]
    materials: ModelMaterialType[]
    textures: ModelTextureType[]
    animations?: ModelAnimationType[]
    skins?: ModelSkinType[]
    metadata?: ModelMetadataType
}

export interface ModelStatsType {
    nodes: number
    meshes: number
    triangles: number
    lines: number
    points: number
}
