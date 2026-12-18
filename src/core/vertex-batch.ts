import type { Scene3DPrimitiveType } from "../../types/Renderer3D"
import { worldBounds, worldSphere } from "./bounds"
import parseColor from "./color"
import type { HighlightStyleType } from "./highlight"
import { highlightColor } from "./highlight"
import type Scene3D from "./scene"
import type Camera3D from "./camera"
import { applyNormal, applyTransform, hasTransform } from "./transform"

/** 交错缓冲的 float 数：position(3) + normal(3) + color(4) + size(1)。 */
export const VERTEX_STRIDE = 11

export interface VertexData {
    data: number[]
    triangleCount: number
    lineCount: number
    pointCount: number
}

export interface BuildOptions {
    /** true 只收集半透明图元，false（默认）只收集不透明图元 */
    transparent?: boolean
    /** 传入相机后可以做视锥剔除、宽线展开 */
    camera?: Camera3D
    width?: number
    height?: number
    /** 是否启用视锥剔除，默认关闭，显式打开后完全出画的图元不再进缓冲 */
    cull?: boolean
    /** 宽线（width > 1）按屏幕像素展开时需要视口高度 */
    pixelRatio?: number
    /** 悬停 / 选中的高亮样式：返回 null 表示这个图元不改样式 */
    style?: (primitive: Scene3DPrimitiveType) => HighlightStyleType | null
}

/**
 * 单个图元在打包时的"实际样式"：
 * 把高亮（改色 / 改透明度 / 放大）折叠进来，后面的打包代码只认这三个入口。
 */
interface PaintStyle {
    paint(value: string): string
    opacity: number
    place(point: number[]): number[]
    /** 点/线额外增加的像素 */
    size: number
}

// 无光照标记：法线全 0 时片段着色器直接输出顶点色（宽线、阴影都用这套）
const UNLIT_NORMAL = [0, 0, 0]

function pushVertex(target: number[], point: number[], normal: number[], rgba: number[], opacity: number, size: number) {
    target.push(
        point[0], point[1], point[2],
        normal[0], normal[1], normal[2],
        rgba[0] / 255, rgba[1] / 255, rgba[2] / 255, (rgba[3] / 255) * opacity,
        size
    )
}

function isTransparent(primitive: Scene3DPrimitiveType) {
    return primitive.opacity < 1
}

/**
 * 组装单个图元的实际样式：没有高亮就原样返回，
 * 有高亮就按 style 的字段逐项覆盖（未配置的字段保持原样）。
 */
function paintStyleOf(primitive: Scene3DPrimitiveType, style: HighlightStyleType | null): PaintStyle {
    if (!style) {
        return {
            paint: function (value) { return value },
            opacity: primitive.opacity,
            place: function (point) { return point },
            size: 0
        }
    }

    // 放大的中心取包围球球心：和视锥剔除、半透明排序用的是同一个中心，观感一致
    let center: number[] | null = null
    if (style.grow > 0) {
        const sphere = primitiveSphere(primitive)
        center = sphere ? sphere.center : null
    }

    const factor = 1 + style.grow

    return {
        paint: function (value) {
            return value ? highlightColor(value, style) : value
        },
        opacity: style.opacity === null ? primitive.opacity : style.opacity,
        place: function (point) {
            if (!center) return point
            return [
                center[0] + (point[0] - center[0]) * factor,
                center[1] + (point[1] - center[1]) * factor,
                center[2] + (point[2] - center[2]) * factor
            ]
        },
        size: style.size
    }
}

/** 图元的包围球（世界坐标），用于视锥剔除与半透明排序 */
export function primitiveSphere(primitive: Scene3DPrimitiveType): { center: number[], radius: number } | null {
    return worldSphere(primitive)
}

