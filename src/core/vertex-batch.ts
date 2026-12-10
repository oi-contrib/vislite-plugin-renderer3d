import type { Scene3DPrimitiveType } from "../../types/Renderer3D"
import parseColor from "./color"
import type Scene3D from "./scene"

/** 交错缓冲的 float 数：position(3) + normal(3) + color(4) + size(1)。 */
export const VERTEX_STRIDE = 11

export interface VertexData {
    data: number[]
    triangleCount: number
    lineCount: number
    pointCount: number
}

function pushVertex(target: number[], point: number[], normal: number[], rgba: number[], opacity: number, size: number) {
    target.push(
        point[0], point[1], point[2],
        normal[0], normal[1], normal[2],
        rgba[0] / 255, rgba[1] / 255, rgba[2] / 255, (rgba[3] / 255) * opacity,
        size
    )
}

function pushMesh(primitive: Scene3DPrimitiveType, triangles: number[], lines: number[], size: number) {
    if (primitive.kind !== "mesh") return { triangles: 0, lines: 0 }

    let triangleCount = 0
    let lineCount = 0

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

        const pointsOfTriangle = [p0, p1, p2]
        for (let k = 0; k < 3; k++) {
            const normal = primitive.normals ? primitive.normals[v + k] : faceNormal
            const rgba = parseColor(primitive.colors[v + k] || primitive.color)
            pushVertex(triangles, pointsOfTriangle[k], normal || faceNormal, rgba, primitive.opacity, size)
            triangleCount++
        }

        if (primitive.wireframe) {
            const edges = [[0, 1], [1, 2], [2, 0]]
            for (let e = 0; e < edges.length; e++) {
                const a = pointsOfTriangle[edges[e][0]]
                const b = pointsOfTriangle[edges[e][1]]
                const rgbaA = parseColor(primitive.colors[v + edges[e][0]] || primitive.color)
                const rgbaB = parseColor(primitive.colors[v + edges[e][1]] || primitive.color)
                // size < 0 表示线：片段着色器跳过光照。
                pushVertex(lines, a, [0, 1, 0], rgbaA, primitive.opacity, -1)
                pushVertex(lines, b, [0, 1, 0], rgbaB, primitive.opacity, -1)
                lineCount += 2
            }
        }
    }

    return { triangles: triangleCount, lines: lineCount }
}

/**
 * 把场景拆成三段连续顶点：三角形 -> 线 -> 点。
 * WebGL 只认连续区间，这样业务侧可以任意交替 addBox/addLine/addPoint。
 */
export function buildVertexData(scene: Scene3D, skipTextured = false): VertexData {
    const triangles: number[] = []
    const lines: number[] = []
    const points: number[] = []
    let triangleCount = 0
    let lineCount = 0
    let pointCount = 0

    for (let i = 0; i < scene.primitives.length; i++) {
        const primitive = scene.primitives[i]
        if (skipTextured && (primitive.kind === "box" || primitive.kind === "mesh") && primitive.texture) continue

        if (primitive.kind === "box" && primitive.height > 0) {
            const rgba = parseColor(primitive.color)
            const faces = scene.getBoxFaces(primitive)

            for (let f = 0; f < faces.length; f++) {
                const face = faces[f]
                const indices = [0, 1, 2, 0, 2, 3]

                for (let t = 0; t < indices.length; t++) {
                    pushVertex(triangles, face.points[indices[t]], face.normal, rgba, primitive.opacity, 0)
                    triangleCount++
                }
            }
        } else if (primitive.kind === "mesh") {
            const counts = pushMesh(primitive, triangles, lines, 0)
            triangleCount += counts.triangles
            lineCount += counts.lines
        } else if (primitive.kind === "line") {
            for (let p = 0; p < primitive.points.length - 1; p++) {
                const a = primitive.points[p]
                const b = primitive.points[p + 1]
                const rgbaA = parseColor(primitive.colors[p] || primitive.color)
                const rgbaB = parseColor(primitive.colors[p + 1] || primitive.color)
                pushVertex(lines, a, [0, 1, 0], rgbaA, primitive.opacity, -1)
                pushVertex(lines, b, [0, 1, 0], rgbaB, primitive.opacity, -1)
                lineCount += 2
            }
        } else if (primitive.kind === "point" && primitive.size > 0) {
            const rgba = parseColor(primitive.color)
            pushVertex(points, [primitive.x, primitive.y, primitive.z], [0, 0, 0], rgba, primitive.opacity, primitive.size)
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
