import type { ModelAssetType } from "./ModelAsset"

export interface GltfLoadOptionsType {
    /** 解析相对 .bin / 贴图的基准 URL；默认取模型 URL 的目录。 */
    baseUrl?: string
    /** 浏览器选择多个文件时，用文件名匹配 .bin 与贴图。 */
    files?: File[]
    /** 进度回调；只用于 UI 提示，不影响解析结果。 */
    onProgress?: (stage: string, index: number, total: number) => void
    /** 关掉贴图解码，只保留几何与材质基色。 */
    textures?: boolean
}

export interface GltfSourceType {
    url?: string
    file?: File
    buffer?: ArrayBuffer | ArrayBufferView
    files?: File[]
    baseUrl?: string
}

export interface GltfParseResultType {
    asset: ModelAssetType
    stats: {
        nodes: number
        meshes: number
        triangles: number
        lines: number
        points: number
        animations: number
        skins: number
    }
    warnings: string[]
}

export interface GltfLoaderType {
    load(source: string | ArrayBuffer | ArrayBufferView | File | Blob | GltfSourceType, options?: GltfLoadOptionsType): Promise<ModelAssetType>
    loadFiles(files: File[], options?: GltfLoadOptionsType): Promise<ModelAssetType>
}

export declare function loadGLTF(
    source: string | ArrayBuffer | ArrayBufferView | File | Blob | GltfSourceType,
    options?: GltfLoadOptionsType
): Promise<ModelAssetType>

export declare function loadGLTFFiles(files: File[], options?: GltfLoadOptionsType): Promise<ModelAssetType>

export declare const gltf: GltfLoaderType
