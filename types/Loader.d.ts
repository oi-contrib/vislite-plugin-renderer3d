import type { ModelAssetType } from "./ModelAsset"

export interface LoaderOptionsType {
    /** 相对资源（.mtl / .bin / 贴图）的基准 URL；默认取模型 URL 的目录。 */
    baseUrl?: string
    /** 浏览器选择多个文件时，用文件名匹配外部资源。 */
    files?: File[]
    /** 关闭贴图解码，只保留几何。 */
    textures?: boolean
    /** 解析进度回调；只用于界面提示。 */
    onProgress?: (stage: string, index: number, total: number) => void
}

export interface LoaderSourceType {
    url?: string
    file?: File
    buffer?: ArrayBuffer | ArrayBufferView
    files?: File[]
    baseUrl?: string
}

export type LoaderInputType = string | ArrayBuffer | ArrayBufferView | File | Blob | LoaderSourceType

export interface LoaderResultType {
    asset: ModelAssetType
    stats: {
        nodes: number
        meshes: number
        triangles: number
        lines: number
        points: number
    }
    warnings: string[]
}
