import OrbitCamera from "vislite/camera"

import type { Renderer3DProjectionType } from "../../types/Renderer3D"

const DEG = Math.PI / 180

export interface Camera3DConfig {
    fov?: number
    near?: number
    far?: number
    projection?: Renderer3DProjectionType
    orthoSize?: number
    center?: number[]
    distance?: number
    alpha?: number
    beta?: number
}

/**
 * 3D 相机
 *
 * 视口、投影、视图矩阵这些「所有 3D 场景都要算一遍」的东西已经下沉到 vislite/camera，
 * 这里只做两件事：
 *   1) 保留 renderer3d 一直对外暴露的角度语义（alpha 仰角 / beta 方位角，单位度），
 *   2) 把 vislite 的 OrbitCamera 包成可在鼠标交互里直接用的对象（distance / rotate / zoom / pan）。
 *
 * 为什么不直接继承 OrbitCamera：两边的 `projection`（renderer3d 是字符串、vislite 是方法）、
 * `fov`（度 vs 弧度）语义冲突，继承会把旧 API 的字段覆盖掉，破坏向下兼容。
 */
export default class Camera3D {

    width: number = 1
    height: number = 1

    fov: number = 50
    near: number = 0.1
    far: number = 100

    projection: Renderer3DProjectionType = "perspective"
    orthoSize: number = 2.5

    /**
     * vislite/orbit 读写的字段名。
     * renderer3d 对外的历史字段是 projection，这里做一层别名，避免 attachControls
     * 再靠 as any 绕过类型检查。
     */
    get projectionType(): Renderer3DProjectionType {
        return this.projection
    }

    set projectionType(value: Renderer3DProjectionType) {
        this.projection = value === "orthographic" ? "orthographic" : "perspective"
        this.__mvp = null
    }

    center: number[] = [0, 0, 0]
    distance: number = 4.2
    alpha: number = 30
    beta: number = 45

    /** 内部的 vislite 轨道相机；鼠标交互、参数矩阵都交给它 */
    orbit: OrbitCamera

    private __mvp: number[] | null = null

    /**
     * theta / phi 直接代理到内部的 vislite 相机。
     *
     * vislite/orbit 的 orbitControl 是直接读写相机的 theta / phi / distance 的，
     * 有了这两个访问器，attachControls() 才能真的驱动 renderer3d 的相机；
     * 同时把改动立刻折回 alpha / beta（度），保持老字段随时可读。
     */
    get theta() {
        return this.orbit ? this.orbit.theta : this.beta * DEG
    }

    set theta(value: number) {
        if (this.orbit) this.orbit.theta = value
        this.beta = value / DEG
        this.__mvp = null
    }

    get phi() {
        return this.orbit ? this.orbit.phi : Math.PI / 2 - this.alpha * DEG
    }

    set phi(value: number) {
        if (this.orbit) this.orbit.phi = value
        this.alpha = (Math.PI / 2 - value) / DEG
        this.__mvp = null
    }

    constructor(config?: Camera3DConfig) {
        this.orbit = new OrbitCamera({
            distance: 4.2,
            theta: 45 * DEG,
            phi: Math.PI / 2 - 30 * DEG,
            fov: 50 * DEG,
            near: 0.1,
            far: 100
        })

        if (config) {
            if (config.fov !== undefined) this.fov = config.fov
            if (config.near !== undefined) this.near = config.near
            if (config.far !== undefined) this.far = config.far
            if (config.projection) this.projection = config.projection
            if (config.orthoSize !== undefined) this.orthoSize = config.orthoSize
            if (config.center) this.center = [config.center[0], config.center[1], config.center[2]]
            if (config.distance !== undefined) this.distance = config.distance
            if (config.alpha !== undefined) this.alpha = config.alpha
            if (config.beta !== undefined) this.beta = config.beta
        }

        this.__syncToOrbit()
        this.__mvp = null
    }

    // 设置视口尺寸
    setSize(width: number, height: number) {
        this.width = width > 0 ? width : 1
        this.height = height > 0 ? height : 1
        this.orbit.setSize(this.width, this.height)
        this.__mvp = null
        return this
    }

    // 把 renderer3d 的字段同步到 vislite 相机（角度换算就是这里的两行）
    private __syncToOrbit() {
        const orbit = this.orbit

        orbit.target = [this.center[0], this.center[1], this.center[2]]
        orbit.distance = this.distance
        orbit.theta = this.beta * DEG
        orbit.phi = Math.PI / 2 - this.alpha * DEG
        orbit.fov = this.fov * DEG
        orbit.near = this.near
        orbit.far = this.far
        orbit.orthoSize = this.orthoSize
        orbit.projectionType = this.projection === "orthographic" ? "orthographic" : "perspective"
        orbit.aspect = this.width > 0 && this.height > 0 ? this.width / this.height : 1
    }

