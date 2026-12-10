// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import Scene3D from "../src/core/scene"
import ModelAnimationController from "../src/core/animation"
import { addModelToScene } from "../src/core/model"
import type { ModelAssetType } from "../types/ModelAsset"

function animatedTriangle(): ModelAssetType {
    return {
        assetVersion: "1.0",
        nodes: [{ id: "root", mesh: 0, translation: [0, 0, 0] }],
        meshes: [{
            primitives: [{
                attributes: { POSITION: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]) },
                indices: new Uint32Array([0, 1, 2]),
                mode: "triangles"
            }]
        }],
        materials: [{ baseColorFactor: [1, 1, 1, 1] }],
        textures: [],
        animations: [{
            name: "移动",
            channels: [{
                node: "root",
                path: "translation",
                input: [0, 1],
                output: [0, 0, 0, 2, 0, 0],
                interpolation: "LINEAR"
            }]
        }]
    }
}

describe("glTF node animation", () => {
    it("按时间插值并替换场景图元", () => {
        const scene = new Scene3D()
        const controller = new ModelAnimationController(scene, animatedTriangle())
        const first = scene.primitives[0]
        expect(first.kind).toBe("mesh")
        if (first.kind !== "mesh") return
        expect(first.vertices[0]).toEqual([0, 0, 0])

        controller.seek(1)
        const second = scene.primitives[0]
        if (second.kind !== "mesh") return
        expect(second.vertices[0]).toEqual([2, 0, 0])
        expect(scene.primitives).toHaveLength(1)
        expect(controller.duration).toBe(1)
        expect(controller.clips).toEqual(["移动"])
    })

    it("剪辑声明时长可以长于最后一个关键帧", () => {
        const scene = new Scene3D()
        const asset = animatedTriangle()
        asset.animations![0].duration = 3
        const controller = new ModelAnimationController(scene, asset)
        expect(controller.duration).toBe(3)
        controller.seek(3)
        const primitive = scene.primitives[0]
        if (primitive.kind !== "mesh") return
        // 空尾段保持最后一个关键帧姿态。
        expect(primitive.vertices[0]).toEqual([2, 0, 0])
        controller.play().update(0.4)
        expect(controller.currentTime).toBeCloseTo(0.4)
    })

    it("剪辑声明时长较短时仍不截断已有最后一个关键帧", () => {
        const scene = new Scene3D()
        const asset = animatedTriangle()
        asset.animations![0].duration = 0.5
        const controller = new ModelAnimationController(scene, asset)
        expect(controller.duration).toBe(1)
    })

    it("播放、暂停和选择片段", () => {
        const scene = new Scene3D()
        const controller = new ModelAnimationController(scene, animatedTriangle())
        controller.play().update(0.5)
        expect(controller.currentTime).toBe(0.5)
        const paused = scene.primitives[0]
        if (paused.kind !== "mesh") return
        expect(paused.vertices[0][0]).toBeCloseTo(1)

        controller.pause().update(0.5)
        expect(controller.currentTime).toBe(0.5)
        expect(controller.playing).toBe(false)
        expect(controller.selectClip("不存在")).toBe(controller)
    })

    it("dispose 只移除自己加入的图元", () => {
        const scene = new Scene3D()
        addModelToScene(scene, animatedTriangle())
        const controller = new ModelAnimationController(scene, animatedTriangle())
        expect(scene.primitives).toHaveLength(2)
        controller.dispose()
        expect(scene.primitives).toHaveLength(1)
    })

    it("前序图元变化后仍替换自己的图元", () => {
        const scene = new Scene3D()
        const controller = new ModelAnimationController(scene, animatedTriangle())
        scene.primitives.unshift({
            kind: "point", x: 0, y: 0, z: 0,
            color: "#ffffff", size: 1, opacity: 1
        } as any)

        controller.seek(1)
        expect(scene.primitives).toHaveLength(2)
        expect(scene.primitives[0].kind).toBe("point")
        expect(scene.primitives[1].kind).toBe("mesh")
        if (scene.primitives[1].kind === "mesh") {
            expect(scene.primitives[1].vertices[0]).toEqual([2, 0, 0])
        }
        controller.dispose()
        expect(scene.primitives).toHaveLength(1)
    })

    it("CUBICSPLINE 使用切线而不是只看关键帧值", () => {
        const scene = new Scene3D()
        const asset = animatedTriangle()
        asset.animations![0].channels[0] = {
            node: "root",
            path: "translation",
            input: [0, 1],
            output: [
                0, 0, 0,
                0, 0, 0,
                1, 0, 0,
                0, 0, 0,
                2, 0, 0,
                0, 0, 0
            ],
            interpolation: "CUBICSPLINE"
        }
        const controller = new ModelAnimationController(scene, asset)
        controller.seek(0.5)
        const primitive = scene.primitives[0]
        if (primitive.kind !== "mesh") return
        expect(primitive.vertices[0][0]).toBeCloseTo(1.125)
    })
})
