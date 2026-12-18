// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import { Matrix4 } from "vislite"

import Camera3D from "../src/core/camera"

describe("Camera3D", () => {

    it("按球面坐标计算相机位置", () => {
        const camera = new Camera3D({
            center: [0, 0, 0],
            distance: 5,
            alpha: 0,
            beta: 0
        }).setSize(200, 100)

        const eye = camera.eye()

        expect(eye[0]).toBeCloseTo(0, 10)
        expect(eye[1]).toBeCloseTo(0, 10)
        expect(eye[2]).toBeCloseTo(5, 10)
    })

    it("MVP 与 Matrix4 的 lookAt + perspective 一致", () => {
        const camera = new Camera3D({
            center: [0, 0.4, 0],
            distance: 4.2,
            alpha: 30,
            beta: 45,
            fov: 50,
            near: 0.1,
            far: 100
        }).setSize(300, 200)

        const eye = camera.eye()
        const expected = new Matrix4()
            .setValue()
            .lookAt(eye, [0, 0.4, 0], [0, 1, 0])
            .perspective(50 * Math.PI / 180, 300 / 200, 0.1, 100)
            .value()

        expect(camera.matrix()).toEqual(expected)
    })

    it("中心点投影到屏幕中心", () => {
        const camera = new Camera3D({
            center: [0, 0, 0],
            distance: 5,
            alpha: 0,
            beta: 0,
            fov: 90,
            near: 1,
            far: 10
        }).setSize(200, 100)

        const point = camera.project(0, 0, 0)

        expect(point[0]).toBeCloseTo(100, 8)
        expect(point[1]).toBeCloseTo(50, 8)
        expect(point[2]).toBeCloseTo(0.7777777778, 8)
    })

    it("横向偏移按视口宽度投影", () => {
        const camera = new Camera3D({
            center: [0, 0, 0],
            distance: 5,
            alpha: 0,
            beta: 0,
            fov: 90,
            near: 1,
            far: 10
        }).setSize(200, 100)

        const point = camera.project(1, 0, 0)

        expect(point[0]).toBeCloseTo(110, 8)
        expect(point[1]).toBeCloseTo(50, 8)
    })

    it("setSize 后重新计算投影", () => {
        const camera = new Camera3D({
            center: [0, 0, 0],
            distance: 5,
            alpha: 0,
            beta: 0,
            fov: 90,
            near: 1,
            far: 10
        }).setSize(200, 100)

        expect(camera.project(1, 0, 0)[0]).toBeCloseTo(110, 8)

        camera.setSize(400, 200)

        expect(camera.project(1, 0, 0)[0]).toBeCloseTo(220, 8)
        expect(camera.project(1, 0, 0)[1]).toBeCloseTo(100, 8)

        camera.setSize(0, 0)
        expect(Number.isFinite(camera.project(1, 0, 0)[0])).toBe(true)
        expect(Number.isFinite(camera.ray(0, 0).direction[0])).toBe(true)
    })

    it("正交相机使用 orthoSize 作为半高，并按视口宽高比展开", () => {
        const camera = new Camera3D({
            center: [0, 0, 0],
            distance: 5,
            alpha: 0,
            beta: 0,
            projection: "orthographic",
            orthoSize: 2
        }).setSize(200, 100)

        expect(camera.project(0, 0, 0)[0]).toBeCloseTo(100, 8)
        expect(camera.project(0, 0, 0)[1]).toBeCloseTo(50, 8)

        expect(camera.project(4, 0, 0)[0]).toBeCloseTo(200, 8)
        expect(camera.project(0, 2, 0)[1]).toBeCloseTo(0, 8)
    })

    it("正交投影与 Matrix4 的 lookAt + 自建正交矩阵一致", () => {
        const camera = new Camera3D({
            center: [0, 0, 0],
            distance: 5,
            alpha: 0,
            beta: 0,
            projection: "orthographic",
            orthoSize: 2,
            near: 0.1,
            far: 100
        }).setSize(200, 100)

        const eye = camera.eye()
        const view = new Matrix4()
            .setValue()
            .lookAt(eye, [0, 0, 0], [0, 1, 0])
            .value()
        const ortho = [
            1 / 4, 0, 0, 0,
            0, 1 / 2, 0, 0,
            0, 0, -2 / 99.9, 0,
            0, 0, -(100.1) / 99.9, 1
        ]
        const expected = new Matrix4()
            .setValue(view)
            .multiply(ortho)
            .value()

        expect(camera.matrix()).toEqual(expected)
    })

    it("修改相机参数后 update 生效", () => {
        const camera = new Camera3D({
            center: [0, 0, 0],
            distance: 5,
            alpha: 0,
            beta: 0
        }).setSize(200, 100)

        const first = camera.project(0, 0, 0)

        camera.distance = 8
        camera.update()

        const second = camera.project(0, 0, 0)

        expect(second[0]).toBeCloseTo(first[0], 8)
        expect(second[1]).toBeCloseTo(first[1], 8)
        expect(camera.eye()[2]).toBeCloseTo(8, 8)
    })

    it("俯视时左右两侧的射线仍然分开，不会退化成同一条", () => {
        const camera = new Camera3D({
            center: [0, 0, 0],
            distance: 5,
            alpha: 90,
            beta: 0
        }).setSize(200, 100)

        const left = camera.ray(0, 50)
        const right = camera.ray(200, 50)

        expect(right.direction[0] > left.direction[0]).toBe(true)
        expect(Math.abs(right.direction[0] - left.direction[0]) > 0.01).toBe(true)
    })
})
