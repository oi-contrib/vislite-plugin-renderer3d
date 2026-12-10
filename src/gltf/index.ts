/*!
 * glTF 2.0 / GLB 2.0 浏览器适配器。
 *
 * 只负责把文件翻译成 ModelAsset，不接触渲染器与编辑器 UI。
 * 通过 `@vislite/renderer3d/gltf` 独立入口加载，避免把解析器打进核心包。
 */

import type {
    ModelAnimationChannelType,
    ModelAnimationType,
    ModelAssetType,
    ModelMaterialType,
    ModelNodeType,
    ModelPrimitiveType,
    ModelSkinType,
    ModelTextureType
} from "../../types/ModelAsset"

const GLB_MAGIC = 0x46546c67
const CHUNK_JSON = 0x4e4f534a
const CHUNK_BIN = 0x004e4942
const IDENTITY_MATRIX = [
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1
]

const COMPONENTS: { [name: string]: number } = {
    SCALAR: 1,
    VEC2: 2,
    VEC3: 3,
    VEC4: 4,
    MAT2: 4,
    MAT3: 9,
    MAT4: 16
}

const COMPONENT_TYPES: { [type: number]: { array: any, size: number } } = {
    5120: { array: Int8Array, size: 1 },
    5121: { array: Uint8Array, size: 1 },
    5122: { array: Int16Array, size: 2 },
    5123: { array: Uint16Array, size: 2 },
    5125: { array: Uint32Array, size: 4 },
    5126: { array: Float32Array, size: 4 }
}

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

type BufferMap = Array<Uint8Array | null>

function extensionOf(name: string) {
    const clean = String(name || "").split("?")[0].split("#")[0]
    const dot = clean.lastIndexOf(".")
    return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : ""
}

function baseName(uri: string) {
    return decodeURIComponent(String(uri || "").split("?")[0].split("#")[0])
        .replace(/\\/g, "/").split("/").pop()!.toLowerCase()
}

function mimeFromName(name: string) {
    const ext = extensionOf(name)
    return ({
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp",
        gif: "image/gif",
        bin: "application/octet-stream",
        glb: "model/gltf-binary",
        gltf: "model/gltf+json"
    } as { [key: string]: string })[ext] || "application/octet-stream"
}

function dataUriToBytes(uri: string) {
    const comma = uri.indexOf(",")
    if (comma < 0) throw new Error("无效的 data URI")
    const header = uri.slice(5, comma)
    const body = uri.slice(comma + 1)
    const mimeType = header.split(";")[0] || "application/octet-stream"
    if (header.includes(";base64")) {
        const binary = atob(body)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
        return { bytes, mimeType }
    }
    return { bytes: new TextEncoder().encode(decodeURIComponent(body)), mimeType }
}

function toBytes(source: ArrayBuffer | ArrayBufferView) {
    if (source instanceof ArrayBuffer) return new Uint8Array(source)
    if (ArrayBuffer.isView(source)) {
        return new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    }
    throw new Error("不支持的二进制输入")
}

function resolveUrl(uri: string, baseUrl?: string) {
    const base = baseUrl || (typeof location !== "undefined" ? location.href : "http://localhost/")
    return new URL(uri, base).href
}

function fileMapOf(files?: File[]) {
    const map = new Map<string, File>()
    for (const file of files || []) {
        if (!file || !file.name) continue
        map.set(file.name.toLowerCase(), file)
        map.set(baseName(file.name), file)
    }
    return map
}

async function fetchBytes(url: string) {
    if (typeof fetch !== "function") throw new Error("当前环境不支持 fetch，无法读取外部资源")
    const response = await fetch(url)
    if (!response.ok) throw new Error(`读取外部资源失败：${response.status} ${url}`)
    return new Uint8Array(await response.arrayBuffer())
}

async function readExternal(uri: string, files: Map<string, File>, baseUrl?: string) {
    if (!uri || uri.startsWith("data:")) return null
    const file = files.get(baseName(uri))
    if (file) return new Uint8Array(await file.arrayBuffer())
    return fetchBytes(resolveUrl(uri, baseUrl))
}

