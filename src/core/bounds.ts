import type {
    Scene3DBoxPrimitiveType,
    Scene3DPrimitiveType
} from "../../types/Renderer3D"
import { applyTransform, hasTransform } from "./transform"

export interface BoundsType {
    min: number[]
    max: number[]
}

/** 一组点的轴对齐包围盒 */
export function boundsOfPoints(points: number[][]): BoundsType {
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]

    for (let i = 0; i < points.length; i++) {
        const point = points[i]
        for (let c = 0; c < 3; c++) {
            if (point[c] < min[c]) min[c] = point[c]
            if (point[c] > max[c]) max[c] = point[c]
        }
    }

    if (min[0] === Infinity) return { min: [0, 0, 0], max: [0, 0, 0] }
    return { min, max }
}

/** 包围盒的 8 个角点 */
export function boundsCorners(bounds: BoundsType): number[][] {
    return [
        [bounds.min[0], bounds.min[1], bounds.min[2]],
        [bounds.max[0], bounds.min[1], bounds.min[2]],
        [bounds.min[0], bounds.max[1], bounds.min[2]],
        [bounds.max[0], bounds.max[1], bounds.min[2]],
        [bounds.min[0], bounds.min[1], bounds.max[2]],
        [bounds.max[0], bounds.min[1], bounds.max[2]],
        [bounds.min[0], bounds.max[1], bounds.max[2]],
        [bounds.max[0], bounds.max[1], bounds.max[2]]
    ]
}

/** 盒子的 8 个本地角点（未应用 transform） */
export function boxCorners(primitive: Scene3DBoxPrimitiveType): number[][] {
    const halfWidth = primitive.width / 2
    const halfDepth = primitive.depth / 2
    const x0 = primitive.x - halfWidth
    const x1 = primitive.x + halfWidth
    const y0 = primitive.y
    const y1 = primitive.y + primitive.height
    const z0 = primitive.z - halfDepth
    const z1 = primitive.z + halfDepth

    return [
        [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    ]
}

/** 盒子的 8 个世界角点 */
export function worldBoxCorners(primitive: Scene3DBoxPrimitiveType): number[][] {
    const corners = boxCorners(primitive)
    const transform = primitive.transform
    if (!hasTransform(transform)) return corners
    return corners.map(function (corner) { return applyTransform(corner, transform!) })
}

/**
 * 图元的世界包围盒。
 *
 * mesh 用一个保守做法：把本地 AABB 的 8 个角点变换后再取 AABB。
 * 旋转后的包围盒会比逐顶点精确值大一点，但绝不会漏掉图元；
 * fit / 视锥剔除 / 阴影 / 半透明排序要的正是这种保守值。
 */
export function worldBounds(primitive: Scene3DPrimitiveType): BoundsType | null {
    if (primitive.kind === "box") {
        const corners = worldBoxCorners(primitive)
        return boundsOfPoints(corners)
    }

    if (primitive.kind === "point") {
        const raw = [primitive.x, primitive.y, primitive.z]
        const point = hasTransform(primitive.transform)
            ? applyTransform(raw, primitive.transform!)
            : raw
        return { min: point.slice(), max: point.slice() }
    }

    if (primitive.kind === "line") {
        if (primitive.points.length === 0) return null
        const points = hasTransform(primitive.transform)
            ? primitive.points.map(function (point) { return applyTransform(point, primitive.transform!) })
            : primitive.points
        return boundsOfPoints(points)
    }

    if (primitive.kind === "mesh") {
        const local = primitive.bounds || boundsOfPoints(primitive.vertices)
        if (!hasTransform(primitive.transform)) {
            return { min: local.min.slice(), max: local.max.slice() }
        }

        const corners = boundsCorners(local).map(function (corner) {
            return applyTransform(corner, primitive.transform!)
        })
        return boundsOfPoints(corners)
    }

    return null
}

/** 图元的世界包围球，用于视锥剔除、半透明排序和高亮 grow 的中心 */
export function worldSphere(primitive: Scene3DPrimitiveType): { center: number[], radius: number } | null {
    const bounds = worldBounds(primitive)
    if (!bounds) return null

    const center = [
        (bounds.min[0] + bounds.max[0]) * 0.5,
        (bounds.min[1] + bounds.max[1]) * 0.5,
        (bounds.min[2] + bounds.max[2]) * 0.5
    ]
    const radius = 0.5 * Math.sqrt(
        Math.pow(bounds.max[0] - bounds.min[0], 2) +
        Math.pow(bounds.max[1] - bounds.min[1], 2) +
        Math.pow(bounds.max[2] - bounds.min[2], 2)
    )

    return { center, radius }
}
