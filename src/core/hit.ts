import pick from "vislite/pick"

import type {
    Renderer3DHitType,
    Scene3DPrimitiveType
} from "../../types/Renderer3D"
import { boundsCorners, worldBounds, worldBoxCorners } from "./bounds"
import type Camera3D from "./camera"
import type Scene3D from "./scene"
import { applyTransform, hasTransform } from "./transform"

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

const TRIANGLE_EPSILON = 1e-4

/** 把网格命中的顶点下标反查到 addInstances() 的实例 */
function instanceAt(primitive: Scene3DPrimitiveType, vertexIndex?: number): { index: number, userData?: any } | null {
    if (vertexIndex === undefined || primitive.kind !== "mesh" || !primitive.instanceRanges) return null

    const ranges = primitive.instanceRanges
    for (let i = 0; i < ranges.length; i++) {
        const range = ranges[i]
        if (vertexIndex >= range.start && vertexIndex < range.start + range.count) {
            return { index: i, userData: range.userData }
        }
    }

    return null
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
): { depth: number, point: number[] } | null {
    const pa = camera.project(a[0], a[1], a[2])
    const pb = camera.project(b[0], b[1], b[2])
    const pc = camera.project(c[0], c[1], c[2])

    // 求交数学下沉到 vislite/pick；这里传入已经算好的屏幕坐标，避免再投影一遍
    const hit = pick.screenTriangleProjected(pa, pb, pc, a, b, c, x, y)
    if (!hit) return null

    return { depth: hit.depth, point: hit.point }
}

function meshHitAt(
    primitive: Extract<Scene3DPrimitiveType, { kind: "mesh" }>,
    camera: Camera3D,
    x: number,
    y: number
): { depth: number, point: number[], vertexIndex: number } | null {
    let best: { depth: number, point: number[], vertexIndex: number } | null = null
    const vertices = primitive.vertices
    const transform = primitive.transform
    const moved = hasTransform(transform)

    const at = function (index: number) {
        const point = vertices[index]
        return moved ? applyTransform(point, transform!) : point
    }

    for (let i = 0; i + 2 < vertices.length; i += 3) {
        const hit = screenTriangleHit(camera, at(i), at(i + 1), at(i + 2), x, y)
        if (hit !== null && (best === null || hit.depth < best.depth)) {
            best = { depth: hit.depth, point: hit.point, vertexIndex: i }
        }
    }

    return best
}

/** 盒子的 8 个世界角点 */
function boxCorners(primitive: Extract<Scene3DPrimitiveType, { kind: "box" }>): number[][] {
    return worldBoxCorners(primitive)
}

const BOX_INDICES = [
    0, 1, 2, 0, 2, 3,
    4, 6, 5, 4, 7, 6,
    0, 4, 5, 0, 5, 1,
    1, 5, 6, 1, 6, 2,
    2, 6, 7, 2, 7, 3,
    3, 7, 4, 3, 4, 0
]

