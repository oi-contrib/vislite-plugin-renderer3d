// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import {
    addPrimitive,
    cloneSubtree,
    createDefaultScene,
    isHelperNode,
    modelForGlbExport,
    removeSubtree,
    renameNode
} from "../docs/editor/editor-scene.js"

describe("editor scene factory", () => {
    it("新场景带相机、灯光和地面，模型对象为空", () => {
        const model = createDefaultScene()
        expect(model.nodes).toHaveLength(3)
        expect(model.nodes.map((node: any) => node.editorHelper)).toEqual(["camera", "light", "ground"])
        expect(model.nodes.every(isHelperNode)).toBe(true)
        expect(model.meshes).toHaveLength(1)
        expect(model.meshes[0].id).toBe("mesh-ground")
        expect(model.materials).toHaveLength(1)
        expect(model.nodes[0].translation).toEqual([2.2, 1.8, 1.2])
    })

    it("添加四类基础图元会建立独立 mesh、材质与唯一名称", () => {
        const model = createDefaultScene()
        const cube = addPrimitive(model, "cube")
        const plane = addPrimitive(model, "plane", { position: [1.8, 0, 0] })
        const sphere = addPrimitive(model, "sphere")
        const cylinder = addPrimitive(model, "cylinder")

        expect([cube.name, plane.name, sphere.name, cylinder.name]).toEqual(["Cube", "Plane", "Sphere", "Cylinder"])
        expect(cube.translation).toEqual([0, 0.5, 0])
        expect(plane.translation).toEqual([1.8, 0, 0])
        expect(model.nodes.filter((node: any) => !isHelperNode(node))).toHaveLength(4)
        expect(model.meshes).toHaveLength(5)
        expect(model.materials).toHaveLength(5)
        expect(model.meshes[1].primitives[0].material).toBe(1)
        expect(model.materials[1].name).toBe("Cube Material")
        expect(model.meshes[1].primitives[0].mode).toBe("triangles")
    })

    it("四类基础图元的三角形绕序与顶点法线一致", () => {
        const model = createDefaultScene()
        const kinds = ["cube", "plane", "sphere", "cylinder"]
        kinds.forEach((kind) => {
            const node = addPrimitive(model, kind)
            const primitive = model.meshes[node.mesh].primitives[0]
            const positions = primitive.attributes.POSITION
            const normals = primitive.attributes.NORMAL
            const indices = primitive.indices
            let checked = 0
            let inward = 0
            for (let i = 0; i + 2 < indices.length; i += 3) {
                const a = indices[i]
                const b = indices[i + 1]
                const c = indices[i + 2]
                const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2]
                const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2]
                const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2]
                const abx = bx - ax, aby = by - ay, abz = bz - az
                const acx = cx - ax, acy = cy - ay, acz = cz - az
                const nx = aby * acz - abz * acy
                const ny = abz * acx - abx * acz
                const nz = abx * acy - aby * acx
                if (Math.hypot(nx, ny, nz) < 1e-8) continue
                const vx = (normals[a * 3] + normals[b * 3] + normals[c * 3]) / 3
                const vy = (normals[a * 3 + 1] + normals[b * 3 + 1] + normals[c * 3 + 1]) / 3
                const vz = (normals[a * 3 + 2] + normals[b * 3 + 2] + normals[c * 3 + 2]) / 3
                checked += 1
                if (nx * vx + ny * vy + nz * vz < 0) inward += 1
            }
            expect(checked, `${kind} 没有有效三角形`).toBeGreaterThan(0)
            expect(inward, `${kind} 有反向三角形`).toBe(0)
        })
    })

    it("删除关节时同步清理 skin.joints、IBM 行与指向被删节点的动画通道", () => {
        const model: any = createDefaultScene()
        model.nodes = [
            { id: "root" },
            { id: "j0", parent: "root" },
            { id: "j1", parent: "j0" },
            { id: "j2", parent: "j1" },
            { id: "mesh-node", parent: "root", mesh: 0, skin: 0 }
        ]
        model.meshes = [{
            id: "mesh",
            primitives: [{ attributes: { POSITION: new Float32Array([0, 0, 0]) }, material: 0 }]
        }]
        model.materials = [{ name: "mat" }]
        model.textures = []
        model.skins = [{
            id: "skin",
            joints: ["j0", "j1", "j2"],
            inverseBindMatrices: [
                [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
                [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1],
                [3, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3, 0, 0, 0, 0, 1]
            ],
            skeleton: "j0"
        }]
        model.animations = [{
            id: "clip",
            name: "clip",
            channels: [
                { node: "j0", path: "translation", input: [0], output: [0, 0, 0] },
                { node: "j1", path: "rotation", input: [0], output: [0, 0, 0, 1] },
                { node: "j2", path: "scale", input: [0], output: [1, 1, 1] },
                { node: "mesh-node", path: "weights", input: [0], output: [0] }
            ]
        }]

        removeSubtree(model, "j1")

        expect(model.nodes.map((node: any) => node.id)).toEqual(["root", "j0", "mesh-node"])
        expect(model.skins[0].joints).toEqual(["j0"])
        expect(model.skins[0].inverseBindMatrices).toHaveLength(1)
        expect(model.skins[0].inverseBindMatrices[0][0]).toBe(1)
        expect(model.nodes.find((node: any) => node.id === "mesh-node").skin).toBe(0)
        expect(model.animations[0].channels.map((channel: any) => channel.node)).toEqual(["j0", "mesh-node"])
    })

    it("删除最后一个关节时删除 skin 并清掉 node.skin", () => {
        const model: any = createDefaultScene()
        model.nodes = [
            { id: "root" },
            { id: "j0", parent: "root" },
            { id: "mesh-node", parent: "root", mesh: 0, skin: 0 }
        ]
        model.meshes = [{ id: "mesh", primitives: [{ attributes: { POSITION: new Float32Array([0, 0, 0]) }, material: 0 }] }]
        model.materials = [{ name: "mat" }]
        model.textures = []
        model.skins = [{ id: "skin", joints: ["j0"], inverseBindMatrices: [[1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]] }]
        model.animations = []

        removeSubtree(model, "j0")

        expect(model.skins).toEqual([])
        expect(model.nodes.find((node: any) => node.id === "mesh-node").skin).toBe(undefined)
    })

    it("复制蒙皮子树会重建 skin 并重映射关节与 IBM", () => {
        const model: any = createDefaultScene()
        model.nodes = [
            { id: "root", name: "Root" },
            { id: "j0", name: "J0", parent: "root" },
            { id: "j1", name: "J1", parent: "j0" },
            { id: "mesh-node", name: "Mesh", parent: "root", mesh: 0, skin: 0 }
        ]
        model.meshes = [{ id: "mesh", name: "Mesh", primitives: [{ attributes: { POSITION: new Float32Array([0, 0, 0]) }, material: 0 }] }]
        model.materials = [{ name: "mat" }]
        model.textures = []
        model.skins = [{
            id: "skin",
            joints: ["j0", "j1"],
            inverseBindMatrices: [
                [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
                [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1]
            ],
            skeleton: "j0"
        }]
        model.animations = []

        const result = cloneSubtree(model, "root")
        const copy = model.nodes.find((node: any) => node.id === result.ids[3])!
        const clonedSkin = model.skins[copy.skin]

        expect(model.skins).toHaveLength(2)
        expect(copy.skin).toBe(1)
        expect(clonedSkin.joints).toHaveLength(2)
        expect(clonedSkin.joints[0]).not.toBe("j0")
        expect(clonedSkin.joints[0]).toBe(result.ids[1])
        expect(clonedSkin.inverseBindMatrices).toHaveLength(2)
        expect(clonedSkin.skeleton).toBe(result.ids[1])
        expect(model.skins[0].joints).toEqual(["j0", "j1"])
    })

    it("重命名节点，空名称回退到节点 id", () => {
        const model = createDefaultScene()
        const cube = addPrimitive(model, "cube")
        expect(renameNode(model, cube.id, "主立方体")).toBe(true)
        expect(cube.name).toBe("主立方体")
        expect(renameNode(model, cube.id, "   ")).toBe(true)
        expect(cube.name).toBe(cube.id)
        expect(renameNode(model, "missing", "x")).toBe(false)
    })

    it("复制节点会生成子节点、克隆材质但共享几何 buffer", () => {
        const model = createDefaultScene()
        const cube = addPrimitive(model, "cube")
        const result = cloneSubtree(model, cube.id)
        const copy = model.nodes.find((node: any) => node.id === result.rootId)!

        expect(copy.name).toBe("Cube copy")
        expect(copy.translation).toEqual([0.5, 0.5, 0])
        expect(copy.mesh).toBe(2)
        expect(model.materials).toHaveLength(3)
        expect(model.materials[1]).not.toBe(model.materials[2])
        expect(model.meshes[2].primitives[0].attributes.POSITION).toBe(model.meshes[1].primitives[0].attributes.POSITION)
    })

    it("删除节点子树后压缩无人引用的 mesh、材质与贴图索引", () => {
        const model = createDefaultScene()
        const cube = addPrimitive(model, "cube")
        const sphere = addPrimitive(model, "sphere")
        model.materials[1].baseColorTexture = 0
        model.textures.push({ id: "local", name: "checker.png" })
        model.materials[2].baseColorTexture = 1
        model.textures.push({ id: "local-2", name: "solid.png" })

        const removed = removeSubtree(model, cube.id)
        expect(removed.removed).toEqual([cube.id])
        expect(model.nodes.map((node: any) => node.id)).toEqual(["Camera", "Light", "Ground", sphere.id])
        expect(model.meshes).toHaveLength(2)
        expect(model.materials).toHaveLength(2)
        expect(model.textures).toHaveLength(1)
        expect(model.nodes[3].mesh).toBe(1)
        expect(model.materials[1].baseColorTexture).toBe(0)
    })

    it("只有辅助对象的场景导出时没有模型节点", () => {
        const exported = modelForGlbExport(createDefaultScene())
        expect(exported.nodes).toHaveLength(0)
        expect(exported.meshes).toHaveLength(0)
        expect(exported.materials).toHaveLength(0)
    })

    it("GLB 导出被过滤的蒙皮不会留下失效 node.skin 索引", () => {
        const model = createDefaultScene()
        const cube = addPrimitive(model, "cube")
        model.skins = [
            { id: "skin-empty", joints: ["Ground"] },
            {
                id: "skin-cube",
                joints: [cube.id, "Camera"],
                inverseBindMatrices: [
                    [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
                    [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1]
                ],
                skeleton: "Camera"
            }
        ]
        cube.skin = 1
        const exported = modelForGlbExport(model)
        const exportedCube = exported.nodes.find((node: any) => node.id === cube.id)!

        expect(exported.skins).toHaveLength(1)
        expect(exported.skins[0].joints).toEqual([cube.id])
        expect(exported.skins[0].inverseBindMatrices).toHaveLength(1)
        expect(exported.skins[0].inverseBindMatrices[0][0]).toBe(1)
        expect(exported.skins[0].skeleton).toBe(undefined)
        expect(exportedCube.skin).toBe(0)
    })

    it("GLB 导出过滤辅助对象并重映射节点资源索引", () => {
        const model = createDefaultScene()
        const cube = addPrimitive(model, "cube")
        const exported = modelForGlbExport(model)

        expect(exported.nodes.map((node: any) => node.id)).toEqual([cube.id])
        expect(exported.nodes[0].mesh).toBe(0)
        expect(exported.meshes).toHaveLength(1)
        expect(exported.materials).toHaveLength(1)
        expect(exported.materials[0].name).toBe("Cube Material")
        expect(exported.nodes.every((node: any) => !isHelperNode(node))).toBe(true)
    })
})
