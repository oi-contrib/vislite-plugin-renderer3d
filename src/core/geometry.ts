import type { TransformType } from "./transform"
import { applyNormal, applyTransform, hasTransform } from "./transform"

/** vislite/geometry 生成的数据（position / normal / uv / index） */
export interface GeometryDataType {
    position: Float32Array
    normal: Float32Array
    uv: Float32Array
    index: Uint16Array | Uint32Array
}

export interface BakedGeometryType {
    /** 三角面顶点，每 3 个一组 */
    vertices: number[][]
    /** 与 vertices 一一对应的法线 */
    normals: number[][]
    /** 与 vertices 一一对应的 UV，源几何没有 UV 时为 null */
    uvs: number[][] | null
    /** 与 vertices 一一对应的颜色 */
    colors: string[]
}

export interface BakedInstanceRangeType {
    /** 该实例在 vertices 里的起始顶点下标 */
    start: number
    /** 该实例占用的顶点数 */
    count: number
    /** 实例自带的业务数据 */
    userData?: any
}

export interface BakedInstancesType extends BakedGeometryType {
    /** 每个实例对应一段连续顶点，用于把命中反查到实例 */
    instanceRanges: BakedInstanceRangeType[]
}

/**
 * 把 vislite/geometry 的「索引几何 + 变换 + 颜色」烘焙成渲染器要的三角面数组。
 *
 * 渲染器的批次是三角汤结构（顶点直接铺开，不存索引），
 * 与其为几何加点新通路，不如在加入场景时展开一次：
 * 之后贴图、拾取、半透明排序、雾、阴影全都能直接复用。
 */
export function bakeGeometry(
    source: GeometryDataType,
    transform: TransformType | undefined,
    color: string
): BakedGeometryType {
    const position = source.position
    const normal = source.normal
    const uv = source.uv
    const index = source.index
    const moved = hasTransform(transform)

    const vertices: number[][] = []
    const normals: number[][] = []
    const uvs: number[][] = []
    const colors: string[] = []

    for (let i = 0; i < index.length; i++) {
        const at = index[i] * 3

        const point: number[] = [position[at] || 0, position[at + 1] || 0, position[at + 2] || 0]
        const direction: number[] = [normal[at] || 0, normal[at + 1] || 0, normal[at + 2] || 0]

        vertices.push(moved ? applyTransform(point, transform as TransformType) : point)
        normals.push(moved ? applyNormal(direction, transform as TransformType) : direction)
        uvs.push([uv[index[i] * 2] || 0, uv[index[i] * 2 + 1] || 0])
        colors.push(color)
    }

    return {
        vertices: vertices,
        normals: normals,
        uvs: uvs.length === vertices.length ? uvs : null,
        colors: colors
    }
}

/** 把一份几何按多个实例（变换 + 颜色）拼成一个三角面数组 */
export function bakeInstances(
    source: GeometryDataType,
    transform: TransformType | undefined,
    instances: Array<TransformType & { color?: string, opacity?: number, userData?: any }>,
    color: string
): BakedInstancesType {
    const vertices: number[][] = []
    const normals: number[][] = []
    const uvs: number[][] = []
    const colors: string[] = []
    const instanceRanges: BakedInstanceRangeType[] = []
    const parentMoved = hasTransform(transform)

    for (let i = 0; i < instances.length; i++) {
        const instance = instances[i]
        const start = vertices.length

        // 先应用实例自己的局部变换，再应用整体父变换。
        // 这样整体 rotation/scale 会真正作用到每个实例，而不是被实例字段覆盖。
        const baked = bakeGeometry(source, instance, instance.color || color)
        for (let k = 0; k < baked.vertices.length; k++) {
            const point = parentMoved
                ? applyTransform(baked.vertices[k], transform as TransformType)
                : baked.vertices[k]
            const normal = parentMoved
                ? applyNormal(baked.normals[k], transform as TransformType)
                : baked.normals[k]

            vertices.push(point)
            normals.push(normal)
            if (baked.uvs) uvs.push(baked.uvs[k])
            colors.push(baked.colors[k])
        }

        instanceRanges.push({
            start: start,
            count: vertices.length - start,
            userData: instance.userData
        })
    }

    return {
        vertices: vertices,
        normals: normals,
        uvs: uvs.length === vertices.length ? uvs : null,
        colors: colors,
        instanceRanges: instanceRanges
    }
}