/** 视锥剔除：包围球完全落在视口外就跳过（保守判断，绝不会误删可见图元） */
function isCulled(primitive: Scene3DPrimitiveType, camera: Camera3D, width: number, height: number) {
    const sphere = primitiveSphere(primitive)
    if (!sphere || !(sphere.radius > 0)) return false

    const point = camera.project(sphere.center[0], sphere.center[1], sphere.center[2])
    if (point[2] < -1 || point[2] > 1) return false

    // 世界半径换算成像素半径
    const eye = camera.eye()
    const distance = Math.sqrt(
        Math.pow(eye[0] - sphere.center[0], 2) +
        Math.pow(eye[1] - sphere.center[1], 2) +
        Math.pow(eye[2] - sphere.center[2], 2)
    )
    const pixelRadius = camera.projection === "orthographic"
        ? sphere.radius / Math.max(0.0001, camera.orthoSize) * height * 0.5
        : sphere.radius / Math.max(0.0001, distance) * height * 0.5 / Math.tan(camera.fov * Math.PI / 360)

    return point[0] + pixelRadius < 0 || point[0] - pixelRadius > width ||
        point[1] + pixelRadius < 0 || point[1] - pixelRadius > height
}

function pushMesh(primitive: Scene3DPrimitiveType, triangles: number[], lines: number[], size: number, paint: PaintStyle) {
    if (primitive.kind !== "mesh") return { triangles: 0, lines: 0 }

    let triangleCount = 0
    let lineCount = 0

    const transform = primitive.transform
    const moved = hasTransform(transform)

    for (let v = 0; v < primitive.vertices.length; v += 3) {
        const p0 = primitive.vertices[v]
        const p1 = primitive.vertices[v + 1]
        const p2 = primitive.vertices[v + 2]
        if (!p0 || !p1 || !p2) break

        // 没有显式法线时，用三角面绕序计算；线框和面共用同一组顶点。
        let faceNormal = [0, 1, 0]
        if (!primitive.normals) {
            const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2]
            const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2]
            const nx = ay * bz - az * by
            const ny = az * bx - ax * bz
            const nz = ax * by - ay * bx
            const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
            faceNormal = [nx / length, ny / length, nz / length]
        }

        const pointsOfTriangle = [
            paint.place(moved ? applyTransform(p0, transform!) : p0),
            paint.place(moved ? applyTransform(p1, transform!) : p1),
            paint.place(moved ? applyTransform(p2, transform!) : p2)
        ]

        for (let k = 0; k < 3; k++) {
            const rawNormal = primitive.normals ? primitive.normals[v + k] : faceNormal
            const normal = moved && rawNormal ? applyNormal(rawNormal, transform!) : (rawNormal || faceNormal)
            const rgba = parseColor(paint.paint(primitive.colors[v + k] || primitive.color))
            pushVertex(triangles, pointsOfTriangle[k], normal, rgba, paint.opacity, size)
            triangleCount++
        }

        if (primitive.wireframe) {
            const edges = [[0, 1], [1, 2], [2, 0]]
            for (let e = 0; e < edges.length; e++) {
                const a = pointsOfTriangle[edges[e][0]]
                const b = pointsOfTriangle[edges[e][1]]
                const rgbaA = parseColor(paint.paint(primitive.colors[v + edges[e][0]] || primitive.color))
                const rgbaB = parseColor(paint.paint(primitive.colors[v + edges[e][1]] || primitive.color))
                // size < 0 表示线：片段着色器跳过光照。
                pushVertex(lines, a, UNLIT_NORMAL, rgbaA, paint.opacity, -1)
                pushVertex(lines, b, UNLIT_NORMAL, rgbaB, paint.opacity, -1)
                lineCount += 2
            }
        }
    }

    return { triangles: triangleCount, lines: lineCount }
}

/**
 * 宽线：WebGL 的 lineWidth 在大多数浏览器里被限制为 1，
 * 所以 width > 1 的折线改在 CPU 侧按屏幕法线方向展开成带状四边形。
 * 每个线段扩半个线宽，首尾各补一点长度，接缝处不会出现缺口。
 */
