// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import { loadModelAssetJson, loadModelFiles, modelToJson, sceneDocumentToJson } from "../docs/editor/model-io.js"

function modelWithAnimation() {
    return {
        assetVersion: "1.0",
        nodes: [{ id: "node-1", name: "Node", translation: [0, 0, 0] }],
        meshes: [{
            id: "mesh-1",
            primitives: [{
                attributes: { POSITION: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]) },
                indices: new Uint32Array([0, 1, 2])
            }]
        }],
        materials: [],
        textures: [],
        skins: [],
        animations: [{
            id: "clip-1",
            name: "Clip",
            duration: 2.5,
            channels: [{
                node: "node-1",
                path: "translation",
                input: new Float32Array([0, 1]),
                output: new Float32Array([0, 0, 0, 1, 1, 1]),
                interpolation: "LINEAR"
            }]
        }]
    }
}

describe("editor scene document v2", () => {
    it("工程 JSON 使用普通数组保存动画通道", async () => {
        const text = modelToJson(modelWithAnimation())
        expect(text).not.toContain('"0":')
        const parsed = JSON.parse(text)

        expect(parsed.animations[0].channels[0].input).toEqual([0, 1])
        expect(parsed.animations[0].channels[0].output).toEqual([0, 0, 0, 1, 1, 1])
        expect(parsed.animations[0].duration).toBe(2.5)

        const roundtrip = await loadModelAssetJson(parsed)
        expect(roundtrip.model.animations[0].channels[0].input).toEqual([0, 1])
        expect(roundtrip.model.animations[0].channels[0].output).toEqual([0, 0, 0, 1, 1, 1])
        expect(roundtrip.model.animations[0].duration).toBe(2.5)
    })

    it("scene.json 带格式与版本包装，model 可直接加载", async () => {
        const document = JSON.parse(sceneDocumentToJson(modelWithAnimation(), { grid: true, snap: false }))
        expect(document.format).toBe("renderer3d.scene")
        expect(document.version).toBe(2)
        expect(document.editor).toEqual({ grid: true, snap: false })

        const roundtrip = await loadModelAssetJson(document.model)
        expect(roundtrip.model.meshes[0].primitives[0].attributes.POSITION).toBeInstanceOf(Float32Array)
        expect(roundtrip.model.animations[0].channels[0].input).toEqual([0, 1])
    })

    it("loadModelFiles 能识别 v2 工程包装并带回 editor 状态", async () => {
        const content = sceneDocumentToJson(modelWithAnimation(), { grid: false, snap: true })
        const file = {
            name: "test.scene.json",
            arrayBuffer: async () => new TextEncoder().encode(content).buffer
        }

        const result = await loadModelFiles([file])
        expect(result.sourceFormat).toBe("scene")
        expect(result.editor).toEqual({ grid: false, snap: true })
        expect(result.model.animations[0].channels[0].input).toEqual([0, 1])
    })
})