    // 交互改了 vislite 相机之后，把参数写回 renderer3d 的字段
    __syncFromOrbit() {
        const orbit = this.orbit

        this.center = [orbit.target[0], orbit.target[1], orbit.target[2]]
        this.distance = orbit.distance
        this.beta = orbit.theta / DEG
        this.alpha = (Math.PI / 2 - orbit.phi) / DEG
        this.fov = orbit.fov / DEG
        // fit() 在正交下会改 orthoSize / far，zoom 会改 orthoSize；
        // 这几个字段必须写回，否则下一次 update() 的 __syncToOrbit 会把它们覆盖掉。
        this.near = orbit.near
        this.far = orbit.far
        this.orthoSize = orbit.orthoSize
        this.projection = orbit.projectionType === "orthographic" ? "orthographic" : "perspective"
        this.__mvp = null

        return this
    }

    // 计算相机位置和 MVP
    update() {
        this.__syncToOrbit()
        this.__mvp = this.orbit.matrixValues()
        return this
    }

    // 相机位置
    eye(): number[] {
        this.__syncToOrbit()
        return this.orbit.eye()
    }

    // MVP 矩阵（列主序）
    matrix(): number[] {
        if (!this.__mvp) this.update()
        return this.__mvp as number[]
    }

    // 世界坐标 -> 屏幕坐标
    project(x: number, y: number, z: number) {
        // 复用 vislite 相机的像素投影，避免再手写一遍 MVP 展开
        this.__syncToOrbit()
        return this.orbit.project([x, y, z], this.width > 0 ? this.width : 1, this.height > 0 ? this.height : 1)
    }

    /**
     * 屏幕坐标 -> 世界射线（用于 raycast）
     * @param px 相对画布左上角的像素 x
     * @param py 相对画布左上角的像素 y
     */
    ray(px: number, py: number) {
        const eye = this.eye()
        const ndcX = (px / (this.width || 1)) * 2 - 1
        const ndcY = 1 - (py / (this.height || 1)) * 2

        const forward = this.__normalize([
            this.center[0] - eye[0],
            this.center[1] - eye[1],
            this.center[2] - eye[2]
        ], [0, 0, -1])
        const right = this.__normalize(this.__cross(forward, [0, 1, 0]), [1, 0, 0])
        const up = this.__cross(right, forward)

        // 透视：视锥半高 = tan(fov/2)，正交：半高就是 orthoSize
        const halfHeight = this.projection === "orthographic"
            ? Math.max(0.0001, this.orthoSize)
            : Math.tan(this.fov * DEG * 0.5)
        const aspect = this.width > 0 && this.height > 0 ? this.width / this.height : 1
        const halfWidth = halfHeight * aspect

        const originOffset = [
            right[0] * ndcX * halfWidth + up[0] * ndcY * halfHeight,
            right[1] * ndcX * halfWidth + up[1] * ndcY * halfHeight,
            right[2] * ndcX * halfWidth + up[2] * ndcY * halfHeight
        ]

        if (this.projection === "orthographic") {
            // 正交投影的射线互相平行：起点在近裁剪面外，方向就是视线方向
            const scale = Math.max(0.0001, this.orthoSize) / Math.max(0.0001, halfHeight)
            return {
                origin: [
                    eye[0] + originOffset[0] * scale - forward[0] * this.near,
                    eye[1] + originOffset[1] * scale - forward[1] * this.near,
                    eye[2] + originOffset[2] * scale - forward[2] * this.near
                ],
                direction: forward
            }
        }

        return {
            origin: eye,
            // halfHeight 本身是"每单位深度偏多少"的斜率，方向向量里不能再乘 distance，
            // 否则镜头一拉远，射线就都挤到画面中心，拾取会命中旁边一格的图元
            direction: this.__normalize([
                forward[0] + originOffset[0],
                forward[1] + originOffset[1],
                forward[2] + originOffset[2]
            ])
        }
    }

    /** 根据包围盒自动定位（fitView 的数学部分，和 vislite/camera 的 fit 一致） */
    fit(min: number[], max: number[], padding: number = 1.2) {
        this.__syncToOrbit()
        this.orbit.fit(min, max, padding)
        this.__syncFromOrbit()
        return this
    }

    /** 轨道交互控制器需要的最小相机接口 */
    rotate(dTheta: number, dPhi: number = 0) {
        this.__syncToOrbit()
        this.orbit.rotate(dTheta, dPhi)
        this.__syncFromOrbit()
        return this
    }

    zoom(scale: number) {
        this.__syncToOrbit()
        this.orbit.zoom(scale)
        this.__syncFromOrbit()
        return this
    }

    pan(dx: number, dy: number) {
        this.__syncToOrbit()
        this.orbit.pan(dx, dy)
        this.__syncFromOrbit()
        return this
    }

    private __cross(a: number[], b: number[]) {
        return [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0]
        ]
    }

    private __normalize(v: number[], fallback?: number[]) {
        const length = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
        if (length < 1e-9) {
            return fallback ? fallback.slice() : [0, 0, 0]
        }
        return [v[0] / length, v[1] / length, v[2] / length]
    }
}
