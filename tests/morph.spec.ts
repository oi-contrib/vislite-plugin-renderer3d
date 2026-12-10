// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import Scene3D from "../src/core/scene"
import { addModelToScene } from "../src/core/model"
import ModelAnimationController from "../src/core/animation"
import type { ModelAssetType } from "../types/ModelAsset"

function morphTriangle(): ModelAssetType {
    return {
        assetVersion: "1.0",
        nodes: [{ id: "root", mesh: 0 }],
        meshes: [{
            primitives: [{
                attributes: { POSITION: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]) },
                targets: [{ POSITION: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]) }],
                indices: new Uint32Array([0, 1, 2]),
                mode: "triangles"
            }]
        }],
        materials: [{ baseColorFactor: [1, 1, 1, 1] }],
        textures: []
    }
}

describe("morph target", () => {
    it("按节点 weights 混合顶点增量", () => {
        const asset = morphTriangle()
        asset.nodes[0].weights = [1]
        const scene = new Scene3D()
        addModelToScene(scene, asset)
        const mesh = scene.primitives[0]
        if (mesh.kind !== "mesh") return
        expect(mesh.vertices[0]).toEqual([1, 0, 0])
        expect(mesh.vertices[1]).toEqual([1, 1, 0])
        expect(mesh.vertices[2]).toEqual([0, 1, 1])
    })

    it("节点没有 weights 时回退 mesh.weights", () => {
        const asset = morphTriangle()
        asset.meshes[0].weights = [0.5]
        const scene = new Scene3D()
        addModelToScene(scene, asset)
        const mesh = scene.primitives[0]
        if (mesh.kind !== "mesh") return
        expect(mesh.vertices[0][0]).toBeCloseTo(0.5)
        expect(mesh.vertices[1][1]).toBeCloseTo(0.5)
        expect(mesh.vertices[2][2]).toBeCloseTo(0.5)
    })

    it("weights 动画通道驱动 morph 并重建图元", () => {
        const asset = morphTriangle()
        asset.animations = [{
            name: "blend",
            channels: [{
                node: "root",
                path: "weights",
                input: [0, 1],
                output: [0, 1],
                interpolation: "LINEAR"
            }]
        }]
        const scene = new Scene3D()
        const controller = new ModelAnimationController(scene, asset)
        controller.seek(0.5)
        const mesh = scene.primitives[0]
        if (mesh.kind !== "mesh") return
        expect(mesh.vertices[0][0]).toBeCloseTo(0.5)
        expect(mesh.vertices[1][1]).toBeCloseTo(0.5)
        expect(mesh.vertices[2][2]).toBeCloseTo(0.5)
    })
})
