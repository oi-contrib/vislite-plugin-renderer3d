import type {
    Renderer3DHitType,
    Scene3DPrimitiveType
} from "../../types/Renderer3D"
import type Camera3D from "./camera"
import type Scene3D from "./scene"

export interface ProjectedItem {
    primitive: Scene3DPrimitiveType
    points: number[][]
    depth: number
    center?: number[]
    radius?: number
    /** 折线的世界坐标与每一段的屏幕 NDC 深度，供悬停时反查位置。 */
    worldPoints?: number[][]
    screenDepths?: number[]
}

/** 投影后的 8 个角点取凸包，斜视角下比轴对齐包围盒更准确。 */
function convexHull(points: number[][]): number[][] {
    if (points.length <= 3) return points

    const sorted = points.slice().sort(function (a, b) {
        return a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]
    })

    const cross = function (o: number[], a: number[], b: number[]) {
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    }

    const lower: number[][] = []
    for (let i = 0; i < sorted.length; i++) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], sorted[i]) <= 0) {
            lower.pop()
        }
        lower.push(sorted[i])
    }

    const upper: number[][] = []
    for (let i = sorted.length - 1; i >= 0; i--) {
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], sorted[i]) <= 0) {
            upper.pop()
        }
        upper.push(sorted[i])
    }

    upper.pop()
    lower.pop()

    return lower.concat(upper)
}

function pointInPolygon(points: number[][], x: number, y: number): boolean {
    let inside = false

    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const xi = points[i][0], yi = points[i][1]
        const xj = points[j][0], yj = points[j][1]

        // 边界单独判断，避免射线法在边上的抖动
        if ((x - xi) * (yj - yi) === (y - yi) * (xj - xi) &&
            x >= Math.min(xi, xj) && x <= Math.max(xi, xj) &&
            y >= Math.min(yi, yj) && y <= Math.max(yi, yj)) {
            return true
        }

        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) {
            inside = !inside
        }
    }

    return inside
}

const TRIANGLE_EPSILON = 1e-4

/**
 * 屏幕空间三角形命中：返回点击位置上的 NDC 深度，未命中返回 null。
 * 只用于点击时求交；渲染阶段仍然复用投影包围盒做预筛。
 */
interface TriangleHit {
    depth: number
    point: number[]
}

/**
 * 屏幕空间三角形命中：返回点击位置上的 NDC 深度和世界坐标，
 * 未命中返回 null。点击与悬浮共用这套精确求交。
 */
function screenTriangleHit(
    camera: Camera3D,
    a: number[],
    b: number[],
    c: number[],
    x: number,
    y: number
): TriangleHit | null {
    const pa = camera.project(a[0], a[1], a[2])
    const pb = camera.project(b[0], b[1], b[2])
    const pc = camera.project(c[0], c[1], c[2])

    if (pa[2] < -1 || pa[2] > 1 ||
        pb[2] < -1 || pb[2] > 1 ||
        pc[2] < -1 || pc[2] > 1) return null

    const denominator = (pb[1] - pc[1]) * (pa[0] - pc[0]) + (pc[0] - pb[0]) * (pa[1] - pc[1])
    if (Math.abs(denominator) < 1e-9) return null

    const u = ((pb[1] - pc[1]) * (x - pc[0]) + (pc[0] - pb[0]) * (y - pc[1])) / denominator
    const v = ((pc[1] - pa[1]) * (x - pc[0]) + (pa[0] - pc[0]) * (y - pc[1])) / denominator
    const w = 1 - u - v

    if (u < -TRIANGLE_EPSILON || v < -TRIANGLE_EPSILON || w < -TRIANGLE_EPSILON) return null

    const depth = u * pa[2] + v * pb[2] + w * pc[2]
    if (depth < -1 || depth > 1) return null

    return {
        depth: depth,
        point: [
            u * a[0] + v * b[0] + w * c[0],
            u * a[1] + v * b[1] + w * c[1],
            u * a[2] + v * b[2] + w * c[2]
        ]
    }
}

function meshHitAt(
    primitive: Extract<Scene3DPrimitiveType, { kind: "mesh" }>,
    camera: Camera3D,
    x: number,
    y: number
): TriangleHit | null {
    let best: TriangleHit | null = null
    const vertices = primitive.vertices

    for (let i = 0; i + 2 < vertices.length; i += 3) {
        const hit = screenTriangleHit(camera, vertices[i], vertices[i + 1], vertices[i + 2], x, y)
        if (hit !== null && (best === null || hit.depth < best.depth)) best = hit
    }

    return best
}