function readAccessor(gltf: any, buffers: BufferMap, accessorIndex: number, options: { indices?: boolean } = {}) {
    const accessor = gltf.accessors && gltf.accessors[accessorIndex]
    if (!accessor) throw new Error(`找不到 accessor ${accessorIndex}`)
    const components = COMPONENTS[accessor.type]
    if (!components) throw new Error(`不支持的 accessor type ${accessor.type}`)
    const component = COMPONENT_TYPES[accessor.componentType]
    if (!component) throw new Error(`不支持的 componentType ${accessor.componentType}`)

    const count = accessor.count || 0
    const values = new Float32Array(count * components)

    function normalize(value: number) {
        if (options.indices) return Math.max(0, Math.round(value))
        if (!accessor.normalized) return value
        if (accessor.componentType === 5121) return value / 255
        if (accessor.componentType === 5123) return value / 65535
        if (accessor.componentType === 5120) return Math.max(value / 127, -1)
        if (accessor.componentType === 5122) return Math.max(value / 32767, -1)
        return value
    }

    function readComponent(viewData: DataView, offset: number) {
        if (accessor.componentType === 5126) return viewData.getFloat32(offset, true)
        if (accessor.componentType === 5125) return viewData.getUint32(offset, true)
        if (accessor.componentType === 5123) return viewData.getUint16(offset, true)
        if (accessor.componentType === 5122) return viewData.getInt16(offset, true)
        if (accessor.componentType === 5121) return viewData.getUint8(offset)
        return viewData.getInt8(offset)
    }

    const viewIndex = accessor.bufferView
    if (viewIndex !== undefined && viewIndex !== null && count > 0) {
        const view = gltf.bufferViews && gltf.bufferViews[viewIndex]
        if (!view) throw new Error(`找不到 bufferView ${viewIndex}`)
        const buffer = buffers[view.buffer]
        if (!buffer) throw new Error(`找不到 buffer ${view.buffer}`)

        const elementSize = component.size * components
        const stride = view.byteStride || elementSize
        const start = (view.byteOffset || 0) + (accessor.byteOffset || 0)
        const end = start + (count - 1) * stride + elementSize
        if (end > buffer.byteLength) throw new Error(`accessor ${accessorIndex} 越界`)

        const viewData = new DataView(buffer.buffer, buffer.byteOffset + start, Math.max(0, end - start))
        for (let i = 0; i < count; i += 1) {
            const base = i * stride
            for (let c = 0; c < components; c += 1) {
                values[i * components + c] = normalize(readComponent(viewData, base + c * component.size))
            }
        }
    }

    if (accessor.sparse) {
        const sparse = accessor.sparse
        const sparseCount = sparse.count || 0
        if (!sparse.indices || !sparse.values) throw new Error(`accessor ${accessorIndex} 的 sparse 数据不完整`)

        const indicesDef = sparse.indices
        const valuesDef = sparse.values
        const indicesView = gltf.bufferViews[indicesDef.bufferView]
        const valuesView = gltf.bufferViews[valuesDef.bufferView]
        if (!indicesView) throw new Error(`找不到 sparse indices bufferView ${indicesDef.bufferView}`)
        if (!valuesView) throw new Error(`找不到 sparse values bufferView ${valuesDef.bufferView}`)

        const indicesBuffer = buffers[indicesView.buffer]
        const sparseBuffer = buffers[valuesView.buffer]
        if (!indicesBuffer || !sparseBuffer) throw new Error("找不到 sparse buffer 数据")

        const indexComponent = COMPONENT_TYPES[indicesDef.componentType]
        if (!indexComponent || [5121, 5123, 5125].indexOf(indicesDef.componentType) < 0) {
            throw new Error(`不支持的 sparse index componentType ${indicesDef.componentType}`)
        }

        const indexStart = (indicesView.byteOffset || 0) + (indicesDef.byteOffset || 0)
        const indexEnd = indexStart + sparseCount * indexComponent.size
        const valueStart = (valuesView.byteOffset || 0) + (valuesDef.byteOffset || 0)
        const valueEnd = valueStart + sparseCount * components * component.size
        if (indexEnd > indicesBuffer.byteLength) throw new Error("sparse indices 越界")
        if (valueEnd > sparseBuffer.byteLength) throw new Error("sparse values 越界")

        const indexData = new DataView(indicesBuffer.buffer, indicesBuffer.byteOffset + indexStart, indexEnd - indexStart)
        const valueData = new DataView(sparseBuffer.buffer, sparseBuffer.byteOffset + valueStart, valueEnd - valueStart)

        for (let i = 0; i < sparseCount; i += 1) {
            let targetIndex
            if (indicesDef.componentType === 5125) targetIndex = indexData.getUint32(i * indexComponent.size, true)
            else if (indicesDef.componentType === 5123) targetIndex = indexData.getUint16(i * indexComponent.size, true)
            else targetIndex = indexData.getUint8(i * indexComponent.size)

            if (targetIndex >= count) throw new Error(`sparse 索引 ${targetIndex} 超出 accessor ${accessorIndex} 范围`)
            for (let c = 0; c < components; c += 1) {
                const offset = (i * components + c) * component.size
                values[targetIndex * components + c] = normalize(readComponent(valueData, offset))
            }
        }
    }

    return { values, components, count }
}

