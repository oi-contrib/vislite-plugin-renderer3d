import type { ModelAssetType } from "./ModelAsset"
import type { LoaderInputType, LoaderOptionsType } from "./Loader"

export function loadSTL(input: LoaderInputType, options?: LoaderOptionsType): Promise<ModelAssetType>
export function loadSTLText(text: string): ModelAssetType

export const stl: {
    load: typeof loadSTL
    loadText: typeof loadSTLText
}