function pushWideLine(
    primitive: Scene3DPrimitiveType,
    triangles: number[],
    camera: Camera3D,
    height: number,
    paint: PaintStyle
) {
    if (primitive.kind !== "line") return 0

    const transform = primitive.transform
    const moved = hasTransform(transform)
    const points: number[][] = []

    for (let i = 0; i < primitive.points.length; i++) {
        points.push(paint.place(moved ? applyTransform(primitive.points[i], transform!) : primitive.points[i]))
    }

    const width = (primitive.width || 1) + (paint.size || 0)
    if (width <= 1 || height <= 0) return 0

    const eye = camera.eye()
    const sorted = points.map(function (point) { return camera.project(point[0], point[1], point[2]) })

    let count = 0
    for (let i = 0; i + 1 < points.length; i++) {
        const a = points[i]
        const b = points[i + 1]
        const sa = sorted[i]
        const sb = sorted[i + 1]

        let dx = sb[0] - sa[0]
        let dy = sb[1] - sa[1]
        const length = Math.sqrt(dx * dx + dy * dy)
        if (length < 1e-6) continue

        // 屏幕法线（y 轴向下，和 canvas 一致）
        const nx = -dy / length
        const ny = dx / length

        // 每个端点按自己到相机的距离换算"1 像素等于多少世界单位"
        const unit = function (point: number[]) {
            const distance = Math.sqrt(
                Math.pow(eye[0] - point[0], 2) +
                Math.pow(eye[1] - point[1], 2) +
                Math.pow(eye[2] - point[2], 2)
            )
            if (camera.projection === "orthographic") {
                return 2 * Math.max(0.0001, camera.orthoSize) / height
            }
            return 2 * distance * Math.tan(camera.fov * Math.PI / 360) / height
        }

        // 世界空间里的屏幕右/上方向
        const forward = normalize([camera.center[0] - eye[0], camera.center[1] - eye[1], camera.center[2] - eye[2]])
        const right = normalize(cross(forward, [0, 1, 0]))
        const up = cross(right, forward)

        const ua = unit(a)
        const ub = unit(b)
        const half = width * 0.5

        const offsetA = [
            (right[0] * nx - up[0] * ny) * half * ua,
            (right[1] * nx - up[1] * ny) * half * ua,
            (right[2] * nx - up[2] * ny) * half * ua
        ]
        const offsetB = [
            (right[0] * nx - up[0] * ny) * half * ub,
            (right[1] * nx - up[1] * ny) * half * ub,
            (right[2] * nx - up[2] * ny) * half * ub
        ]

        const a1 = [a[0] + offsetA[0], a[1] + offsetA[1], a[2] + offsetA[2]]
        const a2 = [a[0] - offsetA[0], a[1] - offsetA[1], a[2] - offsetA[2]]
        const b1 = [b[0] + offsetB[0], b[1] + offsetB[1], b[2] + offsetB[2]]
        const b2 = [b[0] - offsetB[0], b[1] - offsetB[1], b[2] - offsetB[2]]

        const rgbaA = parseColor(primitive.colors[i] || primitive.color)
        const rgbaB = parseColor(primitive.colors[i + 1] || primitive.color)

        // 两个三角形：a1 b1 a2 / a2 b1 b2
        pushVertex(triangles, a1, UNLIT_NORMAL, rgbaA, primitive.opacity, 0)
        pushVertex(triangles, b1, UNLIT_NORMAL, rgbaB, primitive.opacity, 0)
        pushVertex(triangles, a2, UNLIT_NORMAL, rgbaA, primitive.opacity, 0)

        pushVertex(triangles, a2, UNLIT_NORMAL, rgbaA, primitive.opacity, 0)
        pushVertex(triangles, b1, UNLIT_NORMAL, rgbaB, primitive.opacity, 0)
        pushVertex(triangles, b2, UNLIT_NORMAL, rgbaB, primitive.opacity, 0)

        count += 6
    }

    return count
}

function cross(a: number[], b: number[]) {
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
    ]
}

function normalize(v: number[]) {
    const length = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1
    return [v[0] / length, v[1] / length, v[2] / length]
}

/**
 * 把场景拆成三段连续顶点：三角形 -> 线 -> 点。
 * WebGL 只认连续区间，这样业务侧可以任意交替 addBox/addLine/addPoint。
 *
 * options.transparent 用来把不透明与半透明分成两个批次：
 * 不透明先画，半透明再按深度从远到近叠上去，透明物体之间不会互相"吃色"。
 */
