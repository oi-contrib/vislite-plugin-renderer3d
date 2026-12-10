// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import Scene3D from "../src/core/scene"
import { addModelToScene } from "../src/core/model"
import type { ModelAssetType } from "../types/ModelAsset"

function triangleAsset(): ModelAssetType {
    return {
        assetVersion: "1.0",
        nodes: [{ id: "root", translation: [2, 3, 0], mesh: 0 }],
        meshes: [{
            primitives: [{
                attributes: { POSITION: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]) },
                indices: new Uint32Array([0, 1, 2]),
                mode: "triangles",
                material: 0
            }]
        }],
        materials: [{ baseColorFactor: [1, 0, 0, 1] }],
        textures: []
    }
}

describe("ModelAsset scene adapter", () => {
    it("把节点位移烘焙到三角面顶点", () => {
        const scene = new Scene3D()
        addModelToScene(scene, triangleAsset())

        expect(scene.primitives).toHaveLength(1)
        const mesh = scene.primitives[0]
        expect(mesh.kind).toBe("mesh")
        expect(mesh.userData.nodeId).toBe("root")
        expect(mesh.opacity).toBe(1)
        if (mesh.kind !== "mesh") return
        expect(mesh.vertices[0]).toEqual([2, 3, 0])
        expect(mesh.vertices[1]).toEqual([3, 3, 0])
        expect(mesh.vertices[2]).toEqual([2, 4, 0])
        expect(mesh.color).toBe("rgb(255,0,0)")
    })

    it("顶点色与 baseColorFactor 相乘，而不是替换材质色", () => {
        const asset = triangleAsset()
        asset.materials[0].baseColorFactor = [0.5, 0.5, 0.5, 1]
        asset.meshes[0].primitives[0].attributes.COLOR_0 = new Float32Array([
            1, 0.5, 0, 1,
            1, 0.5, 0, 1,
            1, 0.5, 0, 1
        ])
        const scene = new Scene3D()
        addModelToScene(scene, asset)

        const mesh = scene.primitives[0]
        if (mesh.kind !== "mesh") return
        expect(mesh.colors?.[0]).toBe("rgb(128,64,0)")
    })
})