function boxHitAt(
    primitive: Extract<Scene3DPrimitiveType, { kind: "box" }>,
    camera: Camera3D,
    x: number,
    y: number
): TriangleHit | null {
    const halfWidth = primitive.width / 2
    const halfDepth = primitive.depth / 2
    const x0 = primitive.x - halfWidth
    const x1 = primitive.x + halfWidth
    const y0 = primitive.y
    const y1 = primitive.y + primitive.height
    const z0 = primitive.z - halfDepth
    const z1 = primitive.z + halfDepth
    const corners = [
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
    let best: TriangleHit | null = null

    for (let i = 0; i < indices.length; i += 3) {
        const hit = screenTriangleHit(
            camera,
            corners[indices[i]],
            corners[indices[i + 1]],
            corners[indices[i + 2]],
            x,
            y
        )
        if (hit !== null && (best === null || hit.depth < best.depth)) best = hit
    }

    return best
}

function lineHitAt(
    screenPoints: number[][],
    worldPoints: number[][],
    depths: number[],
    x: number,
    y: number
): { depth: number, point: number[], segmentIndex: number } | null {
    const tolerance = 5
    const tolerance2 = tolerance * tolerance
    let best: { depth: number, point: number[], segmentIndex: number } | null = null

    for (let i = 0; i + 1 < screenPoints.length; i++) {
        const a = screenPoints[i]
        const b = screenPoints[i + 1]
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const length2 = dx * dx + dy * dy
        if (length2 === 0) continue

        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / length2))
        const px = a[0] + dx * t
        const py = a[1] + dy * t
        const distance2 = (x - px) * (x - px) + (y - py) * (y - py)
        if (distance2 > tolerance2) continue

        const wa = worldPoints[i]
        const wb = worldPoints[i + 1]
        const point = [
            wa[0] + (wb[0] - wa[0]) * t,
            wa[1] + (wb[1] - wa[1]) * t,
            wa[2] + (wb[2] - wa[2]) * t
        ]
        const depth = depths[i] + (depths[i + 1] - depths[i]) * t
        if (best === null || depth < best.depth) {
            best = { depth: depth, point: point, segmentIndex: i }
        }
    }

    return best
}

/** 缓存 CPU 投影，覆盖柱体、散点、三角网格和折线。 */
export function projectScene(scene: Scene3D, camera: Camera3D): ProjectedItem[] {
    const projected: ProjectedItem[] = []

    for (let i = 0; i < scene.primitives.length; i++) {
        const primitive = scene.primitives[i]
        let points: number[][] = []
        let depth = 0
        let center: number[] | undefined
        let radius: number | undefined

        if (primitive.kind === "box" && primitive.height > 0) {
            const corners = [
                [primitive.x - primitive.width * 0.5, primitive.y, primitive.z - primitive.depth * 0.5],
                [primitive.x + primitive.width * 0.5, primitive.y, primitive.z - primitive.depth * 0.5],
                [primitive.x - primitive.width * 0.5, primitive.y, primitive.z + primitive.depth * 0.5],
                [primitive.x + primitive.width * 0.5, primitive.y, primitive.z + primitive.depth * 0.5],
                [primitive.x - primitive.width * 0.5, primitive.y + primitive.height, primitive.z - primitive.depth * 0.5],
                [primitive.x + primitive.width * 0.5, primitive.y + primitive.height, primitive.z - primitive.depth * 0.5],
                [primitive.x - primitive.width * 0.5, primitive.y + primitive.height, primitive.z + primitive.depth * 0.5],
                [primitive.x + primitive.width * 0.5, primitive.y + primitive.height, primitive.z + primitive.depth * 0.5]
            ]

            for (let k = 0; k < corners.length; k++) {
                const point = camera.project(corners[k][0], corners[k][1], corners[k][2])
                points.push([point[0], point[1]])
                depth += point[2]
            }

            points = convexHull(points)
            depth /= corners.length
        } else if (primitive.kind === "mesh" && primitive.vertices.length) {
            // 模型编辑器导入的 mesh 没有 CPU 三角求交，先用世界包围盒投影做近似拾取。
            const bounds = primitive.bounds || (function () {
                const min = [Infinity, Infinity, Infinity]
                const max = [-Infinity, -Infinity, -Infinity]
                for (let k = 0; k < primitive.vertices.length; k++) {
                    const point = primitive.vertices[k]
                    for (let c = 0; c < 3; c++) {
                        if (point[c] < min[c]) min[c] = point[c]
                        if (point[c] > max[c]) max[c] = point[c]
                    }
                }
                return { min, max }
            })()
            const corners = [
                [bounds.min[0], bounds.min[1], bounds.min[2]],
                [bounds.max[0], bounds.min[1], bounds.min[2]],
                [bounds.min[0], bounds.min[1], bounds.max[2]],
                [bounds.max[0], bounds.min[1], bounds.max[2]],
                [bounds.min[0], bounds.max[1], bounds.min[2]],
                [bounds.max[0], bounds.max[1], bounds.min[2]],
                [bounds.min[0], bounds.max[1], bounds.max[2]],
                [bounds.max[0], bounds.max[1], bounds.max[2]]
            ]
            for (let k = 0; k < corners.length; k++) {
                const point = camera.project(corners[k][0], corners[k][1], corners[k][2])
                points.push([point[0], point[1]])
                depth += point[2]
            }
            points = convexHull(points)
            depth /= corners.length
        } else if (primitive.kind === "point" && primitive.size > 0) {
            const point = camera.project(primitive.x, primitive.y, primitive.z)
            radius = Math.max(1, primitive.size * 0.5) + 2
            center = [point[0], point[1]]
            points = [
                [point[0] - radius, point[1] - radius],
                [point[0] + radius, point[1] + radius]
            ]
            depth = point[2]
        } else if (primitive.kind === "line" && primitive.points.length >= 2) {
            const screenDepths: number[] = []
            for (let k = 0; k < primitive.points.length; k++) {
                const point = camera.project(
                    primitive.points[k][0],
                    primitive.points[k][1],
                    primitive.points[k][2]
                )
                points.push([point[0], point[1]])
                screenDepths.push(point[2])
                depth += point[2]
            }
            depth /= primitive.points.length

            projected.push({
                primitive: primitive,
                points: points,
                depth: depth,
                worldPoints: primitive.points,
                screenDepths: screenDepths
            })
            continue
        } else {
            continue
        }

        projected.push({
            primitive: primitive,
            points: points,
            depth: depth,
            center: center,
            radius: radius
        })
    }

    return projected
}

