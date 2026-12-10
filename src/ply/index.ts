/*!
 * PLY 浏览器适配器：支持 ASCII / binary little-endian / binary big-endian。
 * 顶点位置、法线、UV、顶点颜色和三角面都会映射到 ModelAsset。
 */

import type { ModelAssetType, ModelPrimitiveType } from "../../types/ModelAsset"
import type { LoaderInputType, LoaderOptionsType, LoaderResultType } from "../../types/Loader"
import { readSource, textOf } from "../loaders/common"

type PlyScalarType = "char" | "uchar" | "short" | "ushort" | "int" | "uint" | "float" | "double"

interface PlyPropertyType {
    name: string
    type?: PlyScalarType
    countType?: PlyScalarType
    itemType?: PlyScalarType
    list?: boolean
}

interface PlyElementType {
    name: string
    count: number
    properties: PlyPropertyType[]
}

function flatten(points: number[][], size = 3) {
    const out = new Float32Array(points.length * size)
    points.forEach((point, index) => {
        for (let c = 0; c < size; c += 1) out[index * size + c] = point[c] || 0
    })
    return out
}

function parseHeader(text: string) {
    if (!/^ply\b/i.test(text.trim())) throw new Error("不是 PLY 文件")
    const lines = text.split(/\r?\n/)
    let format = "ascii"
    const elements: PlyElementType[] = []
    let current: PlyElementType | null = null

    for (const line of lines) {
        const clean = line.trim()
        if (!clean) continue
        if (clean.startsWith("format")) {
            const parts = clean.split(/\s+/)
            format = parts[1] || "ascii"
        } else if (clean.startsWith("element")) {
            const parts = clean.split(/\s+/)
            current = { name: parts[1], count: Number(parts[2]) || 0, properties: [] }
            elements.push(current)
        } else if (clean.startsWith("property") && current) {
            const parts = clean.split(/\s+/)
            if (parts[1] === "list") {
                current.properties.push({
                    name: parts[4],
                    list: true,
                    countType: parts[2] as PlyScalarType,
                    itemType: parts[3] as PlyScalarType
                })
            } else {
                current.properties.push({ name: parts[2], type: parts[1] as PlyScalarType })
            }
        } else if (clean === "end_header") {
            break
        }
    }
    return { format, elements }
}

function findHeaderEnd(bytes: Uint8Array) {
    const marker = new TextEncoder().encode("end_header")
    for (let i = 0; i + marker.length <= bytes.length; i += 1) {
        let match = true
        for (let c = 0; c < marker.length; c += 1) {
            if (bytes[i + c] !== marker[c]) { match = false; break }
        }
        if (match) {
            let end = i + marker.length
            while (end < bytes.length && bytes[end] !== 10 && bytes[end] !== 13) end += 1
            if (end < bytes.length && bytes[end] === 13) end += 1
            if (end < bytes.length && bytes[end] === 10) end += 1
            return end
        }
    }
    throw new Error("PLY 缺少 end_header")
}

function readValue(view: DataView, offset: number, type: PlyScalarType, little: boolean) {
    switch (type) {
        case "char": return { value: view.getInt8(offset), size: 1 }
        case "uchar": return { value: view.getUint8(offset), size: 1 }
        case "short": return { value: view.getInt16(offset, little), size: 2 }
        case "ushort": return { value: view.getUint16(offset, little), size: 2 }
        case "int": return { value: view.getInt32(offset, little), size: 4 }
        case "uint": return { value: view.getUint32(offset, little), size: 4 }
        case "float": return { value: view.getFloat32(offset, little), size: 4 }
        case "double": return { value: view.getFloat64(offset, little), size: 8 }
        default: return { value: 0, size: 0 }
    }
}

interface RawVertexType {
    values: { [name: string]: number }
    color?: number[]
    uv?: number[]
}

