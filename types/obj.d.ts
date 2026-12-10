import type { ModelAssetType } from "./ModelAsset"
import type { LoaderInputType, LoaderOptionsType } from "./Loader"

export function loadOBJ(input: LoaderInputType, options?: LoaderOptionsType): Promise<ModelAssetType>
export function loadOBJText(text: string): ModelAssetType

export const obj: {
    load: typeof loadOBJ
    loadText: typeof loadOBJText
}