export function buildVertexData(scene: Scene3D, skipTextured = false, options: BuildOptions = {}): VertexData {
    const triangles: number[] = []
    const lines: number[] = []
    const points: number[] = []
    let triangleCount = 0
    let lineCount = 0
    let pointCount = 0

    const transparent = options.transparent === true
    const camera = options.camera
    const cull = options.cull === true && !!camera
    const width = options.width || 0
    const height = options.height || 0

    let primitives: Scene3DPrimitiveType[] = scene.primitives

    // 半透明批次：按包围球中心到相机的距离排序，远的先画
    if (transparent && camera) {
        const eye = camera.eye()
        const withDistance = primitives.map(function (primitive, index) {
            const sphere = primitiveSphere(primitive)
            const distance = sphere
                ? Math.pow(eye[0] - sphere.center[0], 2) + Math.pow(eye[1] - sphere.center[1], 2) + Math.pow(eye[2] - sphere.center[2], 2)
                : 0
            return { primitive, index, distance }
        })

        withDistance.sort(function (a, b) {
            if (a.distance === b.distance) return a.index - b.index
            return b.distance - a.distance
        })
        primitives = withDistance.map(function (item) { return item.primitive })
    }

    for (let i = 0; i < primitives.length; i++) {
        const primitive = primitives[i]
        if (skipTextured && (primitive.kind === "box" || primitive.kind === "mesh") && primitive.texture) continue

        // 高亮会把透明度也一起改掉，所以透明/不透明分流要看"实际透明度"
        const paint = paintStyleOf(primitive, options.style ? options.style(primitive) : null)
        if ((paint.opacity < 1) !== transparent) continue
        if (cull && camera && isCulled(primitive, camera, width, height)) continue

        if (primitive.kind === "box" && primitive.height > 0) {
            const rgba = parseColor(paint.paint(primitive.color))
            const faces = scene.getBoxFaces(primitive)
            const transform = primitive.transform
            const moved = hasTransform(transform)

            for (let f = 0; f < faces.length; f++) {
                const face = faces[f]
                const indices = [0, 1, 2, 0, 2, 3]
                const normal = moved ? applyNormal(face.normal, transform!) : face.normal

                for (let t = 0; t < indices.length; t++) {
                    const raw = face.points[indices[t]]
                    const point = paint.place(moved ? applyTransform(raw, transform!) : raw)
                    pushVertex(triangles, point, normal, rgba, paint.opacity, 0)
                    triangleCount++
                }
            }
        } else if (primitive.kind === "mesh") {
            const counts = pushMesh(primitive, triangles, lines, 0, paint)
            triangleCount += counts.triangles
            lineCount += counts.lines
        } else if (primitive.kind === "line") {
            const transform = primitive.transform
            const moved = hasTransform(transform)

            if (camera && (primitive.width || 1) > 1) {
                // 宽线走带状的三角面
                triangleCount += pushWideLine(primitive, triangles, camera, height, paint)
                continue
            }

            for (let p = 0; p < primitive.points.length - 1; p++) {
                const rawA = primitive.points[p]
                const rawB = primitive.points[p + 1]
                const a = paint.place(moved ? applyTransform(rawA, transform!) : rawA)
                const b = paint.place(moved ? applyTransform(rawB, transform!) : rawB)
                const rgbaA = parseColor(paint.paint(primitive.colors[p] || primitive.color))
                const rgbaB = parseColor(paint.paint(primitive.colors[p + 1] || primitive.color))
                pushVertex(lines, a, UNLIT_NORMAL, rgbaA, paint.opacity, -1)
                pushVertex(lines, b, UNLIT_NORMAL, rgbaB, paint.opacity, -1)
                lineCount += 2
            }
        } else if (primitive.kind === "point" && primitive.size > 0) {
            const rgba = parseColor(paint.paint(primitive.color))
            const transform = primitive.transform
            const raw = [primitive.x, primitive.y, primitive.z]
            const point = paint.place(hasTransform(transform) ? applyTransform(raw, transform!) : raw)
            pushVertex(points, point, [0, 0, 0], rgba, paint.opacity, primitive.size + paint.size)
            pointCount++
        }
    }

    return {
        data: triangles.concat(lines, points),
        triangleCount,
        lineCount,
        pointCount
    }
}