function parseAsciiData(data: string, elements: PlyElementType[]) {
    const tokens = data.trim().split(/\s+/)
    let cursor = 0
    const vertices: RawVertexType[] = []
    const faces: number[][] = []

    function next() {
        const token = tokens[cursor]
        cursor += 1
        return token === undefined ? 0 : Number(token)
    }

    elements.forEach((element) => {
        for (let row = 0; row < element.count; row += 1) {
            if (element.name === "vertex") {
                const values: { [name: string]: number } = {}
                element.properties.forEach((property) => {
                    if (property.list) {
                        const count = next()
                        for (let i = 0; i < count; i += 1) next()
                    } else {
                        values[property.name] = next()
                    }
                })
                vertices.push({
                    values,
                    color: colorValues(values),
                    uv: uvValues(values)
                })
            } else if (element.name === "face") {
                let indices: number[] = []
                element.properties.forEach((property) => {
                    if (property.list) {
                        const count = next()
                        if (property.name.indexOf("vertex") >= 0 || !indices.length) {
                            for (let i = 0; i < count; i += 1) indices.push(next())
                        } else {
                            for (let i = 0; i < count; i += 1) next()
                        }
                    } else {
                        next()
                    }
                })
                if (indices.length >= 3) faces.push(indices)
            } else {
                element.properties.forEach((property) => {
                    if (property.list) {
                        const count = next()
                        for (let i = 0; i < count; i += 1) next()
                    } else {
                        next()
                    }
                })
            }
        }
    })
    return { vertices, faces }
}

function parseBinaryData(bytes: Uint8Array, offset: number, elements: PlyElementType[], little: boolean) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let cursor = offset
    const vertices: RawVertexType[] = []
    const faces: number[][] = []

    elements.forEach((element) => {
        for (let row = 0; row < element.count; row += 1) {
            if (element.name === "vertex") {
                const values: { [name: string]: number } = {}
                element.properties.forEach((property) => {
                    if (property.list && property.countType && property.itemType) {
                        const count = readValue(view, cursor, property.countType, little)
                        cursor += count.size
                        for (let i = 0; i < count.value; i += 1) {
                            cursor += readValue(view, cursor, property.itemType, little).size
                        }
                    } else if (property.type) {
                        const value = readValue(view, cursor, property.type, little)
                        cursor += value.size
                        values[property.name] = value.value
                    }
                })
                vertices.push({
                    values,
                    color: colorValues(values),
                    uv: uvValues(values)
                })
            } else if (element.name === "face") {
                let indices: number[] = []
                element.properties.forEach((property) => {
                    if (property.list && property.countType && property.itemType) {
                        const count = readValue(view, cursor, property.countType, little)
                        cursor += count.size
                        for (let i = 0; i < count.value; i += 1) {
                            const value = readValue(view, cursor, property.itemType, little)
                            cursor += value.size
                            if (property.name.indexOf("vertex") >= 0 || !indices.length) indices.push(value.value)
                        }
                    } else if (property.type) {
                        cursor += readValue(view, cursor, property.type, little).size
                    }
                })
                if (indices.length >= 3) faces.push(indices)
            } else {
                element.properties.forEach((property) => {
                    if (property.list && property.countType && property.itemType) {
                        const count = readValue(view, cursor, property.countType, little)
                        cursor += count.size
                        for (let i = 0; i < count.value; i += 1) {
                            cursor += readValue(view, cursor, property.itemType, little).size
                        }
                    } else if (property.type) {
                        cursor += readValue(view, cursor, property.type, little).size
                    }
                })
            }
        }
    })
    return { vertices, faces }
}

function colorValues(values: { [name: string]: number }) {
    const r = values.red !== undefined ? values.red : values.r
    const g = values.green !== undefined ? values.green : values.g
    const b = values.blue !== undefined ? values.blue : values.b
    if (r === undefined || g === undefined || b === undefined) return undefined
    const alpha = values.alpha !== undefined ? values.alpha : values.a !== undefined ? values.a : 1
    const normalize = (value: number) => value > 1 ? value / 255 : value
    return [normalize(r), normalize(g), normalize(b), alpha > 1 ? alpha / 255 : alpha]
}

function uvValues(values: { [name: string]: number }) {
    const u = values.u !== undefined ? values.u : values.texture_u !== undefined ? values.texture_u : values.s
    const v = values.v !== undefined ? values.v : values.texture_v !== undefined ? values.texture_v : values.t
    if (u === undefined || v === undefined) return undefined
    return [u, v]
}

