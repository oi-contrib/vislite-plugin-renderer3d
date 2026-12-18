import { describe, expect, it } from "./support/unit"
import { worldBounds, worldSphere, boundsOfPoints } from "../src/core/bounds"
import { bakeInstances } from "../src/core/geometry"
import type { Scene3DPrimitiveType } from "../types/Renderer3D"
import type { GeometryDataType } from "../src/core/geometry"

describe("world bounds", function () {

    it("box 的世界包围盒会应用 transform", function () {
        const primitive = {
            kind: "box",
            x: 0, y: 0, z: 0,
            width: 2, height: 2, depth: 2,
            color: "#fff",
            transform: { position: [1, 0, 0] }
        } as Scene3DPrimitiveType

        const bounds = worldBounds(primitive)!
        expect(bounds.min).toEqual([0, 0, -1])
        expect(bounds.max).toEqual([2, 2, 1])
    })

    it("mesh 旋转后用 8 角点得到保守包围盒", function () {
        const primitive = {
            kind: "mesh",
            vertices: [[-2, -0.5, -0.5], [2, 0.5, 0.5]],
            normals: [[0, 1, 0], [0, 1, 0]],
            uvs: null,
            colors: ["#fff", "#fff"],
            transform: { rotation: [0, 90, 0] }
        } as unknown as Scene3DPrimitiveType

        const bounds = worldBounds(primitive)!
        expect(bounds.min[0]).toBeCloseTo(-0.5, 6)
        expect(bounds.max[0]).toBeCloseTo(0.5, 6)
        expect(bounds.min[2]).toBeCloseTo(-2, 6)
        expect(bounds.max[2]).toBeCloseTo(2, 6)
    })

    it("worldSphere 用包围盒中心和外接半径", function () {
        const sphere = worldSphere({
            kind: "point",
            x: 1, y: 2, z: 3,
            color: "#fff"
        } as Scene3DPrimitiveType)!

        expect(sphere.center).toEqual([1, 2, 3])
        expect(sphere.radius).toBe(0)
    })

    it("boundsOfPoints 空数组返回原点", function () {
        expect(boundsOfPoints([])).toEqual({ min: [0, 0, 0], max: [0, 0, 0] })
    })
})

describe("bakeInstances", function () {

    const source: GeometryDataType = {
        position: new Float32Array([
            0, 0, 0,
            1, 0, 0,
            0, 1, 0
        ]),
        normal: new Float32Array([
            0, 0, 1,
            0, 0, 1,
            0, 0, 1
        ]),
        uv: new Float32Array([
            0, 0,
            1, 0,
            0, 1
        ]),
        index: new Uint16Array([0, 1, 2])
    }

    it("整体 transform 会叠加到每个实例上", function () {
        const baked = bakeInstances(source, { position: [10, 0, 0] }, [
            { position: [1, 0, 0], color: "#f00" }
        ], "#fff")

        expect(baked.vertices[0]).toEqual([11, 0, 0])
        expect(baked.vertices[1]).toEqual([12, 0, 0])
        expect(baked.vertices[2]).toEqual([11, 1, 0])
    })

    it("实例顺序和 instanceRanges 一一对应", function () {
        const baked = bakeInstances(source, undefined, [
            { position: [0, 0, 0], userData: { id: "a" } },
            { position: [5, 0, 0], userData: { id: "b" } }
        ], "#fff")

        expect(baked.instanceRanges).toHaveLength(2)
        expect(baked.instanceRanges[0].start).toBe(0)
        expect(baked.instanceRanges[0].count).toBe(3)
        expect(baked.instanceRanges[1].start).toBe(3)
        expect(baked.instanceRanges[1].count).toBe(3)
        expect(baked.instanceRanges[1].userData.id).toBe("b")
    })
})