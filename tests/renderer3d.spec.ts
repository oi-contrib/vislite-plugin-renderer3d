// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import geometry from "vislite/geometry"
import Renderer3D from "../src/Renderer3D"
import { buildAxes } from "../src/core/axes"
import { worldBounds } from "../src/core/bounds"

/**
 * Renderer3D 公共模块测试
 * WebGL 部分用 mock context，不依赖真实 GPU。
 */
function createEl(width: number, height: number) {
    const el: any = {
        clientWidth: width,
        clientHeight: height,
        children: [] as any[],
        firstChild: null,
        appendChild: function (child: any) {
            try { child.parentNode = el } catch (e) { /* jsdom 节点 parentNode 只读 */ }
            el.children.push(child)
            el.firstChild = el.children[0]
            return child
        },
        insertBefore: function (child: any, reference: any) {
            child.parentNode = el
            const index = reference ? el.children.indexOf(reference) : 0
            el.children.splice(index < 0 ? 0 : index, 0, child)
            el.firstChild = el.children[0]
            return child
        },
        removeChild: function (child: any) {
            const index = el.children.indexOf(child)
            if (index >= 0) el.children.splice(index, 1)
            try { child.parentNode = null } catch (e) { /* jsdom 节点 parentNode 只读 */ }
            el.firstChild = el.children.length > 0 ? el.children[0] : null
            return child
        },
        style: {},
        setAttribute: function () { }
    }

    return el
}

function createWebGLEnv(width: number, height: number) {
    const calls = {
        clear: [] as any[],
        viewport: [] as any[],
        drawArrays: [] as any[],
        bufferData: [] as any[],
        vertexAttribPointer: [] as any[],
        enableVertexAttribArray: [] as any[],
        uniformMatrix4fv: [] as any[],
        uniform3f: [] as any[],
        uniform1f: [] as any[],
        depthMask: [] as any[],
        deleteBuffer: [] as any[],
        deleteProgram: [] as any[]
    }

    const program = { id: "program" }
    const canvas: any = {
        style: {},
        width: 0,
        height: 0,
        parentNode: null,
        setAttribute: function (name: string, value: string) {
            if (name === "width") canvas.width = Number(value)
            if (name === "height") canvas.height = Number(value)
        }
    }

    const gl: any = {
        canvas: canvas,
        DEPTH_TEST: 2929,
        BLEND: 3042,
        SRC_ALPHA: 770,
        ONE_MINUS_SRC_ALPHA: 771,
        COLOR_BUFFER_BIT: 16384,
        DEPTH_BUFFER_BIT: 256,
        TRIANGLES: 4,
        LINES: 1,
        POINTS: 0,
        ARRAY_BUFFER: 34962,
        DYNAMIC_DRAW: 35048,
        FLOAT: 5126,
        LEQUAL: 515,
        VERTEX_SHADER: 35633,
        FRAGMENT_SHADER: 35632,
        COMPILE_STATUS: 35713,
        LINK_STATUS: 35714,
        createShader: function (type: number) {
            return { id: "shader-" + type }
        },
        shaderSource: function () { },
        compileShader: function () { },
        getShaderParameter: function () { return true },
        getShaderInfoLog: function () { return "" },
        // VISLite 2.1.0 起 link 成功后会立即释放两个 shader 对象，mock 必须提供这两个方法
        deleteShader: function () { },
        detachShader: function () { },
        createProgram: function () { return program },
        attachShader: function () { },
        linkProgram: function () { },
        getProgramParameter: function () { return true },
        getProgramInfoLog: function () { return "" },
        useProgram: function () { },
        createBuffer: function () { return { id: "buffer" } },
        bindBuffer: function () { },
        bufferData: function (target: number, data: any, usage: number) {
            calls.bufferData.push([target, data, usage])
        },
        vertexAttribPointer: function (location: number, size: number, type: number, normalized: boolean, stride: number, offset: number) {
            calls.vertexAttribPointer.push([location, size, type, normalized, stride, offset])
        },
        enableVertexAttribArray: function (location: number) {
            calls.enableVertexAttribArray.push(location)
        },
        getAttribLocation: function (programObject: any, name: string) {
            if (name === "aPosition") return 0
            if (name === "aNormal") return 1
            if (name === "aColor") return 2
            if (name === "aSize") return 3
            return -1
        },
        getUniformLocation: function (programObject: any, name: string) {
            return { name: name }
        },
        uniformMatrix4fv: function (location: any, transpose: boolean, value: any) {
            calls.uniformMatrix4fv.push([location, transpose, value])
        },
        uniform3f: function (location: any, x: number, y: number, z: number) {
            calls.uniform3f.push([location, x, y, z])
        },
        uniform1f: function (location: any, value: number) {
            calls.uniform1f.push([location, value])
        },
        uniform1i: function () { },
        drawArrays: function (mode: number, first: number, count: number) {
            calls.drawArrays.push([mode, first, count])
        },
        clear: function (mask: number) {
            calls.clear.push(mask)
        },
        // 0.2.0 的渲染顺序会先画不透明、再关掉深度写入画半透明
        depthMask: function (flag: boolean) {
            calls.depthMask.push(flag)
        },
        enable: function () { },
        disable: function () { },
        blendFunc: function () { },
        clearColor: function () { },
        depthFunc: function () { },
        viewport: function (x: number, y: number, w: number, h: number) {
            calls.viewport.push([x, y, w, h])
        },
        deleteBuffer: function (buffer: any) {
            calls.deleteBuffer.push(buffer)
        },
        deleteProgram: function (programObject: any) {
            calls.deleteProgram.push(programObject)
        },
        getExtension: function () { return null }
    }

    canvas.getContext = function (type: string) {
        if (type === "webgl" || type === "experimental-webgl" || type === "webkit-3d" || type === "moz-webgl") return gl
        return null
    }

    const el = createEl(width, height)

    return { el: el, canvas: canvas, gl: gl, calls: calls, program: program }
}

