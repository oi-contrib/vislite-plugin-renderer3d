import type { Scene3DPrimitiveType } from "../../types/Renderer3D"
import type Scene3D from "./scene"

type Point3 = [number, number, number]

const EPSILON = 1e-7
const TARGET_EPSILON = 1e-5

function subtract(a: Point3, b: Point3): Point3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function cross(a: Point3, b: Point3): Point3 {
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
    ]
}

function dot(a: Point3, b: Point3) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

/**
 * 线段 eye -> target 是否在三棱面之前穿过三角形。
 * t 小于 1 表示交点在目标之前；目标本身落在表面时不算遮挡，避免文字贴面闪烁。
 */
function segmentHitsTriangle(eye: Point3, target: Point3, a: Point3, b: Point3, c: Point3) {
    const direction = subtract(target, eye)
    const edge1 = subtract(b, a)
    const edge2 = subtract(c, a)
    const pvec = cross(direction, edge2)
    const det = dot(edge1, pvec)

    if (Math.abs(det) < EPSILON) return false

    const tvec = subtract(eye, a)
    const u = dot(tvec, pvec) / det
    if (u < 0 || u > 1) return false

    const qvec = cross(tvec, edge1)
    const v = dot(direction, qvec) / det
    if (v < 0 || u + v > 1) return false

    const t = dot(edge2, qvec) / det
    return t > TARGET_EPSILON && t < 1 - TARGET_EPSILON
}

/** 线段与轴对齐包围盒是否相交，用于在逐三角形测试前快速剔除。 */
function segmentHitsBounds(eye: Point3, target: Point3, min: number[], max: number[]) {
    const direction = subtract(target, eye)
    let tMin = 0
    let tMax = 1

    for (let axis = 0; axis < 3; axis += 1) {
        const origin = eye[axis]
        const delta = direction[axis]

        if (Math.abs(delta) < EPSILON) {
            if (origin < min[axis] || origin > max[axis]) return false
            continue
        }

        let t1 = (min[axis] - origin) / delta
        let t2 = (max[axis] - origin) / delta
        if (t1 > t2) {
            const swap = t1
            t1 = t2
            t2 = swap
        }

        tMin = Math.max(tMin, t1)
        tMax = Math.min(tMax, t2)
        if (tMin > tMax) return false
    }

    return true
}

function meshBounds(primitive: Scene3DPrimitiveType) {
    if (primitive.kind !== "mesh") return null
    if (primitive.bounds) return primitive.bounds

    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < primitive.vertices.length; i++) {
        const point = primitive.vertices[i]
        for (let axis = 0; axis < 3; axis += 1) {
            min[axis] = Math.min(min[axis], point[axis])
            max[axis] = Math.max(max[axis], point[axis])
        }
    }
    return Number.isFinite(min[0]) ? { min, max } : null
}

function boxTriangles(primitive: Scene3DPrimitiveType): Point3[][] {
    if (primitive.kind !== "box") return []

    const halfWidth = primitive.width / 2
    const halfDepth = primitive.depth / 2
    const x0 = primitive.x - halfWidth
    const x1 = primitive.x + halfWidth
    const y0 = primitive.y
    const y1 = primitive.y + primitive.height
    const z0 = primitive.z - halfDepth
    const z1 = primitive.z + halfDepth
    const corners: Point3[] = [
        [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    ]
    const indices = [
        0, 1, 2, 0, 2, 3,
        4, 6, 5, 4, 7, 6,
        0, 4, 5, 0, 5, 1,
        1, 5, 6, 1, 6, 2,
        2, 6, 7, 2, 7, 3,
        3, 7, 4, 3, 4, 0
    ]
    const triangles: Point3[][] = []
    for (let i = 0; i < indices.length; i += 3) {
        triangles.push([corners[indices[i]], corners[indices[i + 1]], corners[indices[i + 2]]])
    }
    return triangles
}

/**
 * 判断世界坐标 target 是否被不透明网格/柱体挡住。
 * 只用于坐标轴文字等 DOM overlay：线框、点、线不参与遮挡。
 */
export function isPointOccluded(scene: Scene3D, eye: Point3, target: Point3) {
    for (let i = 0; i < scene.primitives.length; i++) {
        const primitive = scene.primitives[i]
        if (primitive.opacity < 0.35) continue
        if (primitive.kind === "mesh" && primitive.wireframe) continue

        if (primitive.kind === "box") {
            const bounds = {
                min: [
                    primitive.x - primitive.width / 2,
                    primitive.y,
                    primitive.z - primitive.depth / 2
                ],
                max: [
                    primitive.x + primitive.width / 2,
                    primitive.y + primitive.height,
                    primitive.z + primitive.depth / 2
                ]
            }
            if (!segmentHitsBounds(eye, target, bounds.min, bounds.max)) continue
            const triangles = boxTriangles(primitive)
            for (let k = 0; k < triangles.length; k++) {
                if (segmentHitsTriangle(eye, target, triangles[k][0], triangles[k][1], triangles[k][2])) return true
            }
        } else if (primitive.kind === "mesh") {
            const bounds = meshBounds(primitive)
            if (!bounds || !segmentHitsBounds(eye, target, bounds.min, bounds.max)) continue
            for (let k = 0; k + 2 < primitive.vertices.length; k += 3) {
                const a = primitive.vertices[k] as Point3
                const b = primitive.vertices[k + 1] as Point3
                const c = primitive.vertices[k + 2] as Point3
                if (segmentHitsTriangle(eye, target, a, b, c)) return true
            }
        }
    }
    return false
}
