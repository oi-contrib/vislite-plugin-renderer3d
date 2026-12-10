import type { ModelAssetType } from "./ModelAsset"
import type { LoaderInputType, LoaderOptionsType } from "./Loader"

export function loadPLY(input: LoaderInputType, options?: LoaderOptionsType): Promise<ModelAssetType>
export function loadPLYText(text: string): ModelAssetType

export const ply: {
    load: typeof loadPLY
    loadText: typeof loadPLYText
}