async function decodeImage(bytes: Uint8Array, mimeType: string): Promise<TexImageSource | null> {
    const blob = new Blob([new Uint8Array(bytes)], { type: mimeType || "application/octet-stream" })
    if (typeof createImageBitmap === "function") {
        try {
            return await createImageBitmap(blob)
        } catch (error) {
            // 某些浏览器不支持 ImageBitmap 的图片格式，退回 HTMLImageElement。
        }
    }
    if (typeof Image === "undefined") return null

    const url = URL.createObjectURL(blob)
    try {
        return await new Promise<TexImageSource>((resolve, reject) => {
            const image = new Image()
            image.onload = () => resolve(image)
            image.onerror = () => reject(new Error("贴图解码失败"))
            image.src = url
        })
    } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
}

async function loadTextures(
    gltf: any,
    buffers: BufferMap,
    files: Map<string, File>,
    options: GltfLoadOptionsType
) {
    const textures: ModelTextureType[] = []
    const imageCache = new Map<number, TexImageSource | null>()
    const images = gltf.images || []
    const sources = gltf.textures || []

    for (let index = 0; index < sources.length; index += 1) {
        const textureDef = sources[index]
        const imageIndex = textureDef.source
        const imageDef = images[imageIndex]
        const item: ModelTextureType = {
            id: `texture-${index}`,
            name: (imageDef && imageDef.name) || textureDef.name || `texture-${index}`,
            mimeType: "",
            bytes: null,
            source: null
        }

        if (imageDef) {
            let bytes: Uint8Array | null = null
            let mimeType = ""
            if (imageDef.bufferView !== undefined) {
                const view = gltf.bufferViews[imageDef.bufferView]
                if (view) {
                    const buffer = buffers[view.buffer]
                    if (buffer) {
                        const start = view.byteOffset || 0
                        bytes = buffer.slice(start, start + view.byteLength)
                        mimeType = imageDef.mimeType || "image/png"
                    }
                }
            } else if (imageDef.uri && imageDef.uri.startsWith("data:")) {
                const decoded = dataUriToBytes(imageDef.uri)
                bytes = decoded.bytes
                mimeType = imageDef.mimeType || decoded.mimeType
            } else if (imageDef.uri) {
                const external = await readExternal(imageDef.uri, files, options.baseUrl)
                if (external) {
                    bytes = external
                    mimeType = imageDef.mimeType || mimeFromName(imageDef.uri)
                }
            }

            if (bytes) {
                item.bytes = bytes
                item.mimeType = mimeType || "image/png"
                if (imageCache.has(imageIndex)) {
                    item.source = imageCache.get(imageIndex) || null
                } else if (options.textures === false) {
                    item.source = null
                } else {
                    try {
                        item.source = await decodeImage(bytes, item.mimeType)
                        imageCache.set(imageIndex, item.source)
                    } catch (error) {
                        item.source = null
                        imageCache.set(imageIndex, null)
                    }
                }
            }
        }
        textures.push(item)
        if (options.onProgress) options.onProgress("贴图", index + 1, sources.length)
    }
    return textures
}

