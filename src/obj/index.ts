/*!
 * OBJ 浏览器适配器：解析 OBJ / MTL 为 ModelAsset。
 * 只处理静态几何与基础材质，不处理动画、骨骼或 OBJ 之外的扩展。
 */

import type { ModelAssetType, ModelMaterialType, ModelPrimitiveType, ModelTextureType } from "../../types/ModelAsset"
import type { LoaderInputType, LoaderOptionsType, LoaderResultType } from "../../types/Loader"
import { readRelative, readSource, textOf, textureFromUri } from "../loaders/common"

interface ObjMaterialDefType {
    name: string
    color: [number, number, number]
    opacity: number
    textureUri?: string
}

function numberList(text: string, fallback = 0) {
    return text.trim().split(/\s+/).map((value) => {
        const number = Number.parseFloat(value)
        return Number.isFinite(number) ? number : fallback
    })
}

function parseMtl(text: string, out: Map<string, ObjMaterialDefType>) {
    let current: ObjMaterialDefType | null = null
    text.split(/\r?\n/).forEach((line) => {
        const clean = line.replace(/#.*$/, "").trim()
        if (!clean) return
        const parts = clean.split(/\s+/)
        const key = parts[0]
        if (key === "newmtl") {
            current = { name: parts.slice(1).join(" ") || "default", color: [1, 1, 1], opacity: 1 }
            out.set(current.name, current)
        } else if (!current) {
            return
        } else if (key === "Kd") {
            const values = numberList(parts.slice(1).join(" "))
            current.color = [values[0], values[1], values[2]]
                .map((value) => value > 1 ? value / 255 : value) as [number, number, number]
        } else if (key === "d" || key === "Tr") {
            const value = Number.parseFloat(parts[1])
            if (Number.isFinite(value)) current.opacity = key === "Tr" ? 1 - value : value
        } else if (key === "map_Kd") {
            // map_Kd 可能带 -s / -o 等选项，取最后一个不以 - 开头的片段作为路径。
            const tokens = parts.slice(1)
            for (let i = tokens.length - 1; i >= 0; i -= 1) {
                if (!tokens[i].startsWith("-")) {
                    current.textureUri = tokens.slice(i).join(" ")
                    break
                }
            }
        }
    })
    return out
}

function normalizeIndex(raw: string, count: number) {
    const value = Number.parseInt(raw, 10)
    if (!Number.isFinite(value) || value === 0) return -1
    return value < 0 ? count + value : value - 1
}

interface CornerType {
    position: number
    uv: number
    normal: number
}

interface GroupType {
    object: string
    material: string
    vertices: number[][]
    uvs: number[][]
    normals: number[][]
    indices: number[]
    lookup: Map<string, number>
    hasUv: boolean
    hasNormal: boolean
}

function parseObj(text: string, materials: Map<string, ObjMaterialDefType>) {
    const positions: number[][] = []
    const uvs: number[][] = []
    const normals: number[][] = []
    const groups = new Map<string, GroupType>()
    let object = "OBJ"
    let material = "default"

    function groupFor() {
        const key = `${object}\u0000${material}`
        let group = groups.get(key)
        if (!group) {
            group = {
                object,
                material,
                vertices: [],
                uvs: [],
                normals: [],
                indices: [],
                lookup: new Map(),
                hasUv: true,
                hasNormal: true
            }
            groups.set(key, group)
        }
        return group
    }

    function addCorner(group: GroupType, corner: CornerType) {
        if (corner.position < 0 || corner.position >= positions.length) return -1
        const key = `${corner.position}/${corner.uv}/${corner.normal}`
        const found = group.lookup.get(key)
        if (found !== undefined) return found

        const index = group.vertices.length
        group.vertices.push(positions[corner.position])
        group.lookup.set(key, index)

        if (corner.uv >= 0 && uvs[corner.uv]) {
            group.uvs.push(uvs[corner.uv])
        } else {
            group.uvs.push([0, 0])
            group.hasUv = false
        }

        if (corner.normal >= 0 && normals[corner.normal]) {
            group.normals.push(normals[corner.normal])
        } else {
            group.normals.push([0, 1, 0])
            group.hasNormal = false
        }
        return index
    }

    text.split(/\r?\n/).forEach((line) => {
        const clean = line.replace(/#.*$/, "").trim()
        if (!clean) return
        const parts = clean.split(/\s+/)
        const key = parts[0]

        if (key === "v" && parts.length >= 4) {
            positions.push(numberList(parts.slice(1, 4).join(" ")))
        } else if (key === "vt" && parts.length >= 3) {
            uvs.push(numberList(parts.slice(1, 3).join(" ")))
        } else if (key === "vn" && parts.length >= 4) {
            normals.push(numberList(parts.slice(1, 4).join(" ")))
        } else if (key === "o" || key === "g") {
            object = parts.slice(1).join(" ") || "OBJ"
        } else if (key === "usemtl") {
            material = parts.slice(1).join(" ") || "default"
        } else if (key === "f" && parts.length >= 4) {
            const corners = parts.slice(1).map((token) => {
                const values = token.split("/")
                return {
                    position: normalizeIndex(values[0], positions.length),
                    uv: values[1] ? normalizeIndex(values[1], uvs.length) : -1,
                    normal: values[2] ? normalizeIndex(values[2], normals.length) : -1
                }
            })
            if (corners.length < 3) return
            const group = groupFor()
            const first = addCorner(group, corners[0])
            for (let i = 1; i + 1 < corners.length; i += 1) {
                const second = addCorner(group, corners[i])
                const third = addCorner(group, corners[i + 1])
                if (first >= 0 && second >= 0 && third >= 0) group.indices.push(first, second, third)
            }
        }
    })

    return { positions, uvs, normals, groups, materials }
}

function flatten(points: number[][], size = 3) {
    const out = new Float32Array(points.length * size)
    points.forEach((point, index) => {
        for (let c = 0; c < size; c += 1) out[index * size + c] = point[c] || 0
    })
    return out
}

async function buildAsset(
    parsed: ReturnType<typeof parseObj>,
    context: Awaited<ReturnType<typeof readSource>>,
    options: LoaderOptionsType,
    warnings: string[]
) {
    const usedMaterialNames = new Set<string>()
    parsed.groups.forEach((group) => usedMaterialNames.add(group.material))

    const materials: ModelMaterialType[] = []
    const textures: ModelTextureType[] = []
    const materialIndex = new Map<string, number>()
    const warnedMaterials = new Set<string>()

    for (const name of usedMaterialNames) {
        const def = parsed.materials.get(name)
        let textureIndex: number | undefined
        if (def && def.textureUri) {
            const texture = await textureFromUri(def.textureUri, context, options)
            if (texture) {
                textureIndex = textures.length
                textures.push(texture)
            } else {
                warnings.push(`OBJ 材质 ${name} 的贴图 ${def.textureUri} 没有找到`)
            }
        }
        materialIndex.set(name, materials.length)
        materials.push({
            id: `material-${name}`,
            name,
            baseColorFactor: def ? [def.color[0], def.color[1], def.color[2], def.opacity] : [1, 1, 1, 1],
            baseColorTexture: textureIndex,
            alphaMode: def && def.opacity < 1 ? "BLEND" : "OPAQUE"
        })
        if (!def && !warnedMaterials.has(name)) {
            warnings.push(`OBJ 使用了材质 ${name}，但没有找到对应的 MTL 定义`)
            warnedMaterials.add(name)
        }
    }

    const nodes: any[] = []
    const meshes: any[] = []
    let triangleCount = 0

    for (const group of parsed.groups.values()) {
        if (!group.indices.length) continue
        const primitive: ModelPrimitiveType = {
            attributes: {
                POSITION: flatten(group.vertices),
                NORMAL: group.hasNormal ? flatten(group.normals) : undefined,
                TEXCOORD_0: group.hasUv ? flatten(group.uvs, 2) : undefined
            },
            indices: new Uint32Array(group.indices),
            material: materialIndex.get(group.material),
            mode: "triangles"
        }
        triangleCount += group.indices.length / 3
        const meshIndex = meshes.length
        meshes.push({
            id: `mesh-${meshes.length}`,
            name: group.object,
            primitives: [primitive]
        })
        nodes.push({
            id: nodes.length ? `${group.object}#${nodes.length}` : group.object,
            name: group.object,
            mesh: meshIndex
        })
    }

    const asset: ModelAssetType = {
        assetVersion: "1.0",
        nodes,
        meshes,
        materials,
        textures,
        metadata: {
            upAxis: "Y",
            unit: "meter",
            generator: "OBJ",
            sourceFormat: "obj",
            warnings
        }
    }
    const result: LoaderResultType = {
        asset,
        stats: {
            nodes: nodes.length,
            meshes: meshes.length,
            triangles: triangleCount,
            lines: 0,
            points: 0
        },
        warnings
    }
    return result
}

export async function loadOBJ(
    input: LoaderInputType,
    options: LoaderOptionsType = {}
): Promise<ModelAssetType> {
    const context = await readSource(input, options, "model.obj")
    const text = textOf(context.bytes)
    const warnings: string[] = []
    const materials = new Map<string, ObjMaterialDefType>()

    const mtllibs: string[] = []
    text.split(/\r?\n/).forEach((line) => {
        const match = line.match(/^\s*mtllib\s+(.+)$/i)
        if (match) mtllibs.push(match[1].trim())
    })
    for (const filename of mtllibs) {
        const bytes = await readRelative(filename, context, options)
        if (!bytes) {
            warnings.push(`OBJ 声明了材质库 ${filename}，但没有找到`)
            continue
        }
        parseMtl(textOf(bytes), materials)
    }

    const parsed = parseObj(text, materials)
    const result = await buildAsset(parsed, context, options, warnings)
    if (options.onProgress) options.onProgress("OBJ", 1, 1)
    return result.asset
}

/**
 * 直接解析 OBJ 文本，不解析同目录 MTL 与贴图；适合内联示例或测试。
 */
export function loadOBJText(text: string): ModelAssetType {
    const parsed = parseObj(text, new Map())
    const used = new Set<string>()
    parsed.groups.forEach((group) => used.add(group.material))
    const materials: ModelMaterialType[] = []
    const materialIndex = new Map<string, number>()
    used.forEach((name) => {
        materialIndex.set(name, materials.length)
        materials.push({ id: `material-${name}`, name, baseColorFactor: [1, 1, 1, 1] })
    })

    const nodes: any[] = []
    const meshes: any[] = []
    const usedNodeIds = new Set<string>()
    for (const group of parsed.groups.values()) {
        if (!group.indices.length) continue
        const meshIndex = meshes.length
        const baseId = group.object || `mesh-${meshIndex}`
        let nodeId = baseId
        let suffix = 1
        while (usedNodeIds.has(nodeId)) {
            nodeId = `${baseId}#${suffix}`
            suffix += 1
        }
        usedNodeIds.add(nodeId)
        meshes.push({
            id: `mesh-${meshIndex}`,
            name: group.object,
            primitives: [{
                attributes: {
                    POSITION: flatten(group.vertices),
                    NORMAL: group.hasNormal ? flatten(group.normals) : undefined,
                    TEXCOORD_0: group.hasUv ? flatten(group.uvs, 2) : undefined
                },
                indices: new Uint32Array(group.indices),
                material: materialIndex.get(group.material),
                mode: "triangles"
            }]
        })
        nodes.push({ id: nodeId, name: group.object, mesh: meshIndex })
    }
    return {
        assetVersion: "1.0",
        nodes,
        meshes,
        materials,
        textures: [],
        metadata: { upAxis: "Y", unit: "meter", generator: "OBJ", sourceFormat: "obj", warnings: [] }
    }
}

export const obj = {
    load: loadOBJ,
    loadText: loadOBJText
}
