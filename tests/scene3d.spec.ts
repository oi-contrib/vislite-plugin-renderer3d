// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import Scene3D from "../src/core/scene"
import parseColor from "../src/core/color"

describe("Scene3D", () => {

    it("addBox 使用默认值并保留 userData", () => {
        const scene = new Scene3D()
        const data = { id: "a" }

        scene.addBox({ color: "#ff0000", userData: data })

        const primitive = scene.primitives[0]

        expect(primitive.kind).toBe("box")
        expect(primitive.x).toBe(0)
        expect(primitive.y).toBe(0)
        expect(primitive.z).toBe(0)
        expect(primitive.width).toBe(1)
        expect(primitive.height).toBe(1)
        expect(primitive.depth).toBe(1)
        expect(primitive.color).toBe("#ff0000")
        expect(primitive.opacity).toBe(1)
        expect(primitive.userData).toBe(data)
    })

    it("addBox 支持纹理，默认颜色改为白色避免染色", () => {
        const scene = new Scene3D()
        const image = {} as TexImageSource

        scene.addBox({ texture: image })

        const primitive = scene.primitives[0]
        expect(primitive.kind).toBe("box")
        if (primitive.kind === "box") {
            expect(primitive.texture).toBe(image)
            expect(primitive.color).toBe("#ffffff")
        }
    })

    it("addMesh 要求纹理与 UV 一一对应", () => {
        const scene = new Scene3D()
        const image = {} as TexImageSource
        const vertices = [[0, 0, 0], [1, 0, 0], [0, 1, 0]]
        const uvs = [[0, 0], [1, 0], [0, 1]]

        scene.addMesh({ vertices: vertices, uvs: uvs, texture: image })

        const primitive = scene.primitives[0]
        expect(primitive.kind).toBe("mesh")
        if (primitive.kind === "mesh") {
            expect(primitive.texture).toBe(image)
            expect(primitive.uvs).toEqual(uvs)
        }

        expect(() => scene.addMesh({ vertices: vertices, texture: image })).toThrow(/uvs must match/)
    })

    it("addPoint 默认尺寸为 10", () => {
        const scene = new Scene3D()

        scene.addPoint({ x: 1, y: 2, z: 3, color: "#ffffff" })

        const primitive = scene.primitives[0]

        expect(primitive.kind).toBe("point")
        expect(primitive.x).toBe(1)
        expect(primitive.y).toBe(2)
        expect(primitive.z).toBe(3)
        expect(primitive.size).toBe(10)
    })

    it("addLine 支持数组点和逐顶点颜色", () => {
        const scene = new Scene3D()

        scene.addLine({
            points: [[0, 0, 0], { x: 1, y: 2, z: 3 }],
            colors: ["#ff0000", "#00ff00"],
            opacity: 0.4
        })

        const primitive: any = scene.primitives[0]

        expect(primitive.kind).toBe("line")
        expect(primitive.points).toEqual([[0, 0, 0], [1, 2, 3]])
        expect(primitive.colors).toEqual(["#ff0000", "#00ff00"])
        expect(primitive.opacity).toBe(0.4)
    })

    it("addLine 少于两个点时报错", () => {
        const scene = new Scene3D()

        expect(function () {
            scene.addLine({ points: [[0, 0, 0]] })
        }).toThrow()
    })

    it("addMesh 补齐默认颜色并保留线框", () => {
        const scene = new Scene3D()

        scene.addMesh({
            vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
            color: "#ff0000",
            wireframe: true
        })

        const primitive: any = scene.primitives[0]

        expect(primitive.kind).toBe("mesh")
        expect(primitive.vertices.length).toBe(3)
        expect(primitive.colors).toEqual(["#ff0000", "#ff0000", "#ff0000"])
        expect(primitive.normals).toBeNull()
        expect(primitive.wireframe).toBe(true)
    })

    it("addSurface 把 values 映射为 y 高度并生成两个三角形", () => {
        const scene = new Scene3D()

        scene.addSurface({
            x: [-1, 1],
            z: [-1, 1],
            values: [[0, 0], [0, 0]],
            color: function () { return "#3366ff" },
            opacity: 0.5
        })

        const primitive: any = scene.primitives[0]

        expect(primitive.kind).toBe("mesh")
        expect(primitive.vertices.length).toBe(6)
        expect(primitive.vertices[0]).toEqual([-1, 0, -1])
        expect(primitive.colors).toEqual(["#3366ff", "#3366ff", "#3366ff", "#3366ff", "#3366ff", "#3366ff"])
        expect(primitive.normals[0]).toEqual([0, 1, 0])
        expect(primitive.normals[1]).toEqual([0, 1, 0])
        expect(primitive.opacity).toBe(0.5)
    })

    it("addSurface 校验网格维度", () => {
        const scene = new Scene3D()

        expect(function () {
            scene.addSurface({ x: [0, 1], z: [0, 1], values: [[0, 0]] })
        }).toThrow()

        expect(function () {
            scene.addSurface({ x: [0, 1], z: [0, 1], values: [[0], [0]] })
        }).toThrow()
    })

    it("盒子的 5 个面位置与光照系数正确", () => {
        const scene = new Scene3D()

        scene.addBox({ x: 1, y: 2, z: 3, width: 2, height: 4, depth: 2 })

        const primitive = scene.primitives[0]
        const faces = scene.getBoxFaces(primitive as any)

        expect(faces.length).toBe(5)
        expect(faces[0].normal).toEqual([0, 1, 0])
        expect(faces[0].shade).toBe(1)
        expect(faces[0].points[0]).toEqual([0, 6, 2])
        expect(faces[1].normal).toEqual([0, 0, 1])
        expect(faces[1].shade).toBe(0.9)
        expect(faces[2].normal).toEqual([1, 0, 0])
        expect(faces[2].shade).toBe(0.78)
        expect(faces[3].normal).toEqual([-1, 0, 0])
        expect(faces[3].shade).toBe(0.78)
        expect(faces[4].normal).toEqual([0, 0, -1])
        expect(faces[4].shade).toBe(0.9)
    })

    it("clear 清空图元", () => {
        const scene = new Scene3D()

        scene.addBox({})
        scene.addPoint({})

        expect(scene.primitives.length).toBe(2)

        scene.clear()

        expect(scene.primitives.length).toBe(0)
    })
})