function withFakeCanvas<T>(canvas: any, run: () => T): T {
    const original = document.createElement

    ;(document as any).createElement = function (tagName: string) {
        if (tagName === "canvas") return canvas
        return original.call(document, tagName)
    }

    try {
        return run()
    } finally {
        ;(document as any).createElement = original
    }
}

describe("Renderer3D WebGL", function () {

    it("初始化画布、视口和着色器", function () {
        const env = createWebGLEnv(120, 60)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, {
                width: 120,
                height: 60,
                dpr: 2
            })

            expect(renderer.canvas).toBe(env.canvas)
            expect(env.canvas.style.position).toBe("absolute")
            expect(env.canvas.style.width).toBe("120px")
            expect(env.canvas.style.height).toBe("60px")
            expect(env.canvas.width).toBe(240)
            expect(env.canvas.height).toBe(120)
            expect(env.calls.viewport[env.calls.viewport.length - 1]).toEqual([0, 0, 240, 120])
            expect(renderer.camera.width).toBe(120)
            expect(renderer.camera.height).toBe(60)
        })
    })

    it("setLight 合并更新方向与颜色，零向量不会覆盖旧方向", function () {
        const env = createWebGLEnv(120, 60)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 120, height: 60 })

            renderer.setLight({ direction: [0, 2, 0], color: [1, 0.5, 0.2] })
            expect((renderer as any).light.direction).toEqual([0, 2, 0])
            expect((renderer as any).light.color).toEqual([1, 0.5, 0.2])

            renderer.setLight({ direction: [0, 0, 0], ambient: 0 })
            expect((renderer as any).light.direction).toEqual([0, 2, 0])
            expect((renderer as any).light.ambient).toBe(0)
        })
    })

    it("盒子和散点按三角形、散点分段绘制，顶点跨度为 11", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, color: "#ff0000", seriesIndex: 1, dataIndex: 2 })
                .addPoint({ x: 2, y: 0, z: 0, color: "#ffffff", size: 8 })
                .render()

            expect(env.calls.drawArrays).toEqual([
                [env.gl.TRIANGLES, 0, 30],
                [env.gl.POINTS, 30, 1]
            ])
            expect(env.calls.vertexAttribPointer).toEqual([
                [0, 3, env.gl.FLOAT, false, 44, 0],
                [1, 3, env.gl.FLOAT, false, 44, 12],
                [2, 4, env.gl.FLOAT, false, 44, 24],
                [3, 1, env.gl.FLOAT, false, 44, 40]
            ])
            expect(env.calls.bufferData.length).toBe(1)
            expect(env.calls.bufferData[0][1].length).toBe(31 * 11)
            // 0.2.0 起三角形 / 线 / 点各有一份程序，uniform 按程序分别上传
            expect(env.calls.uniformMatrix4fv.length).toBe(3)
            expect(env.calls.uniform3f.length).toBe(3)
            expect(env.calls.uniform1f.length).toBe(6)
        })
    })

    it("alpha 与 opacity 会写入顶点颜色", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addBox({
                    x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1,
                    color: "rgba(255, 0, 0, 0.5)",
                    opacity: 0.5
                })
                .render()

            const data = env.calls.bufferData[0][1]
            expect(data[6]).toBeCloseTo(1, 6)
            expect(data[7]).toBeCloseTo(0, 6)
            expect(data[8]).toBeCloseTo(0, 6)
            expect(data[9]).toBeCloseTo(128 / 255 * 0.5, 6)
        })
    })

    it("折线只写入 LINES 段", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addLine({
                    points: [[-1, 0, 0], [1, 0, 0]],
                    colors: ["#ff0000", "#00ff00"]
                })
                .render()

            expect(env.calls.drawArrays).toEqual([[env.gl.LINES, 0, 2]])
            expect(env.calls.bufferData[0][1].length).toBe(2 * 11)
            expect(env.calls.bufferData[0][1][0]).toBe(-1)
            expect(env.calls.bufferData[0][1][11]).toBe(1)
        })
    })

    it("网格与线框同时绘制三角形和边线", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addMesh({
                    vertices: [[-1, 0, 0], [1, 0, 0], [0, 1, 0]],
                    wireframe: true
                })
                .render()

            expect(env.calls.drawArrays).toEqual([
                [env.gl.TRIANGLES, 0, 3],
                [env.gl.LINES, 3, 6]
            ])
            expect(env.calls.bufferData[0][1].length).toBe(9 * 11)
        })
    })

    it("曲面生成三角形并按逐顶点颜色绘制", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addSurface({
                    x: [-1, 1],
                    z: [-1, 1],
                    values: [[0, 1], [1, 2]],
                    color: function (x: number, y: number, z: number) {
                        return y > 1 ? "#ff0000" : "#00ff00"
                    }
                })
                .render()

            expect(env.calls.drawArrays).toEqual([[env.gl.TRIANGLES, 0, 6]])
            expect(env.calls.bufferData[0][1].length).toBe(6 * 11)
        })
    })

    it("只有散点时仍写入缓冲区并绘制 GL_POINTS", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addPoint({ x: 0, y: 0, z: 0, color: "#00ff00", size: 12 })
                .render()

            expect(env.calls.drawArrays).toEqual([[env.gl.POINTS, 0, 1]])
            expect(env.calls.bufferData[0][1].length).toBe(11)
            expect(env.calls.bufferData[0][1][10]).toBe(12)
        })
    })

    it("交替添加柱体和散点时，缓冲仍按三角形、散点分段排列", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addBox({ x: -1, y: 0, z: 0, width: 1, height: 1, depth: 1 })
                .addPoint({ x: 5, y: 0, z: 0, size: 8 })
                .addBox({ x: 1, y: 0, z: 0, width: 1, height: 1, depth: 1 })
                .addPoint({ x: 6, y: 0, z: 0, size: 9 })
                .render()

            expect(env.calls.drawArrays).toEqual([
                [env.gl.TRIANGLES, 0, 60],
                [env.gl.POINTS, 60, 2]
            ])
            expect(env.calls.bufferData[0][1].length).toBe(62 * 11)
            expect(env.calls.bufferData[0][1][60 * 11]).toBe(5)
            expect(env.calls.bufferData[0][1][60 * 11 + 10]).toBe(8)
            expect(env.calls.bufferData[0][1][61 * 11]).toBe(6)
            expect(env.calls.bufferData[0][1][61 * 11 + 10]).toBe(9)
        })
    })

    it("高度不大于 0 的柱体不绘制、不参与拾取", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addBox({ x: 0, y: 0, z: 0, width: 1, height: 0, depth: 1 })
                .addBox({ x: 1, y: 0, z: 0, width: 1, height: -1, depth: 1 })
                .render()

            expect(env.calls.drawArrays).toEqual([])
            expect(env.calls.bufferData.length).toBe(0)
            expect((renderer as any).__projected.length).toBe(0)
            expect(renderer.hitTest(100, 50)).toBeNull()
        })
    })

    it("投影与拾取返回盒子的索引信息", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, seriesIndex: 3, dataIndex: 4 })
                .render()

            const point = renderer.project(0, 0.5, 0)
            const hit = renderer.hitTest(point[0], point[1])!

            expect(hit).not.toBeNull()
            expect(hit.seriesIndex).toBe(3)
            expect(hit.dataIndex).toBe(4)
            expect(hit.seriesType).toBe("bar3D")
            expect(hit.kind).toBe("box")
        })
    })

    it("盒子拾取使用投影凸包，不会命中包围盒空白区域", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 })
                .render()

            const projected = (renderer as any).__projected[0]
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity

            for (let i = 0; i < projected.points.length; i++) {
                minX = Math.min(minX, projected.points[i][0])
                maxX = Math.max(maxX, projected.points[i][0])
                minY = Math.min(minY, projected.points[i][1])
                maxY = Math.max(maxY, projected.points[i][1])
            }

            // 包围盒左上角通常落在六边形凸包之外
            expect(renderer.hitTest(minX + (maxX - minX) * 0.02, minY + (maxY - minY) * 0.02)).toBeNull()
            expect(renderer.hitTest((minX + maxX) / 2, (minY + maxY) / 2)).not.toBeNull()
        })
    })

    it("可以拾取 mesh 包围盒", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addMesh({
                    vertices: [
                        [-0.5, 0, -0.5],
                        [0.5, 0, -0.5],
                        [0, 1, -0.5]
                    ],
                    seriesIndex: 9,
                    dataIndex: 10
                })
                .render()

            const point = renderer.project(0, 0.5, -0.5)
            const hit = renderer.hitTest(point[0], point[1])!

            expect(hit).not.toBeNull()
            expect(hit.kind).toBe("mesh")
            expect(hit.seriesType).toBe("mesh3D")
            expect(hit.seriesIndex).toBe(9)
            expect(hit.dataIndex).toBe(10)
            expect(renderer.hitTest(point[0] + 120, point[1])).toBeNull()
        })
    })

    it("拾取 mesh 时按三角形判断，不会穿透凸包空隙选中错误节点", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, {
                width: 200,
                height: 100,
                camera: { center: [0, 0, 0], distance: 5, alpha: 0, beta: 0 }
            })

            renderer.begin()
                .addMesh({
                    vertices: [
                        [-1, -1, 0], [-0.5, -1, 0], [-0.5, 1, 0],
                        [-1, -1, 0], [-0.5, 1, 0], [-1, 1, 0],
                        [0.5, -1, 0], [1, -1, 0], [1, 1, 0],
                        [0.5, -1, 0], [1, 1, 0], [0.5, 1, 0]
                    ],
                    userData: { nodeId: "front" }
                })
                .addMesh({
                    vertices: [
                        [-2, -2, -1], [2, -2, -1], [2, 2, -1],
                        [-2, -2, -1], [2, 2, -1], [-2, 2, -1]
                    ],
                    userData: { nodeId: "back" }
                })
                .render()

            // 点击前层凸包中间的空洞，应穿过空洞选中后方平面。
            const hole = renderer.project(0, 0, -1)
            const through = renderer.hitTest(hole[0], hole[1])!
            expect(through.userData.nodeId).toBe("back")

            // 点击前层实体区域仍然选中前层。
            const solid = renderer.project(-0.75, 0, 0)
            const front = renderer.hitTest(solid[0], solid[1])!
            expect(front.userData.nodeId).toBe("front")
        })
    })

    it("拾取柱体时返回命中面的世界坐标", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, {
                width: 200,
                height: 100,
                camera: { center: [0, 0.5, 0], distance: 4, alpha: 0, beta: 0 }
            })

            renderer.begin()
                .addBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 })
                .render()

            const point = renderer.project(0, 1, 0.5)
            const hit = renderer.hitTest(point[0], point[1])!

            expect(hit.point![0]).toBeCloseTo(0, 5)
            expect(hit.point![1]).toBeCloseTo(1, 5)
            expect(hit.point![2]).toBeCloseTo(0.5, 5)
        })
    })

    it("折线按屏幕距离拾取并返回插值坐标", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, {
                width: 200,
                height: 100,
                camera: { center: [0, 0, 0], distance: 4, alpha: 0, beta: 0 }
            })

            renderer.begin()
                .addLine({
                    points: [[-1, 0, 0], [1, 0, 0]],
                    seriesIndex: 4,
                    dataIndex: 5
                })
                .render()

            const point = renderer.project(0, 0, 0)
            const hit = renderer.hitTest(point[0], point[1])!

            expect(hit).not.toBeNull()
            expect(hit.kind).toBe("line")
            expect(hit.seriesType).toBe("line3D")
            expect(hit.seriesIndex).toBe(4)
            expect(hit.dataIndex).toBe(5)
            expect(hit.segmentIndex).toBe(0)
            expect(hit.point![0]).toBeCloseTo(0, 5)
            expect(hit.point![1]).toBeCloseTo(0, 5)
            expect(hit.point![2]).toBeCloseTo(0, 5)
            expect(renderer.hitTest(point[0], point[1] + 30)).toBeNull()
        })
    })

    it("可以拾取散点", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addPoint({ x: 0, y: 0, z: 0, size: 10, seriesIndex: 7, dataIndex: 8 })
                .render()

            const point = renderer.project(0, 0, 0)
            const hit = renderer.hitTest(point[0], point[1])!

            expect(hit.kind).toBe("point")
            expect(hit.seriesType).toBe("scatter3D")
            expect(hit.seriesIndex).toBe(7)
            expect(hit.dataIndex).toBe(8)
            expect(renderer.hitTest(point[0] + 20, point[1])).toBeNull()
        })
    })

    it("正交相机可以直接投影", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, {
                width: 200,
                height: 100,
                camera: {
                    projection: "orthographic",
                    orthoSize: 2,
                    alpha: 0,
                    beta: 0
                }
            })

            renderer.begin()
                .addPoint({ x: 4, y: 0, z: 0, size: 10 })
                .render()

            expect(renderer.camera.projection).toBe("orthographic")
            expect(env.calls.drawArrays).toEqual([[env.gl.POINTS, 0, 1]])
            expect(renderer.project(4, 0, 0)[0]).toBeCloseTo(200, 6)
        })
    })

    it("resize 后清空旧投影，避免尺寸变化后误拾取", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })

            renderer.begin()
                .addBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 })
                .render()

            expect(renderer.hitTest(100, 50)).not.toBeNull()

            renderer.resize(300, 150)
            expect(renderer.hitTest(100, 50)).toBeNull()
        })
    })

    it("未渲染时拾取为空", function () {
        const env = createWebGLEnv(200, 100)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 200, height: 100 })
            expect(renderer.hitTest(100, 50)).toBeNull()
        })
    })

    it("resize 同步相机、画布和视口", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, {
                width: 100,
                height: 50,
                dpr: 2
            })

            renderer.resize(200, 80)

            expect(renderer.width).toBe(200)
            expect(renderer.height).toBe(80)
            expect(renderer.camera.width).toBe(200)
            expect(renderer.camera.height).toBe(80)
            expect(env.canvas.width).toBe(400)
            expect(env.canvas.height).toBe(160)
            expect(env.calls.viewport[env.calls.viewport.length - 1]).toEqual([0, 0, 400, 160])
        })
    })

    it("buildAxes 默认让三条主轴在 (0,0,0) 相交，并只保留一个 0 标签", function () {
        const axes = buildAxes({
            x: { min: -1, max: 1, ticks: 3, label: "X" },
            y: { min: -1, max: 1, ticks: 3, label: "Y" },
            z: { min: -1, max: 1, ticks: 3, label: "Z" }
        })
        const hasLine = function (from: number[], to: number[]) {
            const key = JSON.stringify([from, to])
            return axes.lines.some(function (item) { return JSON.stringify(item.points) === key })
        }

        expect(hasLine([-1, 0, 0], [1, 0, 0])).toBe(true)
        expect(hasLine([0, -1, 0], [0, 1, 0])).toBe(true)
        expect(hasLine([0, 0, -1], [0, 0, 1])).toBe(true)
        expect(axes.labels.filter(function (item) { return item.text === "0" }).length).toBe(1)
        expect(axes.labels.filter(function (item) { return item.origin === true }).length).toBe(1)

        const legacy = buildAxes({
            origin: "min",
            x: { min: -1, max: 1, ticks: 3 },
            y: { min: -1, max: 1, ticks: 3 },
            z: { min: -1, max: 1, ticks: 3 }
        })
        expect(legacy.lines.some(function (item) {
            return JSON.stringify(item.points) === JSON.stringify([[-1, -1, -1], [1, -1, -1]])
        })).toBe(true)
        expect(legacy.labels.filter(function (item) { return item.text === "0" }).length).toBe(3)
        expect(legacy.labels.some(function (item) { return item.origin === true })).toBe(false)
    })

    it("addAxes 生成坐标轴折线，并在 render 后创建标签", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 100, height: 50 })

            renderer.begin().addAxes({
                x: { min: -1, max: 1, ticks: 3, label: "X" },
                y: { min: -1, max: 1, ticks: 3, label: "Y" },
                z: { min: -1, max: 1, ticks: 3, label: "Z" }
            }).render()

            expect(env.calls.drawArrays.filter(function (call) {
                return call[0] === 1
            }).length).toBe(1)
            expect((renderer as any).__axes.overlay.children.length).toBe(10)
        })
    })

    it("给没有 uv 的 mesh 换贴图会拒绝且不改动原图元", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 100, height: 50 })

            renderer.begin().addMesh({
                vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
                color: "#ffffff"
            })
            const mesh = renderer.lastPrimitive
            if (!mesh || mesh.kind !== "mesh") throw new Error("mesh missing")

            expect(function () {
                renderer.update(mesh, { texture: {} as any })
            }).toThrow("uvs")
            expect(mesh.texture).toBeUndefined()

            renderer.update(mesh, {
                uvs: [[0, 0], [1, 0], [0, 1]],
                texture: {} as any
            })
            expect(function () {
                renderer.update(mesh, { uvs: undefined })
            }).toThrow("uvs")
        })
    })

    it("lastPrimitive / update / remove 支持原地编辑已有图元", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 100, height: 50 })

            renderer.begin().addBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1 })
            const box = renderer.lastPrimitive
            expect(box && box.kind).toBe("box")
            if (!box || box.kind !== "box") throw new Error("box missing")

            renderer.update(box, { height: 2, color: "#ff8800", opacity: 1.4 })
            expect(box.height).toBe(2)
            expect(box.color).toBe("#ff8800")
            expect(box.opacity).toBe(1)
            expect(renderer.getPrimitive(0)).toBe(box)

            renderer.remove(box)
            expect(renderer.scene.primitives.length).toBe(0)
            expect(renderer.lastPrimitive).toBeNull()
        })
    })

    it("update 改 color 会同步 mesh / line 的逐顶点颜色", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 100, height: 50 })

            renderer.begin().addMesh({
                vertices: [[0, 0, 0], [1, 0, 0], [0, 1, 0]],
                color: "#111111"
            })
            const mesh = renderer.lastPrimitive
            if (!mesh || mesh.kind !== "mesh") throw new Error("mesh missing")

            renderer.update(mesh, { color: "#ff0000" })
            expect(mesh.colors.length).toBe(mesh.vertices.length)
            expect(mesh.colors.every(function (color) { return color === "#ff0000" })).toBe(true)

            renderer.addLine({ points: [[0, 0, 0], [1, 0, 0]], color: "#111111" })
            const line = renderer.lastPrimitive
            if (!line || line.kind !== "line") throw new Error("line missing")

            renderer.update(line, { color: "#00ff00" })
            expect(line.colors.length).toBe(line.points.length)
            expect(line.colors.every(function (color) { return color === "#00ff00" })).toBe(true)
        })
    })

    it("addGroup 以 position 为枢轴，支持嵌套、几何与实例", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 100, height: 50 })

            const group = renderer.addGroup({ position: [0, 2, 0], rotation: [0, 0, 90] })
            const box = group.addBox({ x: 1, y: 0, z: 0, width: 0.2, height: 1, depth: 0.2 })
            expect(box.kind).toBe("box")
            expect(box.x).toBe(0)
            expect(box.transform!.position![0]).toBeCloseTo(0, 6)
            expect(box.transform!.position![1]).toBeCloseTo(3, 6)

            group.setRotation([0, 0, 0])
            expect(box.transform!.position![0]).toBeCloseTo(1, 6)
            expect(box.transform!.position![1]).toBeCloseTo(2, 6)

            const mesh = group.addGeometry(geometry.box(1, 1, 1), { position: [1, 0, 0] })
            expect(mesh.kind).toBe("mesh")
            // 几何的本地 position 已烘焙进顶点，图元 transform 只承担 group 的枢轴平移。
            expect(mesh.transform!.position![0]).toBeCloseTo(0, 6)
            expect(mesh.transform!.position![1]).toBeCloseTo(2, 6)
            expect(mesh.vertices[0][0]).toBeGreaterThan(0.4)

            const arm = group.addGroup({ position: [0, 1, 0] })
            const tip = arm.addBox({ x: 1, y: 0, z: 0, width: 0.1, height: 0.1, depth: 0.1 })
            expect(tip.transform!.position![0]).toBeCloseTo(1, 6)
            expect(tip.transform!.position![1]).toBeCloseTo(3, 6)

            group.setRotation([0, 0, 90])
            expect(tip.transform!.position![0]).toBeCloseTo(-1, 6)
            expect(tip.transform!.position![1]).toBeCloseTo(3, 6)

            const instanced = group.addInstances(geometry.box(1, 1, 1), [{ position: [0, 0, 0] }])
            group.setPosition([2, 0, 0])
            expect(instanced.transform!.position![0]).toBeCloseTo(2, 6)

            // 父级非等比缩放 + 子级旋转会产生剪切，group 内部走矩阵，不能退化成 TRS。
            const skewRoot = renderer.addGroup({ scale: [2, 1, 1] })
            const skewChild = skewRoot.addGroup({ rotation: [0, 0, 45] })
            const skewPoint = skewChild.addPoint({ x: 1, y: 0, z: 0 })
            const skewBounds = worldBounds(skewPoint)!
            expect((skewBounds.min[0] + skewBounds.max[0]) / 2).toBeCloseTo(Math.SQRT2, 5)
            expect((skewBounds.min[1] + skewBounds.max[1]) / 2).toBeCloseTo(Math.SQRT2 / 2, 5)

            skewRoot.clear()
            group.clear()
            expect(renderer.scene.primitives.length).toBe(0)
            expect(group.children.length).toBe(0)
            expect(arm.children.length).toBe(0)
        })
    })

    it("dispose 释放 GL 资源并清理画布缓存", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 100, height: 50 })

            renderer.dispose()

            expect(env.el.children.length).toBe(0)
            expect(env.el.firstChild).toBeNull()
            expect(env.el._vislite_webgl_canvas_).toBeUndefined()
            expect(env.calls.deleteProgram.length).toBe(1)
            expect(env.calls.deleteBuffer.length).toBe(1)
            expect(renderer.canvas).toBeNull()
            expect(renderer.gl).toBeNull()
        })
    })

    it("高亮配置可以原样读回", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 100, height: 50 })

            renderer.setHighlight({
                hover: { amount: 0.4 },
                select: { color: "#ffd166", grow: 0.02 },
                redraw: false
            })

            const options = renderer.getHighlight()
            expect(options.redraw).toBe(false)
            expect(options.hover && options.hover.amount).toBe(0.4)
            expect(options.hover && options.hover.toward).toBe("light")
            expect(options.select && options.select.color).toBe("#ffd166")
            expect(options.select && options.select.grow).toBe(0.02)
        })
    })

    it("hover / select 传 false 或空对象即关闭", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 100, height: 50 })

            renderer.setHighlight({ hover: { amount: 0.4 }, select: { amount: 0.4 }, redraw: false })
            renderer.setHighlight({ hover: false, select: {}, redraw: false })

            const options = renderer.getHighlight()
            expect(options.hover).toBe(false)
            expect(options.select).toBe(false)
        })
    })

    it("begin() 重建后清空悬停与选中状态", function () {
        const env = createWebGLEnv(100, 50)

        withFakeCanvas(env.canvas, function () {
            const renderer = new Renderer3D(env.el, { width: 100, height: 50 })

            renderer.setHighlight({ hover: { amount: 0.4 }, redraw: false })
            expect(renderer.getHover()).toBeNull()
            expect(renderer.getSelect()).toBeNull()

            renderer.begin()
            expect(renderer.getHover()).toBeNull()
            expect(renderer.getSelect()).toBeNull()
        })
    })
})

describe("Renderer3D WebGL 不可用", function () {

    it("清理残留画布并抛出明确错误", function () {
        const env = createWebGLEnv(100, 50)

        env.canvas.getContext = function () { return null }

        withFakeCanvas(env.canvas, function () {
            expect(function () {
                new Renderer3D(env.el, { width: 100, height: 50 })
            }).toThrow(/WebGL is not available/)

            expect(env.el.children.length).toBe(0)
            expect(env.el._vislite_webgl_canvas_).toBeUndefined()
        })
    })
})
