import { Matrix4 } from "vislite"

import type Matrix4Type from "vislite/types/Matrix4"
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
 * 球面坐标 -> 视图矩阵 / 投影矩阵 -> 屏幕坐标
 */
export default class Camera3D {

    width: number = 1
    height: number = 1

    fov: number = 50
    near: number = 0.1
    far: number = 100

    projection: Renderer3DProjectionType = "perspective"
    orthoSize: number = 2.5

    center: number[] = [0, 0, 0]
    distance: number = 4.2
    alpha: number = 30
    beta: number = 45

    private __matrix4: Matrix4Type = new Matrix4()
    private __mvp: number[] | null = null
    private __eye: number[] = [0, 0, 0]

    constructor(config?: Camera3DConfig) {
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
    }

    // 设置视口尺寸
    setSize(width: number, height: number) {
        this.width = width
        this.height = height
        this.__mvp = null
        return this
    }

    // 计算相机位置和 MVP
    update() {
        const alpha = this.alpha * DEG
        const beta = this.beta * DEG
        const distance = this.distance

        this.__eye = [
            this.center[0] + distance * Math.cos(alpha) * Math.sin(beta),
            this.center[1] + distance * Math.sin(alpha),
            this.center[2] + distance * Math.cos(alpha) * Math.cos(beta)
        ]

        const view = new Matrix4()
            .setValue()
            .lookAt(this.__eye, this.center, [0, 1, 0])
            .value()

        if (this.projection === "orthographic") {
            const aspect = this.width / (this.height || 1)
            const halfHeight = Math.max(0.0001, this.orthoSize)
            const halfWidth = halfHeight * aspect
            const ortho = [
                1 / halfWidth, 0, 0, 0,
                0, 1 / halfHeight, 0, 0,
                0, 0, -2 / (this.far - this.near), 0,
                0, 0, -(this.far + this.near) / (this.far - this.near), 1
            ]
            this.__mvp = new Matrix4()
                .setValue(view)
                .multiply(ortho)
                .value()
        } else {
            const aspect = this.width / (this.height || 1)
            this.__mvp = new Matrix4()
                .setValue(view)
                .perspective(this.fov * DEG, aspect, this.near, this.far)
                .value()
        }

        return this
    }

    // 相机位置
    eye(): number[] {
        if (!this.__mvp) this.update()
        return this.__eye
    }

    // MVP 矩阵（列主序）
    matrix(): number[] {
        if (!this.__mvp) this.update()
        return this.__mvp as number[]
    }

    // 世界坐标 -> 屏幕坐标
    project(x: number, y: number, z: number) {
        const mvp = this.matrix()

        const px = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12]
        const py = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13]
        const pz = mvp[2] * x + mvp[6] * y + mvp[10] * z + mvp[14]
        let pw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15]

        if (pw === 0) pw = 1

        return [
            (px / pw + 1) * 0.5 * this.width,
            (1 - (py / pw + 1) * 0.5) * this.height,
            pz / pw
        ]
    }
}