describe("parseColor", () => {

    it("解析三位和六位十六进制", () => {
        expect(parseColor("#fff")).toEqual([255, 255, 255, 255])
        expect(parseColor("#ff0000")).toEqual([255, 0, 0, 255])
    })

    it("解析八位十六进制透明度", () => {
        expect(parseColor("#ff000080")).toEqual([255, 0, 0, 128])
        expect(parseColor("#f008")).toEqual([255, 0, 0, 136])
    })

    it("解析 rgb 与 rgba", () => {
        expect(parseColor("rgb(0, 128, 255)")).toEqual([0, 128, 255, 255])
        expect(parseColor("rgba(255, 0, 0, 0.5)")).toEqual([255, 0, 0, 128])
    })

    it("支持少量常用关键字", () => {
        expect(parseColor("black")).toEqual([0, 0, 0, 255])
        expect(parseColor("white")).toEqual([255, 255, 255, 255])
    })

    it("非法颜色回退黑色", () => {
        expect(parseColor("")).toEqual([0, 0, 0, 255])
        expect(parseColor("not-a-color")).toEqual([0, 0, 0, 255])
        expect(parseColor("#12")).toEqual([0, 0, 0, 255])
    })

    it("数值越界会被钳制", () => {
        expect(parseColor("rgb(300, -10, 128)")).toEqual([255, 0, 128, 255])
        expect(parseColor("rgba(300, -10, 128, 2)")).toEqual([255, 0, 128, 255])
    })
})
