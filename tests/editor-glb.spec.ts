// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import { modelToGlb } from "../docs/editor/model-io.js"

function readGlbJson(bytes: Uint8Array) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    expect(view.getUint32(0, true)).toBe(0x46546c67)
    let offset = 12
    while (offset + 8 <= bytes.byteLength) {
        const length = view.getUint32(offset, true)
        const type = view.getUint32(offset + 4, true)
        if (type === 0x4e4f534a) {
            return JSON.parse(new TextDecoder().decode(bytes.subarray(offset + 8, offset + 8 + length)).trim())
        }
        offset += 8 + length
        if (length % 4) offset += 4 - length % 4
    }
    throw new Error("GLB 没有 JSON chunk")
}

function texturedModel() {
    const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    return {
        nodes: [
            { id: "root" },
            { id: "mesh-node", parent: "root", mesh: 0, skin: 0 },
            { id: "orphan", parent: "missing" }
        ],
        meshes: [{
            id: "mesh",
            primitives: [{
                attributes: {
                    POSITION: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
                    NORMAL: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1])
                },
                indices: new Uint32Array([0, 1, 2]),
                material: 0
            }]
        }],
        materials: [{
            name: "Material",
            baseColorTexture: 0,
            emissiveTexture: 0,
            emissiveFactor: [1, 0.5, 0],
            normalTexture: 0,
            normalTextureScale: 0.8,
            metallicRoughnessTexture: 0,
            occlusionTexture: 0,
            occlusionTextureStrength: 0.6
        }],
        textures: [{
            id: "texture",
            name: "texture.png",
            mimeType: "image/png",
            bytes: new Uint8Array([1, 2, 3, 4])
        }],
        skins: [{
            id: "skin",
            joints: ["root", "missing"],
            inverseBindMatrices: [matrix, matrix],
            skeleton: "root"
        }],
        animations: []
    }
}

describe("editor GLB exporter", () => {
    it("写出全部材质贴图槽并过滤失效 skin 关节与 IBM", () => {
        const gltf = readGlbJson(modelToGlb(texturedModel()))

        expect(gltf.materials[0].pbrMetallicRoughness.baseColorTexture.index).toBe(0)
        expect(gltf.materials[0].pbrMetallicRoughness.metallicRoughnessTexture.index).toBe(0)
        expect(gltf.materials[0].emissiveTexture.index).toBe(0)
        expect(gltf.materials[0].normalTexture.index).toBe(0)
        expect(gltf.materials[0].normalTexture.scale).toBe(0.8)
        expect(gltf.materials[0].occlusionTexture.index).toBe(0)
        expect(gltf.materials[0].occlusionTexture.strength).toBe(0.6)

        expect(gltf.skins[0].joints).toEqual([0])
        expect(gltf.skins[0].skeleton).toBe(0)
        const accessor = gltf.accessors[gltf.skins[0].inverseBindMatrices]
        expect(accessor.count).toBe(1)

        expect(gltf.nodes[1].skin).toBe(0)
        expect(gltf.scenes[0].nodes).toContain(2)
    })
})
