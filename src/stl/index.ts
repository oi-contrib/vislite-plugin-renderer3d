/*!
 * STL 浏览器适配器：二进制 STL 与 ASCII STL 都解析成三角面 ModelAsset。
 * STL 没有材质、UV 和节点层级，只保留几何与法线。
 */

import type { ModelAssetType, ModelPrimitiveType } from "../../types/ModelAsset"
import type { LoaderInputType, LoaderOptionsType, LoaderResultType } from "../../types/Loader"
import { readSource, textOf } from "../loaders/common"

const TRIANGLE_BYTES = 50

function flatten(points: number[][], size = 3) {
    const out = new Float32Array(points.length * size)
    points.forEach((point, index) => {
        for (let c = 0; c < size; c += 1) out[index * size + c] = point[c] || 0
    })
    return out
}

function usableNormal(normal: number[], facet: number[][]) {
    if (Math.hypot(normal[0], normal[1], normal[2]) > 1e-8) return normal
    const a = facet[0] || [0, 0, 0]
    const b = facet[1] || [0, 0, 0]
    const c = facet[2] || [0, 0, 0]
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const cross = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0]
    ]
    const length = Math.hypot(cross[0], cross[1], cross[2])
    return length > 1e-8 ? [cross[0] / length, cross[1] / length, cross[2] / length] : [0, 1, 0]
}

function assetOf(positions: number[][], normals: number[][], warnings: string[]) {
    const primitive: ModelPrimitiveType = {
        attributes: {
            POSITION: flatten(positions),
            NORMAL: normals.length ? flatten(normals) : undefined
        },
        indices: new Uint32Array(Array.from({ length: positions.length }, (_, i) => i)),
        mode: "triangles"
    }
    const mesh = { id: "mesh-0", name: "STL", primitives: [primitive] }
    const asset: ModelAssetType = {
        assetVersion: "1.0",
        nodes: [{ id: "STL", name: "STL", mesh: 0 }],
        meshes: [mesh],
        materials: [],
        textures: [],
        metadata: {
            upAxis: "Y",
            unit: "meter",
            generator: "STL",
            sourceFormat: "stl",
            warnings
        }
    }
    const result: LoaderResultType = {
        asset,
        stats: {
            nodes: 1,
            meshes: 1,
            triangles: positions.length / 3,
            lines: 0,
            points: 0
        },
        warnings
    }
    return result
}

function parseAscii(text: string) {
    const positions: number[][] = []
    const normals: number[][] = []
    let normal = [0, 1, 0]
    let facet: number[][] = []

    text.split(/\r?\n/).forEach((line) => {
        const clean = line.trim()
        if (/^facet\s+normal/i.test(clean)) {
            const values = clean.split(/\s+/).slice(2).map(Number)
            normal = [values[0] || 0, values[1] || 0, values[2] || 0]
            facet = []
        } else if (/^vertex/i.test(clean)) {
            const values = clean.split(/\s+/).slice(1).map(Number)
            facet.push([values[0] || 0, values[1] || 0, values[2] || 0])
        } else if (/^endfacet/i.test(clean)) {
            if (facet.length === 3) {
                const usedNormal = usableNormal(normal, facet)
                facet.forEach((point) => {
                    positions.push(point)
                    normals.push(usedNormal)
                })
            }
            facet = []
        }
    })
    return { positions, normals }
}

function parseBinary(bytes: Uint8Array) {
    if (bytes.byteLength < 84) throw new Error("STL 文件过短")
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const count = view.getUint32(80, true)
    const expected = 84 + count * TRIANGLE_BYTES
    if (bytes.byteLength < expected) throw new Error("STL 三角形数量与文件长度不一致")

    const positions: number[][] = []
    const normals: number[][] = []
    let offset = 84
    for (let i = 0; i < count; i += 1) {
        const normal = [
            view.getFloat32(offset, true),
            view.getFloat32(offset + 4, true),
            view.getFloat32(offset + 8, true)
        ]
        const facet: number[][] = []
        for (let vertex = 0; vertex < 3; vertex += 1) {
            const base = offset + 12 + vertex * 12
            facet.push([
                view.getFloat32(base, true),
                view.getFloat32(base + 4, true),
                view.getFloat32(base + 8, true)
            ])
        }
        const usedNormal = usableNormal(normal, facet)
        facet.forEach((point) => {
            positions.push(point)
            normals.push(usedNormal)
        })
        offset += TRIANGLE_BYTES
    }
    return { positions, normals }
}

export function loadSTLText(text: string): ModelAssetType {
    const parsed = parseAscii(text)
    if (!parsed.positions.length) throw new Error("STL 里没有三角面")
    return assetOf(parsed.positions, parsed.normals, []).asset
}

export async function loadSTL(
    input: LoaderInputType,
    options: LoaderOptionsType = {}
): Promise<ModelAssetType> {
    const context = await readSource(input, options, "model.stl")
    const bytes = context.bytes
    const head = textOf(bytes.slice(0, Math.min(bytes.length, 512))).trim().toLowerCase()
    const parsed = head.startsWith("solid") && head.includes("facet")
        ? parseAscii(textOf(bytes))
        : parseBinary(bytes)
    if (!parsed.positions.length) throw new Error("STL 里没有三角面")
    if (options.onProgress) options.onProgress("STL", 1, 1)
    return assetOf(parsed.positions, parsed.normals, []).asset
}

export const stl = {
    load: loadSTL,
    loadText: loadSTLText
}
