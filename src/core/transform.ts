/**
 * 图元变换
 *
 * 拼装汽车、家具这类场景，如果每个零件都要自己算世界坐标会非常痛苦，
 * 所以渲染器允许给任意图元挂一个 transform：{ position, rotation, scale }，
 * 顶点在写缓冲、拾取求交时都按同一套规则变换，保证看到的和点到的一致。
 *
 * 约定：
 *   - rotation 是角度（度），按 X → Y → Z 的顺序旋转；
 *   - scale 可以是单个数，也可以是 [x, y, z]；
 *   - 先缩放、再旋转、最后平移（和主流 3D 软件的习惯一致）。
 */

import Matrix4 from "vislite/Matrix4"

export interface TransformType {
    position?: number[]
    rotation?: number[]
    scale?: number | number[]
    /**
     * 完整的 4x4 列主序矩阵。给定时优先于 position / rotation / scale。
     * 分组嵌套后父级非等比缩放和子级旋转可能产生剪切，TRS 无法表达，
     * 所以 Group3D 内部会走矩阵通路。
     */
    matrix?: number[]
}

const DEG = Math.PI / 180

function scaleOf(transform: TransformType): number[] {
    const scale = transform.scale
    if (scale === undefined) return [1, 1, 1]
    if (typeof scale === "number") return [scale, scale, scale]
    return [
        scale[0] === undefined ? 1 : scale[0],
        scale[1] === undefined ? 1 : scale[1],
        scale[2] === undefined ? 1 : scale[2]
    ]
}

function rotationOf(transform: TransformType): number[] {
    const rotation = transform.rotation
    if (!rotation) return [0, 0, 0]
    return [(rotation[0] || 0) * DEG, (rotation[1] || 0) * DEG, (rotation[2] || 0) * DEG]
}

/** 是否有实际变换（没有的话可以走原路，省掉一次乘法） */
export function hasTransform(transform?: TransformType | null): boolean {
    if (!transform) return false
    if (transform.matrix && transform.matrix.length === 16) {
        const matrix = transform.matrix
        const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
        for (let i = 0; i < 16; i++) {
            if (Math.abs((matrix[i] || 0) - identity[i]) > 1e-12) return true
        }
        return false
    }
    const position = transform.position
    const rotation = transform.rotation
    const scale = transform.scale

    const hasPosition = !!position && ((position[0] || 0) !== 0 || (position[1] || 0) !== 0 || (position[2] || 0) !== 0)
    const hasRotation = !!rotation && ((rotation[0] || 0) !== 0 || (rotation[1] || 0) !== 0 || (rotation[2] || 0) !== 0)
    const hasScale = scale !== undefined && (typeof scale === "number" ? scale !== 1 : (
        (scale[0] === undefined ? 1 : scale[0]) !== 1 ||
        (scale[1] === undefined ? 1 : scale[1]) !== 1 ||
        (scale[2] === undefined ? 1 : scale[2]) !== 1
    ))

    return hasPosition || hasRotation || hasScale
}

/** 顶点变换：缩放 -> 旋转 -> 平移；矩阵给定时直接乘矩阵 */
export function applyTransform(point: number[], transform: TransformType): number[] {
    const matrix = transform.matrix
    if (matrix && matrix.length === 16) {
        const x = point[0]
        const y = point[1]
        const z = point[2]
        return [
            matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
            matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
            matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]
        ]
    }

    const scale = scaleOf(transform)
    const rotation = rotationOf(transform)
    const position = transform.position || [0, 0, 0]

    let x = point[0] * scale[0]
    let y = point[1] * scale[1]
    let z = point[2] * scale[2]

    // 绕 X 轴
    if (rotation[0] !== 0) {
        const cos = Math.cos(rotation[0])
        const sin = Math.sin(rotation[0])
        const ny = y * cos - z * sin
        const nz = y * sin + z * cos
        y = ny
        z = nz
    }

    // 绕 Y 轴
    if (rotation[1] !== 0) {
        const cos = Math.cos(rotation[1])
        const sin = Math.sin(rotation[1])
        const nx = x * cos + z * sin
        const nz = -x * sin + z * cos
        x = nx
        z = nz
    }

    // 绕 Z 轴
    if (rotation[2] !== 0) {
        const cos = Math.cos(rotation[2])
        const sin = Math.sin(rotation[2])
        const nx = x * cos - y * sin
        const ny = x * sin + y * cos
        x = nx
        y = ny
    }

    return [x + (position[0] || 0), y + (position[1] || 0), z + (position[2] || 0)]
}

/** 法线变换：只跟旋转有关，非等比缩放下需要按 axis 反向补偿 */
export function applyNormal(normal: number[], transform: TransformType): number[] {
    const matrix = transform.matrix
    if (matrix && matrix.length === 16) {
        try {
            const inverse = new Matrix4().multiply(matrix, true).invert().transpose().value()
            const x = inverse[0] * normal[0] + inverse[4] * normal[1] + inverse[8] * normal[2]
            const y = inverse[1] * normal[0] + inverse[5] * normal[1] + inverse[9] * normal[2]
            const z = inverse[2] * normal[0] + inverse[6] * normal[1] + inverse[10] * normal[2]
            const length = Math.sqrt(x * x + y * y + z * z) || 1
            return [x / length, y / length, z / length]
        } catch (error) {
            // 奇异矩阵（例如 scale 为 0）没有法线可算，保持原方向。
            return [normal[0], normal[1], normal[2]]
        }
    }

    const scale = scaleOf(transform)
    const rotation = rotationOf(transform)

    let x = normal[0] / (scale[0] || 1)
    let y = normal[1] / (scale[1] || 1)
    let z = normal[2] / (scale[2] || 1)

    if (rotation[0] !== 0) {
        const cos = Math.cos(rotation[0])
        const sin = Math.sin(rotation[0])
        const ny = y * cos - z * sin
        const nz = y * sin + z * cos
        y = ny
        z = nz
    }
    if (rotation[1] !== 0) {
        const cos = Math.cos(rotation[1])
        const sin = Math.sin(rotation[1])
        const nx = x * cos + z * sin
        const nz = -x * sin + z * cos
        x = nx
        z = nz
    }
    if (rotation[2] !== 0) {
        const cos = Math.cos(rotation[2])
        const sin = Math.sin(rotation[2])
        const nx = x * cos - y * sin
        const ny = x * sin + y * cos
        x = nx
        y = ny
    }

    const length = Math.sqrt(x * x + y * y + z * z) || 1
    return [x / length, y / length, z / length]
}

/** 顶点数组（每 3 个一组）整体变换 */
export function applyTransformList(points: number[][], transform: TransformType): number[][] {
    if (!hasTransform(transform)) return points
    const result: number[][] = []
    for (let i = 0; i < points.length; i++) {
        result.push(applyTransform(points[i], transform))
    }
    return result
}
