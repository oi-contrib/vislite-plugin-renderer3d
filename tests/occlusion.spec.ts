// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"

import Camera3D from "../src/core/camera"
import Scene3D from "../src/core/scene"
import { isPointOccluded } from "../src/core/occlusion"

function cameraAt(eyeDistance = 5) {
    return new Camera3D({
        center: [0, 0, 0],
        distance: eyeDistance,
        alpha: 0,
        beta: 0
    }).update()
}

describe("坐标轴文字遮挡", function () {
    it("不透明柱体会挡住它后方的文字锚点", function () {
        const scene = new Scene3D()
        scene.addBox({ x: 0, y: -0.5, z: 0, width: 1, height: 1, depth: 1 })
        const eye = cameraAt().eye() as [number, number, number]

        expect(isPointOccluded(scene, eye, [0, 0, -2])).toBe(true)
        expect(isPointOccluded(scene, eye, [0, 0, 6])).toBe(false)
    })

    it("偏离模型的锚点不会被误判为遮挡", function () {
        const scene = new Scene3D()
        scene.addBox({ x: 0, y: -0.5, z: 0, width: 1, height: 1, depth: 1 })
        const eye = cameraAt().eye() as [number, number, number]

        expect(isPointOccluded(scene, eye, [2, 0, -2])).toBe(false)
    })

    it("网格三角形会遮挡后方锚点", function () {
        const scene = new Scene3D()
        scene.addMesh({
            vertices: [[-1, -1, 0], [1, -1, 0], [0, 1, 0]],
            color: "#ffffff"
        })
        const eye = cameraAt().eye() as [number, number, number]

        expect(isPointOccluded(scene, eye, [0, 0, -2])).toBe(true)
    })

    it("线框网格不遮挡文字", function () {
        const scene = new Scene3D()
        scene.addMesh({
            vertices: [[-1, -1, 0], [1, -1, 0], [0, 1, 0]],
            color: "#ffffff",
            wireframe: true
        })
        const eye = cameraAt().eye() as [number, number, number]

        expect(isPointOccluded(scene, eye, [0, 0, -2])).toBe(false)
    })
})