function boxHitAt(
    primitive: Extract<Scene3DPrimitiveType, { kind: "box" }>,
    camera: Camera3D,
    x: number,
    y: number
): { depth: number, point: number[] } | null {
    const corners = boxCorners(primitive)
    let best: { depth: number, point: number[] } | null = null

    for (let i = 0; i < BOX_INDICES.length; i += 3) {
        const hit = screenTriangleHit(
            camera,
            corners[BOX_INDICES[i]],
            corners[BOX_INDICES[i + 1]],
            corners[BOX_INDICES[i + 2]],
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
    const hit = pick.screenPolyline(screenPoints, worldPoints, depths, x, y, 5)
    if (!hit) return null

    return {
        depth: hit.depth,
        point: hit.point,
        segmentIndex: hit.segmentIndex
    }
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
            const corners = boxCorners(primitive)

            for (let k = 0; k < corners.length; k++) {
                const point = camera.project(corners[k][0], corners[k][1], corners[k][2])
                points.push([point[0], point[1]])
                depth += point[2]
            }

            points = pick.hull(points)
            depth /= corners.length
        } else if (primitive.kind === "mesh" && primitive.vertices.length) {
            // 模型编辑器导入的 mesh 没有 CPU 三角求交，先用世界包围盒投影做近似拾取。
            const bounds = worldBounds(primitive)
            if (!bounds) continue

            const corners = boundsCorners(bounds)
            for (let k = 0; k < corners.length; k++) {
                const point = camera.project(corners[k][0], corners[k][1], corners[k][2])
                points.push([point[0], point[1]])
                depth += point[2]
            }
            points = pick.hull(points)
            depth /= corners.length
        } else if (primitive.kind === "point" && primitive.size > 0) {
            const transform = primitive.transform
            const raw = [primitive.x, primitive.y, primitive.z]
            const world = hasTransform(transform) ? applyTransform(raw, transform!) : raw
            const point = camera.project(world[0], world[1], world[2])
            radius = Math.max(1, primitive.size * 0.5) + 2
            center = [point[0], point[1]]
            points = [
                [point[0] - radius, point[1] - radius],
                [point[0] + radius, point[1] + radius]
            ]
            depth = point[2]
        } else if (primitive.kind === "line" && primitive.points.length >= 2) {
            const screenDepths: number[] = []
            const worldPoints: number[][] = []
            const transform = primitive.transform
            const moved = hasTransform(transform)

            for (let k = 0; k < primitive.points.length; k++) {
                const world = moved ? applyTransform(primitive.points[k], transform!) : primitive.points[k]
                const point = camera.project(world[0], world[1], world[2])
                points.push([point[0], point[1]])
                worldPoints.push(world)
                screenDepths.push(point[2])
                depth += point[2]
            }
            depth /= primitive.points.length

            projected.push({
                primitive: primitive,
                points: points,
                depth: depth,
                worldPoints: worldPoints,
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
    let bestVertexIndex: number | undefined

    for (let i = 0; i < projected.length; i++) {
        const item = projected[i]
        const primitive = item.primitive

        let depth = item.depth
        let hitPoint: number[] | undefined
        let segmentIndex: number | undefined
        let vertexIndex: number | undefined

        if (primitive.kind === "line" && primitive.userData && primitive.userData.__axes) continue

        if (primitive.kind === "point") {
            const dx = x - item.center![0]
            const dy = y - item.center![1]
            if (dx * dx + dy * dy > item.radius! * item.radius!) continue
            const transform = primitive.transform
            const raw = [primitive.x, primitive.y, primitive.z]
            hitPoint = hasTransform(transform) ? applyTransform(raw, transform!) : raw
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
                vertexIndex = hit.vertexIndex
            } else if (camera && primitive.kind === "box") {
                const hit = boxHitAt(primitive, camera, x, y)
                if (hit === null) continue
                depth = hit.depth
                hitPoint = hit.point
            } else if (!pick.insidePolygon(points, x, y)) {
                continue
            }
        }

        if (depth < bestDepth) {
            bestDepth = depth
            best = primitive
            bestPoint = hitPoint
            bestSegmentIndex = segmentIndex
            bestVertexIndex = vertexIndex
        }
    }

    if (!best) return null

    const instance = instanceAt(best, bestVertexIndex)

    return {
        seriesIndex: best.seriesIndex,
        dataIndex: best.dataIndex,
        seriesType: best.kind === "box" ? "bar3D" : best.kind === "mesh" ? "mesh3D" : best.kind === "line" ? "line3D" : "scatter3D",
        kind: best.kind,
        userData: best.userData,
        point: bestPoint,
        segmentIndex: bestSegmentIndex,
        vertexIndex: bestVertexIndex,
        instanceIndex: instance ? instance.index : undefined,
        instanceUserData: instance ? instance.userData : undefined,
        primitive: best
    }
}

/**
 * 真正的射线拾取：从相机经过屏幕点打一条射线，和三角面求最近交点。
 * 和 hitTest 的区别：hitTest 是屏幕空间近似（快，适合悬停）；
 * raycast 走世界空间射线（准，适合需要精确交点坐标的场景）。
 */
export function raycast(scene: Scene3D, camera: Camera3D, x: number, y: number): Renderer3DHitType | null {
    const ray = camera.ray(x, y)
    let best: Scene3DPrimitiveType | null = null
    let bestDistance = Infinity
    let bestPoint: number[] | undefined
    let bestSegmentIndex: number | undefined
    let bestVertexIndex: number | undefined

    const testTriangle = function (a: number[], b: number[], c: number[]) {
        const value = pick.rayTriangle(ray.origin, ray.direction, a, b, c)
        if (value === null || value <= 0) return null

        return {
            distance: value,
            point: [
                ray.origin[0] + ray.direction[0] * value,
                ray.origin[1] + ray.direction[1] * value,
                ray.origin[2] + ray.direction[2] * value
            ]
        }
    }

    for (let i = 0; i < scene.primitives.length; i++) {
        const primitive = scene.primitives[i]
        if (primitive.kind === "line" && primitive.userData && primitive.userData.__axes) continue

        if (primitive.kind === "mesh") {
            const transform = primitive.transform
            const moved = hasTransform(transform)
            const vertices = primitive.vertices

            const at = function (index: number) {
                const point = vertices[index]
                return moved ? applyTransform(point, transform!) : point
            }

            for (let v = 0; v + 2 < vertices.length; v += 3) {
                const hit = testTriangle(at(v), at(v + 1), at(v + 2))
                if (hit && hit.distance < bestDistance) {
                    bestDistance = hit.distance
                    best = primitive
                    bestPoint = hit.point
                    bestVertexIndex = v
                }
            }
        } else if (primitive.kind === "box" && primitive.height > 0) {
            const corners = boxCorners(primitive)
            for (let k = 0; k < BOX_INDICES.length; k += 3) {
                const hit = testTriangle(
                    corners[BOX_INDICES[k]],
                    corners[BOX_INDICES[k + 1]],
                    corners[BOX_INDICES[k + 2]]
                )
                if (hit && hit.distance < bestDistance) {
                    bestDistance = hit.distance
                    best = primitive
                    bestPoint = hit.point
                    bestVertexIndex = undefined
                }
            }
        } else if (primitive.kind === "line") {
            const screenPoints: number[][] = []
            const worldPoints: number[][] = []
            const depths: number[] = []
            const transform = primitive.transform
            const moved = hasTransform(transform)

            for (let k = 0; k < primitive.points.length; k++) {
                const world = moved ? applyTransform(primitive.points[k], transform!) : primitive.points[k]
                const point = camera.project(world[0], world[1], world[2])
                screenPoints.push([point[0], point[1]])
                worldPoints.push(world)
                depths.push(point[2])
            }

            const hit = pick.screenPolyline(screenPoints, worldPoints, depths, x, y, Math.max(4, primitive.width || 4))
            if (hit) {
                const distance = Math.sqrt(
                    Math.pow(hit.point[0] - ray.origin[0], 2) +
                    Math.pow(hit.point[1] - ray.origin[1], 2) +
                    Math.pow(hit.point[2] - ray.origin[2], 2)
                )
                if (distance < bestDistance) {
                    bestDistance = distance
                    best = primitive
                    bestPoint = hit.point
                    bestSegmentIndex = hit.segmentIndex
                    bestVertexIndex = undefined
                }
            }
        } else if (primitive.kind === "point" && primitive.size > 0) {
            const transform = primitive.transform
            const raw = [primitive.x, primitive.y, primitive.z]
            const world = hasTransform(transform) ? applyTransform(raw, transform!) : raw
            const point = camera.project(world[0], world[1], world[2])
            const radius = Math.max(1, primitive.size * 0.5) + 2
            const dx = x - point[0]
            const dy = y - point[1]

            if (dx * dx + dy * dy <= radius * radius) {
                const distance = Math.sqrt(
                    Math.pow(world[0] - ray.origin[0], 2) +
                    Math.pow(world[1] - ray.origin[1], 2) +
                    Math.pow(world[2] - ray.origin[2], 2)
                )
                if (distance < bestDistance) {
                    bestDistance = distance
                    best = primitive
                    bestPoint = world
                    bestSegmentIndex = undefined
                    bestVertexIndex = undefined
                }
            }
        }
    }

    void TRIANGLE_EPSILON

    if (!best) return null

    const instance = instanceAt(best, bestVertexIndex)

    return {
        seriesIndex: best.seriesIndex,
        dataIndex: best.dataIndex,
        seriesType: best.kind === "box" ? "bar3D" : best.kind === "mesh" ? "mesh3D" : best.kind === "line" ? "line3D" : "scatter3D",
        kind: best.kind,
        userData: best.userData,
        point: bestPoint,
        segmentIndex: bestSegmentIndex,
        vertexIndex: bestVertexIndex,
        instanceIndex: instance ? instance.index : undefined,
        instanceUserData: instance ? instance.userData : undefined,
        primitive: best
    }
}