/**
 * 图元的轴对齐包围盒。
 * 用外接球当包围盒会把细长图元撑得过大（球半径是半对角线），投影阴影会糊满地，所以按轴分别取范围。
 */
function primitiveBox(primitive: Scene3DPrimitiveType): { min: number[], max: number[] } | null {
    return worldBounds(primitive)
}

/**
 * 平面投影阴影：把每个图元的包围盒沿光线方向压到地面上，
 * 取投影后的凸包画一层半透明暗色——比 shadow map 便宜，视觉上也够用。
 */
export function buildShadowData(
    scene: Scene3D,
    camera: Camera3D,
    options: { plane?: number, opacity?: number, color?: string, light?: number[] } = {}
): VertexData {
    const triangles: number[] = []
    const plane = options.plane === undefined ? 0 : options.plane
    const rgba = parseColor(options.color || "#000000")
    const opacity = options.opacity === undefined ? 0.18 : options.opacity

    // 光线方向取主光方向，光源射向物体，所以阴影朝光的反方向拉
    const light = options.light || [0.4, 0.75, 0.5]
    const dir = normalize([-light[0], -light[1], -light[2]])
    if (Math.abs(dir[1]) < 1e-4) return { data: [], triangleCount: 0, lineCount: 0, pointCount: 0 }

    let triangleCount = 0

    // 阴影贴在地面之上一点点，避免和地面共面被深度测试判成相等而整片消失
    const lift = 0.003

    for (let i = 0; i < scene.primitives.length; i++) {
        const primitive = scene.primitives[i]
        if (isTransparent(primitive)) continue

        const bounds = primitiveBox(primitive)
        if (!bounds) continue

        // 地面这类整体贴在平面以下的图元不该再往地面上投影，否则会铺满整个平面
        if (bounds.max[1] <= plane + 0.002) continue

        const corners: number[][] = []
        for (let m = 0; m < 8; m++) {
            corners.push([
                m & 1 ? bounds.max[0] : bounds.min[0],
                m & 2 ? bounds.max[1] : bounds.min[1],
                m & 4 ? bounds.max[2] : bounds.min[2]
            ])
        }

        // 沿光线压到地面
        const projected: number[][] = []
        for (let k = 0; k < corners.length; k++) {
            const corner = corners[k]
            const t = (plane - corner[1]) / dir[1]
            if (t <= 0) continue
            projected.push([corner[0] + dir[0] * t, plane, corner[2] + dir[2] * t])
        }
        if (projected.length < 3) continue

        const hullPoints: number[][] = []
        for (let k = 0; k < projected.length; k++) hullPoints.push([projected[k][0], projected[k][2]])

        const hull = convexHull(hullPoints)
        if (hull.length < 3) continue

        for (let k = 1; k + 1 < hull.length; k++) {
            pushVertex(triangles, [hull[0][0], plane + lift, hull[0][1]], UNLIT_NORMAL, rgba, opacity, 0)
            pushVertex(triangles, [hull[k][0], plane + lift, hull[k][1]], UNLIT_NORMAL, rgba, opacity, 0)
            pushVertex(triangles, [hull[k + 1][0], plane + lift, hull[k + 1][1]], UNLIT_NORMAL, rgba, opacity, 0)
            triangleCount += 3
        }
    }

    void camera

    return { data: triangles, triangleCount, lineCount: 0, pointCount: 0 }
}

function convexHull(points: number[][]): number[][] {
    if (points.length <= 3) return points

    const sorted = points.slice().sort(function (a, b) {
        return a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]
    })

    const cross2 = function (o: number[], a: number[], b: number[]) {
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    }

    const lower: number[][] = []
    for (let i = 0; i < sorted.length; i++) {
        while (lower.length >= 2 && cross2(lower[lower.length - 2], lower[lower.length - 1], sorted[i]) <= 0) lower.pop()
        lower.push(sorted[i])
    }

    const upper: number[][] = []
    for (let i = sorted.length - 1; i >= 0; i--) {
        while (upper.length >= 2 && cross2(upper[upper.length - 2], upper[upper.length - 1], sorted[i]) <= 0) upper.pop()
        upper.push(sorted[i])
    }

    upper.pop()
    lower.pop()

    return lower.concat(upper)
}