function materialFromGltf(materialDef: any): ModelMaterialType {
    const pbr = materialDef.pbrMetallicRoughness || {}
    const normalTexture = materialDef.normalTexture || {}
    const occlusionTexture = materialDef.occlusionTexture || {}
    return {
        id: materialDef.name ? `material-${materialDef.name}` : undefined,
        name: materialDef.name || "",
        baseColorFactor: pbr.baseColorFactor || [1, 1, 1, 1],
        baseColorTexture: pbr.baseColorTexture ? pbr.baseColorTexture.index : undefined,
        metallicFactor: pbr.metallicFactor === undefined ? 1 : pbr.metallicFactor,
        roughnessFactor: pbr.roughnessFactor === undefined ? 1 : pbr.roughnessFactor,
        metallicRoughnessTexture: pbr.metallicRoughnessTexture ? pbr.metallicRoughnessTexture.index : undefined,
        emissiveFactor: materialDef.emissiveFactor || [0, 0, 0],
        emissiveTexture: materialDef.emissiveTexture ? materialDef.emissiveTexture.index : undefined,
        normalTexture: normalTexture.index,
        normalTextureScale: normalTexture.scale,
        occlusionTexture: occlusionTexture.index,
        occlusionTextureStrength: occlusionTexture.strength,
        alphaMode: materialDef.alphaMode || "OPAQUE",
        alphaCutoff: materialDef.alphaCutoff,
        doubleSided: Boolean(materialDef.doubleSided)
    }
}