function buildAsset(rawVertices: RawVertexType[], faces: number[][], warnings: string[]) {
    if (!rawVertices.length) throw new Error("PLY 没有顶点")
    const positions: number[][] = []
    const normals: number[][] = []
    const uvs: number[][] = []
    const colors: number[][] = []
    let hasNormal = true
    let hasUv = true
    let hasColor = true

    rawVertices.forEach((vertex) => {
        positions.push([
            vertex.values.x || 0,
            vertex.values.y || 0,
            vertex.values.z || 0
        ])
        if (vertex.values.nx !== undefined && vertex.values.ny !== undefined && vertex.values.nz !== undefined) {
            normals.push([vertex.values.nx, vertex.values.ny, vertex.values.nz])
        } else {
            hasNormal = false
        }
        if (vertex.uv) uvs.push(vertex.uv)
        else hasUv = false
        if (vertex.color) colors.push(vertex.color)
        else hasColor = false
    })

    const validFaces: number[][] = []
    let droppedFaces = 0
    faces.forEach((face) => {
        const valid = face.filter((index) => Number.isInteger(index) && index >= 0 && index < positions.length)
        if (valid.length >= 3 && valid.length === face.length) validFaces.push(valid)
        else droppedFaces += 1
    })
    if (droppedFaces) warnings.push(`PLY 有 ${droppedFaces} 个面包含越界顶点索引，已跳过`)

    const primitive: ModelPrimitiveType = {
        attributes: {
            POSITION: flatten(positions),
            NORMAL: hasNormal ? flatten(normals) : undefined,
            TEXCOORD_0: hasUv ? flatten(uvs, 2) : undefined,
            COLOR_0: hasColor ? flatten(colors, 4) : undefined
        },
        indices: validFaces.length
            ? new Uint32Array(validFaces.reduce((list, face) => {
                for (let i = 1; i + 1 < face.length; i += 1) list.push(face[0], face[i], face[i + 1])
                return list
            }, [] as number[]))
            : new Uint32Array(Array.from({ length: positions.length }, (_, i) => i)),
        mode: validFaces.length ? "triangles" : "points"
    }
    const triangleCount = validFaces.length
        ? validFaces.reduce((sum, face) => sum + Math.max(0, face.length - 2), 0)
        : 0

    const asset: ModelAssetType = {
        assetVersion: "1.0",
        nodes: [{ id: "PLY", name: "PLY", mesh: 0 }],
        meshes: [{ id: "mesh-0", name: "PLY", primitives: [primitive] }],
        materials: [],
        textures: [],
        metadata: {
            upAxis: "Y",
            unit: "meter",
            generator: "PLY",
            sourceFormat: "ply",
            warnings
        }
    }
    const result: LoaderResultType = {
        asset,
        stats: {
            nodes: 1,
            meshes: 1,
            triangles: triangleCount,
            lines: 0,
            points: primitive.mode === "points" ? positions.length : 0
        },
        warnings
    }
    return result
}

export function loadPLYText(text: string): ModelAssetType {
    const header = parseHeader(text)
    const headerEnd = text.search(/\r?\nend_header\b/)
    if (headerEnd < 0) throw new Error("PLY 缺少 end_header")
    const dataStart = text.indexOf("\n", headerEnd + 1)
    const data = dataStart >= 0 ? text.slice(dataStart + 1) : ""
    const parsed = parseAsciiData(data, header.elements)
    return buildAsset(parsed.vertices, parsed.faces, []).asset
}

export async function loadPLY(
    input: LoaderInputType,
    options: LoaderOptionsType = {}
): Promise<ModelAssetType> {
    const context = await readSource(input, options, "model.ply")
    const bytes = context.bytes
    const headerEnd = findHeaderEnd(bytes)
    const header = parseHeader(textOf(bytes.slice(0, headerEnd)))
    const warnings: string[] = []
    let parsed
    if (header.format === "ascii") {
        parsed = parseAsciiData(textOf(bytes.slice(headerEnd)), header.elements)
    } else {
        const little = header.format === "binary_little_endian"
        if (!little && header.format !== "binary_big_endian") throw new Error(`不支持的 PLY 格式 ${header.format}`)
        parsed = parseBinaryData(bytes, headerEnd, header.elements, little)
    }
    if (!parsed.vertices.length) throw new Error("PLY 没有顶点")
    if (options.onProgress) options.onProgress("PLY", 1, 1)
    return buildAsset(parsed.vertices, parsed.faces, warnings).asset
}

export const ply = {
    load: loadPLY,
    loadText: loadPLYText
}
