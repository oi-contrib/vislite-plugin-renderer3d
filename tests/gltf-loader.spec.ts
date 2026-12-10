// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import { loadGLTF } from "../src/gltf/index"

function toBase64(bytes: Uint8Array) {
    let binary = ""
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
    return btoa(binary)
}

function triangleGltf() {
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
    const indices = new Uint16Array([0, 1, 2])
    const bytes = new Uint8Array(positions.byteLength + indices.byteLength)
    bytes.set(new Uint8Array(positions.buffer), 0)
    bytes.set(new Uint8Array(indices.buffer), positions.byteLength)

    return {
        asset: { version: "2.0" },
        buffers: [{ byteLength: bytes.byteLength, uri: `data:application/octet-stream;base64,${toBase64(bytes)}` }],
        bufferViews: [
            { buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
            { buffer: 0, byteOffset: positions.byteLength, byteLength: indices.byteLength }
        ],
        accessors: [
            { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
            { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" }
        ],
        meshes: [{ name: "triangle", primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
        nodes: [{ name: "root", mesh: 0 }]
    }
}

describe("glTF loader", () => {
    it("把动画通道解析到 ModelAsset", async () => {
        const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
        const indices = new Uint16Array([0, 1, 2])
        const times = new Float32Array([0, 1])
        const translations = new Float32Array([0, 0, 0, 2, 0, 0])
        const chunks = [
            new Uint8Array(positions.buffer),
            new Uint8Array(indices.buffer),
            new Uint8Array(times.buffer),
            new Uint8Array(translations.buffer)
        ]
        const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0))
        let offset = 0
        for (const chunk of chunks) {
            bytes.set(chunk, offset)
            offset += chunk.byteLength
        }
        const viewOffsets: number[] = []
        offset = 0
        for (const chunk of chunks) {
            viewOffsets.push(offset)
            offset += chunk.byteLength
        }

        const json = {
            asset: { version: "2.0" },
            buffers: [{ byteLength: bytes.byteLength, uri: `data:application/octet-stream;base64,${toBase64(bytes)}` }],
            bufferViews: [
                { buffer: 0, byteOffset: viewOffsets[0], byteLength: positions.byteLength },
                { buffer: 0, byteOffset: viewOffsets[1], byteLength: indices.byteLength },
                { buffer: 0, byteOffset: viewOffsets[2], byteLength: times.byteLength },
                { buffer: 0, byteOffset: viewOffsets[3], byteLength: translations.byteLength }
            ],
            accessors: [
                { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
                { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" },
                { bufferView: 2, componentType: 5126, count: 2, type: "SCALAR" },
                { bufferView: 3, componentType: 5126, count: 2, type: "VEC3" }
            ],
            meshes: [{ name: "triangle", primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
            nodes: [{ name: "root", mesh: 0 }],
            animations: [{
                name: "移动",
                samplers: [{ input: 2, output: 3, interpolation: "LINEAR" }],
                channels: [{ sampler: 0, target: { node: 0, path: "translation" } }]
            }]
        }
        const input = new TextEncoder().encode(JSON.stringify(json))
        const asset = await loadGLTF({ buffer: input })
        expect(asset.animations).toHaveLength(1)
        expect(asset.animations?.[0].name).toBe("移动")
        expect(asset.animations?.[0].channels[0].node).toBe("root")
        expect(Array.from(asset.animations?.[0].channels[0].output || [])).toEqual([0, 0, 0, 2, 0, 0])
    })


    it("解析蒙皮关节、逆绑定矩阵与顶点权重", async () => {
        const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
        const indices = new Uint16Array([0, 1, 2])
        const jointData = new Uint8Array([
            0, 0, 0, 0,
            1, 0, 0, 0,
            0, 0, 0, 0
        ])
        const weightData = new Float32Array([
            1, 0, 0, 0,
            0, 1, 0, 0,
            1, 0, 0, 0
        ])
        const inverseBind = new Float32Array([
            1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
            1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1
        ])
        const chunks = [
            new Uint8Array(positions.buffer),
            new Uint8Array(indices.buffer),
            jointData,
            new Uint8Array(weightData.buffer),
            new Uint8Array(inverseBind.buffer)
        ]
        const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0))
        let offset = 0
        const viewOffsets: number[] = []
        for (const chunk of chunks) {
            viewOffsets.push(offset)
            bytes.set(chunk, offset)
            offset += chunk.byteLength
        }
        const json = {
            asset: { version: "2.0" },
            buffers: [{ byteLength: bytes.byteLength, uri: `data:application/octet-stream;base64,${toBase64(bytes)}` }],
            bufferViews: [
                { buffer: 0, byteOffset: viewOffsets[0], byteLength: positions.byteLength },
                { buffer: 0, byteOffset: viewOffsets[1], byteLength: indices.byteLength },
                { buffer: 0, byteOffset: viewOffsets[2], byteLength: jointData.byteLength },
                { buffer: 0, byteOffset: viewOffsets[3], byteLength: weightData.byteLength },
                { buffer: 0, byteOffset: viewOffsets[4], byteLength: inverseBind.byteLength }
            ],
            accessors: [
                { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
                { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" },
                { bufferView: 2, componentType: 5121, count: 3, type: "VEC4" },
                { bufferView: 3, componentType: 5126, count: 3, type: "VEC4" },
                { bufferView: 4, componentType: 5126, count: 2, type: "MAT4" }
            ],
            meshes: [{
                name: "triangle",
                primitives: [{
                    attributes: { POSITION: 0, JOINTS_0: 2, WEIGHTS_0: 3 },
                    indices: 1
                }]
            }],
            nodes: [
                { name: "root", mesh: 0, skin: 0 },
                { name: "joint-a" },
                { name: "joint-b" }
            ],
            skins: [{ joints: [1, 2], inverseBindMatrices: 4 }]
        }
        const input = new TextEncoder().encode(JSON.stringify(json))
        const result = await loadGLTF({ buffer: input })
        // loadGLTF 返回 asset，stats 由 parseGLTFJson 单独暴露；这里验证资产字段。
        expect(result.skins).toHaveLength(1)
        expect(result.skins?.[0].joints).toEqual(["joint-a", "joint-b"])
        expect(result.skins?.[0].inverseBindMatrices).toHaveLength(2)
        expect(result.nodes[0].skin).toBe(0)
        expect(result.meshes[0].primitives[0].attributes.JOINTS_0).toHaveLength(12)
        expect(result.meshes[0].primitives[0].attributes.WEIGHTS_0).toHaveLength(12)
    })

    it("解析 morph targets、mesh / node weights 与 weights 动画", async () => {
        const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
        const target = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0])
        const times = new Float32Array([0, 1])
        const weights = new Float32Array([0, 1])
        const chunks = [
            new Uint8Array(positions.buffer),
            new Uint8Array(target.buffer),
            new Uint8Array(times.buffer),
            new Uint8Array(weights.buffer)
        ]
        const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0))
        let offset = 0
        const viewOffsets: number[] = []
        for (const chunk of chunks) {
            viewOffsets.push(offset)
            bytes.set(chunk, offset)
            offset += chunk.byteLength
        }
        const json = {
            asset: { version: "2.0" },
            buffers: [{ byteLength: bytes.byteLength, uri: `data:application/octet-stream;base64,${toBase64(bytes)}` }],
            bufferViews: [
                { buffer: 0, byteOffset: viewOffsets[0], byteLength: positions.byteLength },
                { buffer: 0, byteOffset: viewOffsets[1], byteLength: target.byteLength },
                { buffer: 0, byteOffset: viewOffsets[2], byteLength: times.byteLength },
                { buffer: 0, byteOffset: viewOffsets[3], byteLength: weights.byteLength }
            ],
            accessors: [
                { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
                { bufferView: 1, componentType: 5126, count: 3, type: "VEC3" },
                { bufferView: 2, componentType: 5126, count: 2, type: "SCALAR" },
                { bufferView: 3, componentType: 5126, count: 2, type: "SCALAR" }
            ],
            meshes: [{
                name: "triangle",
                weights: [1],
                primitives: [{
                    attributes: { POSITION: 0 },
                    targets: [{ POSITION: 1 }]
                }]
            }],
            nodes: [{ name: "root", mesh: 0, weights: [1] }],
            animations: [{
                name: "morph",
                samplers: [{ input: 2, output: 3, interpolation: "LINEAR" }],
                channels: [
                    { sampler: 0, target: { node: 0, path: "weights" } },
                    { sampler: 0, target: { path: "pointer", extensions: { KHR_animation_pointer: { pointer: "/nodes/0/weights" } } } }
                ]
            }]
        }
        const input = new TextEncoder().encode(JSON.stringify(json))
        const asset = await loadGLTF({ buffer: input })
        expect(asset.meshes[0].weights).toEqual([1])
        expect(asset.nodes[0].weights).toEqual([1])
        expect(asset.meshes[0].primitives[0].targets).toHaveLength(1)
        expect(Array.from(asset.meshes[0].primitives[0].targets?.[0].POSITION || [])).toEqual(Array.from(target))
        expect(asset.animations?.[0].channels[0].path).toBe("weights")
        expect(asset.animations?.[0].channels[1].path).toBe("weights")
        expect(asset.animations?.[0].channels[1].node).toBe(asset.nodes[0].id)
    })

    it("把 data URI 的三角面解析成 ModelAsset", async () => {
        const json = triangleGltf()
        const input = new TextEncoder().encode(JSON.stringify(json))
        const asset = await loadGLTF({ buffer: input })

        expect(asset.assetVersion).toBe("1.0")
        expect(asset.nodes).toHaveLength(1)
        expect(asset.meshes).toHaveLength(1)
        expect(asset.meshes[0].primitives[0].mode).toBe("triangles")
        expect(Array.from(asset.meshes[0].primitives[0].indices || [])).toEqual([0, 1, 2])
        expect(asset.metadata?.sourceFormat).toBe("gltf")
    })

    it("过滤失效关节时同步过滤 inverseBindMatrices 行", async () => {
        const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
        const indices = new Uint16Array([0, 1, 2])
        const matrices = new Float32Array([
            1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
            2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1
        ])
        const chunks = [new Uint8Array(positions.buffer), new Uint8Array(indices.buffer), new Uint8Array(matrices.buffer)]
        const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0))
        const offsets: number[] = []
        let offset = 0
        chunks.forEach((chunk) => {
            offsets.push(offset)
            bytes.set(chunk, offset)
            offset += chunk.byteLength
        })
        const json = {
            asset: { version: "2.0" },
            buffers: [{ byteLength: bytes.byteLength, uri: `data:application/octet-stream;base64,${toBase64(bytes)}` }],
            bufferViews: [
                { buffer: 0, byteOffset: offsets[0], byteLength: positions.byteLength },
                { buffer: 0, byteOffset: offsets[1], byteLength: indices.byteLength },
                { buffer: 0, byteOffset: offsets[2], byteLength: matrices.byteLength }
            ],
            accessors: [
                { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
                { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" },
                { bufferView: 2, componentType: 5126, count: 2, type: "MAT4" }
            ],
            meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
            nodes: [{ name: "root", mesh: 0, skin: 0 }],
            skins: [{ joints: [0, 99], inverseBindMatrices: 2, skeleton: 0 }]
        }
        const input = new TextEncoder().encode(JSON.stringify(json))
        const asset = await loadGLTF({ buffer: input })

        expect(asset.skins?.[0].joints).toEqual(["root"])
        expect(asset.skins?.[0].inverseBindMatrices).toHaveLength(1)
        expect(asset.skins?.[0].inverseBindMatrices?.[0][0]).toBe(1)
    })
})
