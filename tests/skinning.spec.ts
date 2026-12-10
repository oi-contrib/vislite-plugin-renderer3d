// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import Scene3D from "../src/core/scene"
import ModelAnimationController from "../src/core/animation"
import { addModelToScene } from "../src/core/model"
import type { ModelAssetType } from "../types/ModelAsset"

function skinnedTriangle(): ModelAssetType {
    return {
        assetVersion: "1.0",
        nodes: [
            { id: "root" },
            { id: "joint-0", parent: "root", translation: [0, 0, 0] },
            { id: "joint-1", parent: "root", translation: [1, 0, 0] },
            { id: "mesh", parent: "root", mesh: 0, skin: 0 }
        ],
        skins: [{
            joints: ["joint-0", "joint-1"],
            inverseBindMatrices: [
                [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
                [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 1]
            ]
        }],
        meshes: [{
            primitives: [{
                attributes: {
                    POSITION: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
                    JOINTS_0: new Float32Array([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]),
                    WEIGHTS_0: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])
                },
                indices: new Uint32Array([0, 1, 2]),
                mode: "triangles"
            }]
        }],
        materials: [{ baseColorFactor: [0.5, 0.5, 0.5, 1] }],
        textures: [],
        animations: [{
            name: "抬腿",
            channels: [{
                node: "joint-1",
                path: "translation",
                input: [0, 1],
                output: [1, 0, 0, 1, 2, 0],
                interpolation: "LINEAR"
            }]
        }]
    }
}

describe("glTF skinning", () => {
    it("把顶点烘焙到关节的世界坐标", () => {
        const scene = new Scene3D()
        addModelToScene(scene, skinnedTriangle())
        const primitive = scene.primitives[0]
        expect(primitive.kind).toBe("mesh")
        if (primitive.kind !== "mesh") return
        expect(primitive.vertices[0]).toEqual([0, 0, 0])
        expect(primitive.vertices[1]).toEqual([1, 0, 0])
        expect(primitive.vertices[2]).toEqual([0, 1, 0])
    })

    it("关节动画会带动蒙皮网格", () => {
        const scene = new Scene3D()
        const controller = new ModelAnimationController(scene, skinnedTriangle())
        const primitive = scene.primitives[0]
        if (primitive.kind !== "mesh") return
        expect(primitive.vertices[1]).toEqual([1, 0, 0])
        controller.seek(1)
        const moved = scene.primitives[0]
        if (moved.kind !== "mesh") return
        expect(moved.vertices[1]).toEqual([1, 2, 0])
        expect(moved.vertices[0]).toEqual([0, 0, 0])
    })

    it("JOINTS_1 / WEIGHTS_1 参与 8 权重混合", () => {
        const asset = skinnedTriangle()
        const primitive = asset.meshes[0].primitives[0]
        primitive.attributes.JOINTS_1 = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])
        primitive.attributes.WEIGHTS_1 = new Float32Array([0.5, 0, 0, 0, 0.5, 0, 0, 0, 0.5, 0, 0, 0])
        primitive.attributes.WEIGHTS_0 = new Float32Array([0.5, 0, 0, 0, 0.5, 0, 0, 0, 0.5, 0, 0, 0])
        asset.skins![0].inverseBindMatrices![1] = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

        const scene = new Scene3D()
        addModelToScene(scene, asset, { textures: false })
        const result = scene.primitives[0]
        if (result.kind !== "mesh") return
        expect(result.vertices[0][0]).toBeCloseTo(0.5)
    })
})
