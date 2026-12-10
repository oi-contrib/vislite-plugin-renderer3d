import type { Renderer3DSurfaceOptionsType } from "../../types/Renderer3D"

export interface SurfaceMeshData {
    vertices: number[][]
    normals: number[][]
    colors: string[]
    fallbackColor: string
}

/**
 * 参数曲面：先把 x/z 网格映射成顶点，再按中心差分估算法线。
 * 这里只返回网格数据，写入场景由 Scene3D 负责。
 */
export function buildSurface(options: Renderer3DSurfaceOptionsType): SurfaceMeshData {
    const x = options.x
    const z = options.z
    const values = options.values

    if (!x || !z || !values || x.length < 2 || z.length < 2) {
        throw new Error("Scene3D.addSurface: x and z need at least two coordinates.")
    }
    if (values.length !== z.length) {
        throw new Error("Scene3D.addSurface: values rows must match z.")
    }
    for (let j = 0; j < values.length; j++) {
        if (!values[j] || values[j].length !== x.length) {
            throw new Error("Scene3D.addSurface: values columns must match x.")
        }
    }

    const vertices: number[][] = []
    const normals: number[][] = []
    const colors: string[] = []
    const fallbackColor = typeof options.color === "string" ? options.color : "#4a90d9"

    for (let j = 0; j < z.length; j++) {
        for (let i = 0; i < x.length; i++) {
            const y = values[j][i]
            vertices.push([x[i], y, z[j]])

            // 中心差分：x 方向切线 tx，z 方向切线 tz，叉乘得到法线。
            const x0 = x[Math.max(0, i - 1)]
            const x1 = x[Math.min(x.length - 1, i + 1)]
            const z0 = z[Math.max(0, j - 1)]
            const z1 = z[Math.min(z.length - 1, j + 1)]
            const yLeft = values[j][Math.max(0, i - 1)]
            const yRight = values[j][Math.min(x.length - 1, i + 1)]
            const yPrev = values[Math.max(0, j - 1)][i]
            const yNext = values[Math.min(z.length - 1, j + 1)][i]

            const tx = [x1 - x0, yRight - yLeft, 0]
            const tz = [0, yNext - yPrev, z1 - z0]
            const nx = tz[1] * tx[2] - tz[2] * tx[1]
            const ny = tz[2] * tx[0] - tz[0] * tx[2]
            const nz = tz[0] * tx[1] - tz[1] * tx[0]
            const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
            normals.push([nx / length, ny / length, nz / length])

            if (options.colors && options.colors[j] && options.colors[j][i]) {
                colors.push(options.colors[j][i])
            } else if (typeof options.color === "function") {
                colors.push(options.color(x[i], y, z[j]))
            } else {
                colors.push(fallbackColor)
            }
        }
    }

    // 每个网格单元拆成两个三角形；顶点顺序保证法线朝外。
    const indices: number[][] = []
    for (let j = 0; j < z.length - 1; j++) {
        for (let i = 0; i < x.length - 1; i++) {
            const a = j * x.length + i
            const b = a + 1
            const c = a + x.length
            const d = c + 1
            indices.push([a, c, b], [b, c, d])
        }
    }

    const meshVertices: number[][] = []
    const meshNormals: number[][] = []
    const meshColors: string[] = []
    for (let i = 0; i < indices.length; i++) {
        const triangle = indices[i]
        for (let k = 0; k < 3; k++) {
            const index = triangle[k]
            meshVertices.push(vertices[index])
            meshNormals.push(normals[index])
            meshColors.push(colors[index])
        }
    }

    return {
        vertices: meshVertices,
        normals: meshNormals,
        colors: meshColors,
        fallbackColor: fallbackColor
    }
}
