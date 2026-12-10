// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import Scene3D from "../src/core/scene"
import { addModelToScene } from "../src/core/model"
import { loadOBJText } from "../src/obj/index"
import { loadSTLText } from "../src/stl/index"
import { loadPLY, loadPLYText } from "../src/ply/index"

describe("OBJ / STL / PLY 适配器", () => {
    it("解析带 UV、法线和四边形的 OBJ", () => {
        const obj = [
            "o quad",
            "v 0 0 0", "v 1 0 0", "v 1 1 0", "v 0 1 0",
            "vt 0 0", "vt 1 0", "vt 1 1", "vt 0 1",
            "vn 0 0 1",
            "f 1/1/1 2/2/1 3/3/1 4/4/1"
        ].join("\n")
        const asset = loadOBJText(obj)
        const primitive = asset.meshes[0].primitives[0]
        expect(asset.metadata?.sourceFormat).toBe("obj")
        expect(Array.from(primitive.indices || [])).toEqual([0, 1, 2, 0, 2, 3])
        expect((primitive.attributes.POSITION as Float32Array).length).toBe(12)
        expect((primitive.attributes.TEXCOORD_0 as Float32Array).length).toBe(8)

        const scene = new Scene3D()
        addModelToScene(scene, asset)
        expect(scene.primitives[0].kind).toBe("mesh")
    })

    it("解析 ASCII STL 为一个三角面", () => {
        const stl = [
            "solid tri",
            "facet normal 0 0 1",
            "outer loop",
            "vertex 0 0 0", "vertex 1 0 0", "vertex 0 1 0",
            "endloop",
            "endfacet",
            "endsolid tri"
        ].join("\n")
        const asset = loadSTLText(stl)
        expect(asset.metadata?.sourceFormat).toBe("stl")
        expect((asset.meshes[0].primitives[0].attributes.POSITION as Float32Array).length).toBe(9)
        expect(asset.nodes).toHaveLength(1)
    })

    it("ASCII STL 零法线回退到面法线", () => {
        const stl = [
            "solid flat",
            "facet normal 0 0 0",
            "outer loop",
            "vertex 0 0 0", "vertex 1 0 0", "vertex 0 1 0",
            "endloop",
            "endfacet",
            "endsolid flat"
        ].join("\n")
        const asset = loadSTLText(stl)
        const normals = asset.meshes[0].primitives[0].attributes.NORMAL as Float32Array
        expect(Array.from(normals.slice(0, 3)).map((value) => Math.round(value))).toEqual([0, 0, 1])
    })

    it("OBJ 同一个 object 多材质时节点 id 不重复", () => {
        const obj = [
            "o shared",
            "v 0 0 0", "v 1 0 0", "v 0 1 0",
            "v 0 0 0", "v 1 0 0", "v 0 1 0",
            "usemtl a", "f 1 2 3",
            "usemtl b", "f 4 5 6"
        ].join("\n")
        const asset = loadOBJText(obj)
        const ids = asset.nodes.map((node: any) => node.id)
        expect(new Set(ids).size).toBe(ids.length)
        expect(ids).toHaveLength(2)
    })

    it("PLY 面索引越界时跳过该面并给出 warning", () => {
        const ply = [
            "ply", "format ascii 1.0", "element vertex 3",
            "property float x", "property float y", "property float z",
            "element face 1", "property list uchar int vertex_indices",
            "end_header",
            "0 0 0", "1 0 0", "0 1 0",
            "3 0 1 99"
        ].join("\n")
        const asset = loadPLYText(ply)
        expect(asset.metadata?.warnings?.some((warning) => warning.includes("越界"))).toBe(true)
        expect(asset.meshes[0].primitives[0].mode).toBe("points")
    })

    it("解析带顶点颜色的 ASCII PLY", () => {
        const ply = [
            "ply", "format ascii 1.0", "element vertex 4",
            "property float x", "property float y", "property float z",
            "property uchar red", "property uchar green", "property uchar blue",
            "element face 1", "property list uchar int vertex_indices",
            "end_header",
            "0 0 0 255 0 0", "1 0 0 0 255 0", "1 1 0 0 0 255", "0 1 0 255 255 255",
            "4 0 1 2 3"
        ].join("\n")
        const asset = loadPLYText(ply)
        const primitive = asset.meshes[0].primitives[0]
        expect(asset.metadata?.sourceFormat).toBe("ply")
        expect(Array.from(primitive.indices || [])).toEqual([0, 1, 2, 0, 2, 3])
        expect((primitive.attributes.COLOR_0 as Float32Array).length).toBe(16)

        const scene = new Scene3D()
        addModelToScene(scene, asset)
        const mesh = scene.primitives[0]
        expect(mesh.kind).toBe("mesh")
        if (mesh.kind === "mesh") expect(mesh.colors[1]).toBe("rgb(0,255,0)")
    })

    it("解析 binary little-endian PLY", async () => {
        const header = [
            "ply", "format binary_little_endian 1.0", "element vertex 3",
            "property float x", "property float y", "property float z",
            "element face 1", "property list uchar int vertex_indices", "end_header", ""
        ].join("\n")
        const bytes = new Uint8Array(header.length + 3 * 12 + 1 + 3 * 4)
        bytes.set(new TextEncoder().encode(header), 0)
        const view = new DataView(bytes.buffer, bytes.byteOffset + header.length)
        const positions = [0, 0, 0, 1, 0, 0, 0, 1, 0]
        positions.forEach((value, index) => view.setFloat32(index * 4, value, true))
        let offset = 36
        view.setUint8(offset, 3); offset += 1
        ;[0, 1, 2].forEach((value) => { view.setInt32(offset, value, true); offset += 4 })

        const asset = await loadPLY({ buffer: bytes })
        expect(asset.nodes).toHaveLength(1)
        expect(asset.meshes[0].primitives[0].mode).toBe("triangles")
    })
})