async function parseGltf(
    json: any,
    glbBin: Uint8Array | null,
    sourceFormat: string,
    files: Map<string, File>,
    options: GltfLoadOptionsType
): Promise<GltfParseResultType> {
    if (!json.asset || json.asset.version !== "2.0") throw new Error("只支持 glTF 2.0")

    const gltfBuffers = json.buffers || []
    const buffers: BufferMap = new Array(gltfBuffers.length).fill(null)
    for (let i = 0; i < gltfBuffers.length; i += 1) {
        const bufferDef = gltfBuffers[i]
        if (bufferDef.uri) {
            if (bufferDef.uri.startsWith("data:")) buffers[i] = dataUriToBytes(bufferDef.uri).bytes
            else buffers[i] = await readExternal(bufferDef.uri, files, options.baseUrl)
        } else if (i === 0 && glbBin) {
            buffers[i] = glbBin
        }
        if (!buffers[i]) throw new Error(`buffer ${i} 缺少 bin 数据`)
    }

    const progress = (stage: string, index: number, total: number) => {
        if (options.onProgress) options.onProgress(stage, index, total)
    }
    const textures = await loadTextures(json, buffers, files, options)
    const materials = (json.materials || []).map(materialFromGltf)

    const rawNodes = json.nodes || []
    const idByIndex: string[] = []
    const usedIds = new Set<string>()
    rawNodes.forEach((node: any, index: number) => {
        let id = (node.extras && node.extras.id) || node.name || `node-${index}`
        if (usedIds.has(id)) id = `${id}#${index}`
        usedIds.add(id)
        idByIndex[index] = id
    })
    const parentByIndex = new Map<number, number>()
    rawNodes.forEach((node: any, index: number) => {
        (node.children || []).forEach((childIndex: number) => parentByIndex.set(childIndex, index))
    })

    const nodes: ModelNodeType[] = rawNodes.map((node: any, index: number) => ({
        id: idByIndex[index],
        name: node.name || "",
        parent: parentByIndex.has(index) ? idByIndex[parentByIndex.get(index)!] : undefined,
        translation: node.translation,
        rotation: node.rotation,
        scale: node.scale,
        matrix: node.matrix,
        mesh: node.mesh,
        skin: node.skin,
        weights: node.weights,
        extras: node.extras
    }))

    const warnings: string[] = []
    const skins: ModelSkinType[] = []
    const rawSkins = json.skins || []
    rawSkins.forEach((skinDef: any, skinIndex: number) => {
        const joints: string[] = []
        const inverseBindMatrices: number[][] = []
        const sourceJoints: number[] = Array.isArray(skinDef.joints) ? skinDef.joints : []
        const inverseBind = skinDef.inverseBindMatrices !== undefined
            ? readAccessor(json, buffers, skinDef.inverseBindMatrices)
            : null
        sourceJoints.forEach((index: number, jointIndex: number) => {
            const id = idByIndex[index]
            if (!id) return
            joints.push(id)
            if (inverseBind) {
                const offset = jointIndex * 16
                inverseBindMatrices.push(
                    inverseBind.values.length >= offset + 16
                        ? Array.from(inverseBind.values.slice(offset, offset + 16))
                        : IDENTITY_MATRIX.slice()
                )
            }
        })
        if (!joints.length) {
            warnings.push(`蒙皮 ${skinIndex} 没有有效关节，已跳过`)
            return
        }
        skins.push({
            id: `skin-${skinIndex}`,
            name: skinDef.name || `蒙皮 ${skinIndex + 1}`,
            joints,
            inverseBindMatrices: inverseBind ? inverseBindMatrices : undefined,
            skeleton: skinDef.skeleton !== undefined ? idByIndex[skinDef.skeleton] : undefined
        })
    })

    const animations: ModelAnimationType[] = []
    const rawAnimations = json.animations || []
    rawAnimations.forEach((animationDef: any, animationIndex: number) => {
        const samplers = animationDef.samplers || []
        const channels: ModelAnimationChannelType[] = []
        ;(animationDef.channels || []).forEach((channelDef: any) => {
            const target = channelDef.target || {}
            let path = target.path
            let nodeIndex = target.node
            const pointer = target.extensions && target.extensions.KHR_animation_pointer
                ? target.extensions.KHR_animation_pointer.pointer
                : undefined
            if ((path === "pointer" || (!path && pointer)) && pointer) {
                const match = /^\/nodes\/(\d+)\/?(translation|rotation|scale|weights)$/.exec(pointer)
                if (match) {
                    nodeIndex = Number(match[1])
                    path = match[2]
                } else {
                    warnings.push(`KHR_animation_pointer 目标 ${pointer} 暂不支持，已跳过`)
                    return
                }
            }
            if (path !== "translation" && path !== "rotation" && path !== "scale" && path !== "weights") return
            const nodeId = idByIndex[nodeIndex]
            if (!nodeId) return
            const sampler = samplers[channelDef.sampler]
            if (!sampler || sampler.input === undefined || sampler.output === undefined) return
            const input = readAccessor(json, buffers, sampler.input)
            const output = readAccessor(json, buffers, sampler.output)
            const interpolation = sampler.interpolation || "LINEAR"
            const keyCount = input.count || 0
            const valuesPerKey = keyCount > 0 ? output.count / keyCount : 0
            const components = path === "weights"
                ? valuesPerKey / (interpolation === "CUBICSPLINE" ? 3 : 1)
                : (path === "rotation" ? 4 : 3)
            const stride = interpolation === "CUBICSPLINE" ? components * 3 : components
            if (keyCount < 1 || !Number.isInteger(components) || components < 1 || output.values.length < keyCount * stride) {
                warnings.push(`动画 ${animationIndex} 的 ${path} 通道数据不完整，已跳过`)
                return
            }
            channels.push({
                node: nodeId,
                path,
                input: Array.from(input.values),
                output: Array.from(output.values),
                interpolation
            })
        })
        if (channels.length) {
            animations.push({
                id: `animation-${animationIndex}`,
                name: animationDef.name || `动画 ${animationIndex + 1}`,
                channels
            })
        }
    })
    if (rawSkins.length && !skins.length) warnings.push("文件包含蒙皮，但没有可用关节")
    if ((json.extensionsUsed || []).indexOf("KHR_draco_mesh_compression") >= 0) {
        warnings.push("文件使用 Draco 压缩，当前没有内置解码器，相关网格可能为空")
    }

    const meshes: any[] = []
    let triangleCount = 0
    let lineCount = 0
    let pointCount = 0
    let skinnedPrimitiveCount = 0
    const gltfMeshes = json.meshes || []

    gltfMeshes.forEach((meshDef: any, meshIndex: number) => {
        const primitives: ModelPrimitiveType[] = []
        ;(meshDef.primitives || []).forEach((primitive: any, primitiveIndex: number) => {
            if (!primitive.attributes || primitive.attributes.POSITION === undefined) return
            const position = readAccessor(json, buffers, primitive.attributes.POSITION)
            if (!position || !position.count) return

            const normal = primitive.attributes.NORMAL !== undefined
                ? readAccessor(json, buffers, primitive.attributes.NORMAL)
                : null
            const uv = primitive.attributes.TEXCOORD_0 !== undefined
                ? readAccessor(json, buffers, primitive.attributes.TEXCOORD_0)
                : null
            const jointSets = [0, 1].map((setIndex) => {
                const joints = primitive.attributes[`JOINTS_${setIndex}`] !== undefined
                    ? readAccessor(json, buffers, primitive.attributes[`JOINTS_${setIndex}`])
                    : null
                const weights = primitive.attributes[`WEIGHTS_${setIndex}`] !== undefined
                    ? readAccessor(json, buffers, primitive.attributes[`WEIGHTS_${setIndex}`])
                    : null
                if (joints && !weights) {
                    warnings.push(`网格 ${meshIndex} 缺少 WEIGHTS_${setIndex}，已忽略第 ${setIndex + 1} 组关节`)
                    return null
                }
                if (weights && !joints) {
                    warnings.push(`网格 ${meshIndex} 缺少 JOINTS_${setIndex}，已忽略第 ${setIndex + 1} 组关节`)
                    return null
                }
                if (!joints || !weights) return null
                if (joints.values.length !== position.count * 4 || weights.values.length !== position.count * 4) {
                    warnings.push(`网格 ${meshIndex} 的 JOINTS_${setIndex} / WEIGHTS_${setIndex} 数量不匹配，已忽略第 ${setIndex + 1} 组关节`)
                    return null
                }
                return { joints: joints.values, weights: weights.values }
            })
            const morphTargets: Array<{ POSITION?: Float32Array; NORMAL?: Float32Array }> = []
            ;(primitive.targets || []).forEach((target: any, targetIndex: number) => {
                const targetPosition = target.POSITION !== undefined
                    ? readAccessor(json, buffers, target.POSITION)
                    : null
                const targetNormal = target.NORMAL !== undefined
                    ? readAccessor(json, buffers, target.NORMAL)
                    : null
                if (targetPosition && targetPosition.values.length !== position.values.length) {
                    warnings.push(`网格 ${meshIndex} 的 morph target ${targetIndex} POSITION 数量不匹配，已跳过该属性`)
                }
                if (targetNormal && targetNormal.values.length !== (normal ? normal.values.length : 0)) {
                    warnings.push(`网格 ${meshIndex} 的 morph target ${targetIndex} NORMAL 数量不匹配，已跳过该属性`)
                }
                morphTargets.push({
                    POSITION: targetPosition && targetPosition.values.length === position.values.length ? targetPosition.values : undefined,
                    NORMAL: targetNormal && normal && targetNormal.values.length === normal.values.length ? targetNormal.values : undefined
                })
            })
            const validJointSets = jointSets.filter((set): set is { joints: Float32Array<ArrayBuffer>; weights: Float32Array<ArrayBuffer> } => !!set)
            if (validJointSets.length) skinnedPrimitiveCount += 1
            const indices = primitive.indices !== undefined
                ? new Uint32Array(readAccessor(json, buffers, primitive.indices, { indices: true }).values)
                : new Uint32Array(Array.from({ length: position.count }, (_, i) => i))
            const source = Array.from(indices)
            const attributes: any = {
                POSITION: position.values,
                NORMAL: normal ? normal.values : undefined,
                TEXCOORD_0: uv ? uv.values : undefined,
                JOINTS_0: validJointSets[0] ? validJointSets[0].joints : undefined,
                WEIGHTS_0: validJointSets[0] ? validJointSets[0].weights : undefined,
                JOINTS_1: validJointSets[1] ? validJointSets[1].joints : undefined,
                WEIGHTS_1: validJointSets[1] ? validJointSets[1].weights : undefined
            }
            const base = {
                attributes,
                material: primitive.material,
                primitiveIndex,
                targets: morphTargets.length ? morphTargets : undefined
            }
            const mode = primitive.mode === undefined ? 4 : primitive.mode

            if (mode === 4 || mode === 5 || mode === 6) {
                const triangles: number[] = []
                if (mode === 4) {
                    for (let i = 0; i + 2 < source.length; i += 3) triangles.push(source[i], source[i + 1], source[i + 2])
                } else if (mode === 5) {
                    for (let i = 2; i < source.length; i += 1) {
                        if (i % 2 === 0) triangles.push(source[i - 2], source[i - 1], source[i])
                        else triangles.push(source[i - 1], source[i - 2], source[i])
                    }
                } else {
                    for (let i = 1; i + 1 < source.length; i += 1) triangles.push(source[0], source[i], source[i + 1])
                }
                if (!triangles.length) return
                triangleCount += triangles.length / 3
                primitives.push({ ...base, indices: new Uint32Array(triangles), mode: "triangles" })
                return
            }

            if (mode === 0) {
                if (!source.length) return
                pointCount += source.length
                primitives.push({ ...base, indices: new Uint32Array(source), mode: "points" })
                return
            }

            if (mode === 1) {
                const pairs: number[] = []
                for (let i = 0; i + 1 < source.length; i += 2) pairs.push(source[i], source[i + 1])
                if (!pairs.length) return
                lineCount += pairs.length / 2
                primitives.push({ ...base, indices: new Uint32Array(pairs), mode: "lines" })
                return
            }

            if (mode === 2 || mode === 3) {
                const pairs: number[] = []
                if (mode === 2) {
                    for (let i = 0; i < source.length; i += 1) pairs.push(source[i], source[(i + 1) % source.length])
                } else {
                    for (let i = 0; i + 1 < source.length; i += 1) pairs.push(source[i], source[i + 1])
                }
                if (!pairs.length) return
                lineCount += pairs.length / 2
                primitives.push({ ...base, indices: new Uint32Array(pairs), mode: "lines" })
            }
        })

        meshes.push({
            id: `mesh-${meshIndex}`,
            name: meshDef.name || `mesh-${meshIndex}`,
            primitives,
            weights: Array.isArray(meshDef.weights) ? meshDef.weights.slice() : undefined
        })
        progress("网格", meshIndex + 1, gltfMeshes.length)
    })

    if (skins.length && !skinnedPrimitiveCount) {
        warnings.push("文件包含蒙皮，但网格没有 JOINTS_0 / WEIGHTS_0，按静态网格渲染")
    }
    const asset: ModelAssetType = {
        assetVersion: "1.0",
        nodes,
        meshes,
        materials,
        textures,
        animations: animations.length ? animations : undefined,
        skins: skins.length ? skins : undefined,
        metadata: {
            upAxis: "Y",
            unit: "meter",
            generator: `glTF 2.0 · ${sourceFormat}`,
            sourceFormat,
            warnings
        }
    }

    return {
        asset,
        stats: {
            nodes: nodes.length,
            meshes: meshes.length,
            triangles: triangleCount,
            lines: lineCount,
            points: pointCount,
            animations: animations.length,
            skins: skins.length
        },
        warnings
    }
}