/** 屏幕坐标 -> 最近图元。mesh / box 按三角面精确求交，折线按屏幕距离命中。 */
export function hitTest(
    projected: ProjectedItem[],
    x: number,
    y: number,
    camera?: Camera3D
): Renderer3DHitType | null {
    let best: Scene3DPrimitiveType | null = null
    let bestDepth = Infinity
    let bestPoint: number[] | undefined
    let bestSegmentIndex: number | undefined

    for (let i = 0; i < projected.length; i++) {
        const item = projected[i]
        const primitive = item.primitive

        let depth = item.depth
        let hitPoint: number[] | undefined
        let segmentIndex: number | undefined

        if (primitive.kind === "line" && primitive.userData && primitive.userData.__axes) continue

        if (primitive.kind === "point") {
            const dx = x - item.center![0]
            const dy = y - item.center![1]
            if (dx * dx + dy * dy > item.radius! * item.radius!) continue
            hitPoint = [primitive.x, primitive.y, primitive.z]
        } else {
            const points = item.points
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity

            for (let k = 0; k < points.length; k++) {
                if (points[k][0] < minX) minX = points[k][0]
                if (points[k][0] > maxX) maxX = points[k][0]
                if (points[k][1] < minY) minY = points[k][1]
                if (points[k][1] > maxY) maxY = points[k][1]
            }

            if (primitive.kind === "line") {
                minX -= 5
                minY -= 5
                maxX += 5
                maxY += 5
            }

            if (x < minX || x > maxX || y < minY || y > maxY) continue

            if (primitive.kind === "line") {
                if (!item.worldPoints || !item.screenDepths) continue
                const hit = lineHitAt(item.points, item.worldPoints, item.screenDepths, x, y)
                if (hit === null) continue
                depth = hit.depth
                hitPoint = hit.point
                segmentIndex = hit.segmentIndex
            } else if (camera && primitive.kind === "mesh") {
                const hit = meshHitAt(primitive, camera, x, y)
                if (hit === null) continue
                depth = hit.depth
                hitPoint = hit.point
            } else if (camera && primitive.kind === "box") {
                const hit = boxHitAt(primitive, camera, x, y)
                if (hit === null) continue
                depth = hit.depth
                hitPoint = hit.point
            } else if (!pointInPolygon(points, x, y)) {
                continue
            }
        }

        if (depth < bestDepth) {
            bestDepth = depth
            best = primitive
            bestPoint = hitPoint
            bestSegmentIndex = segmentIndex
        }
    }

    if (!best) return null

    return {
        seriesIndex: best.seriesIndex,
        dataIndex: best.dataIndex,
        seriesType: best.kind === "box" ? "bar3D" : best.kind === "mesh" ? "mesh3D" : best.kind === "line" ? "line3D" : "scatter3D",
        kind: best.kind,
        userData: best.userData,
        point: bestPoint,
        segmentIndex: bestSegmentIndex,
        primitive: best
    }
}