function parseContainer(bytes: Uint8Array, name: string) {
    const ext = extensionOf(name)
    const isGlb = ext === "glb" || (
        bytes.byteLength >= 12 &&
        new DataView(bytes.buffer, bytes.byteOffset, 12).getUint32(0, true) === GLB_MAGIC
    )
    if (!isGlb) {
        const json = JSON.parse(new TextDecoder().decode(bytes).trim())
        return { json, bin: null, sourceFormat: "gltf" }
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    if (view.getUint32(0, true) !== GLB_MAGIC) throw new Error("不是有效的 GLB 文件")
    const version = view.getUint32(4, true)
    if (version !== 2) throw new Error(`暂不支持 GLB ${version}`)
    const total = view.getUint32(8, true)
    let offset = 12
    let json: any = null
    let bin: Uint8Array | null = null
    while (offset + 8 <= total) {
        const length = view.getUint32(offset, true)
        const type = view.getUint32(offset + 4, true)
        const data = new Uint8Array(bytes.buffer, bytes.byteOffset + offset + 8, length)
        if (type === CHUNK_JSON) json = JSON.parse(new TextDecoder().decode(data).trim())
        else if (type === CHUNK_BIN) bin = data
        offset += 8 + length
        if (length % 4) offset += 4 - length % 4
    }
    if (!json) throw new Error("GLB 里没有 JSON chunk")
    return { json, bin, sourceFormat: "glb" }
}

async function loadFromBuffer(
    bytes: Uint8Array,
    name: string,
    options: GltfLoadOptionsType
) {
    const container = parseContainer(bytes, name)
    if (!container.json.asset) {
        throw new Error("不是 glTF 2.0 文件；模型编辑器保存的 .scene.json 请用编辑器导入")
    }
    const files = fileMapOf(options.files)
    const result = await parseGltf(container.json, container.bin, container.sourceFormat, files, options)
    return result.asset
}

/**
 * 加载 glTF / GLB。
 *
 * - `loadGLTF("./model.glb")` 走 fetch，自动解析同目录 .bin 与贴图；
 * - `loadGLTF(arrayBuffer)` 处理已经读取的二进制；
 * - `loadGLTF(file, { files })` 处理浏览器多文件选择；
 * - 返回 ModelAsset，可直接交给 `renderer.addModel(asset)`。
 */
export async function loadGLTF(
    source: string | ArrayBuffer | ArrayBufferView | File | Blob | GltfSourceType,
    options: GltfLoadOptionsType = {}
): Promise<ModelAssetType> {
    const merged: GltfLoadOptionsType = { ...options }

    if (typeof source === "string") {
        const url = resolveUrl(source)
        const fetched = await fetchBytes(url)
        if (!merged.baseUrl) merged.baseUrl = new URL(".", url).href
        return loadFromBuffer(fetched, baseName(url), merged)
    }

    if (source && typeof source === "object" && "url" in source && (source as GltfSourceType).url) {
        const typed = source as GltfSourceType
        const url = resolveUrl(typed.url!)
        if (!merged.baseUrl) merged.baseUrl = typed.baseUrl || new URL(".", url).href
        if (typed.files && !merged.files) merged.files = typed.files
        const fetched = await fetchBytes(url)
        return loadFromBuffer(fetched, baseName(url), merged)
    }

    if (source && typeof source === "object" && "file" in source && (source as GltfSourceType).file) {
        const typed = source as GltfSourceType
        if (!merged.baseUrl && typed.baseUrl) merged.baseUrl = typed.baseUrl
        if (typed.files && !merged.files) merged.files = typed.files
        const file = typed.file!
        return loadFromBuffer(new Uint8Array(await file.arrayBuffer()), file.name, merged)
    }

    if (source && typeof source === "object" && "buffer" in source && (source as GltfSourceType).buffer) {
        const typed = source as GltfSourceType
        if (!merged.baseUrl && typed.baseUrl) merged.baseUrl = typed.baseUrl
        if (typed.files && !merged.files) merged.files = typed.files
        const bytes = toBytes(typed.buffer as ArrayBuffer | ArrayBufferView)
        return loadFromBuffer(bytes, "model.gltf", merged)
    }

    if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) {
        const bytes = toBytes(source as ArrayBuffer | ArrayBufferView)
        return loadFromBuffer(bytes, "model.glb", merged)
    }

    if (source && typeof source === "object" && typeof (source as Blob).arrayBuffer === "function") {
        const blob = source as File
        const bytes = new Uint8Array(await blob.arrayBuffer())
        return loadFromBuffer(bytes, blob.name || "model.glb", merged)
    }

    throw new Error("无法识别的 glTF 输入")
}

export async function loadGLTFFiles(files: File[], options: GltfLoadOptionsType = {}) {
    const list = Array.from(files || [])
    if (!list.length) throw new Error("没有选择文件")
    const primary = list.find((file) => extensionOf(file.name) === "glb")
        || list.find((file) => extensionOf(file.name) === "gltf")
    if (!primary) throw new Error("请选择 .glb 或 .gltf 文件")

    const bytes = new Uint8Array(await primary.arrayBuffer())
    return loadFromBuffer(bytes, primary.name, { ...options, files: list })
}

export const gltf: GltfLoaderType = {
    load: loadGLTF,
    loadFiles: loadGLTFFiles
}
