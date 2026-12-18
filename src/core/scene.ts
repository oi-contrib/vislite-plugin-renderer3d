import type {
    Box3DFaceType,
    Renderer3DBoxOptionsType,
    Renderer3DGeometryOptionsType,
    Renderer3DInstancesOptionsType,
    Renderer3DInstanceType,
    Renderer3DLineOptionsType,
    Renderer3DMeshOptionsType,
    Renderer3DPointOptionsType,
    Renderer3DSurfaceOptionsType,
    Scene3DBoxPrimitiveType,
    Scene3DMeshPrimitiveType,
    Scene3DPrimitiveType
} from "../../types/Renderer3D"

import { buildSurface } from "./surface"
import { getBoxFaces } from "./box-geometry"
import { bakeGeometry, bakeInstances } from "./geometry"
import type { GeometryDataType } from "./geometry"
import type { TransformType } from "./transform"

function normalizeOpacity(opacity?: number) {
    if (opacity === undefined || !Number.isFinite(opacity)) return 1
    if (opacity < 0) return 0
    if (opacity > 1) return 1
    return opacity
}

function normalizePoint(point: number[] | { x: number, y: number, z: number }): number[] {
    if (Array.isArray(point)) return [point[0] || 0, point[1] || 0, point[2] || 0]
    return [point.x || 0, point.y || 0, point.z || 0]
}

function boundsOf(vertices: number[][]) {
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < vertices.length; i++) {
        const point = vertices[i]
        for (let c = 0; c < 3; c++) {
            if (point[c] < min[c]) min[c] = point[c]
            if (point[c] > max[c]) max[c] = point[c]
        }
    }
    return { min, max }
}

function pickTransform(options: { transform?: TransformType }): TransformType | undefined {
    return options.transform
}

/**
 * 3D 场景：只负责收集图元，不接触 WebGL
 */
export default class Scene3D {

    primitives: Scene3DPrimitiveType[] = []

    /** 场景内容版本号：拾取缓存用它判断是否需要重新投影 */
    version: number = 0

    private __touch() {
        this.version += 1
    }

    /** 原地修改图元字段后通知缓存失效（Renderer3D.update 使用） */
    touch() {
        this.__touch()
        return this
    }

    clear() {
        this.primitives = []
        this.__touch()
        return this
    }

    addBox(options: Renderer3DBoxOptionsType) {
        this.primitives.push({
            kind: "box",
            x: options.x || 0,
            y: options.y || 0,
            z: options.z || 0,
            width: options.width === undefined ? 1 : options.width,
            height: options.height === undefined ? 1 : options.height,
            depth: options.depth === undefined ? 1 : options.depth,
            color: options.texture ? "#ffffff" : (options.color || "#4a90d9"),
            size: 0,
            texture: options.texture,
            transform: pickTransform(options),
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
        this.__touch()
        return this
    }

    addPoint(options: Renderer3DPointOptionsType) {
        this.primitives.push({
            kind: "point",
            x: options.x || 0,
            y: options.y || 0,
            z: options.z || 0,
            width: 0,
            height: 0,
            depth: 0,
            color: options.color || "#ffffff",
            size: options.size === undefined ? 10 : options.size,
            transform: pickTransform(options),
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
        this.__touch()
        return this
    }

    addLine(options: Renderer3DLineOptionsType) {
        if (!options.points || options.points.length < 2) {
            throw new Error("Scene3D.addLine: at least two points are required.")
        }

        const points = options.points.map(normalizePoint)
        const color = options.color || "#4a90d9"
        const colors = options.colors && options.colors.length === points.length
            ? options.colors.slice()
            : points.map(function () { return color })

        this.primitives.push({
            kind: "line",
            points: points,
            colors: colors,
            color: color,
            width: options.width === undefined ? 1 : Math.max(1, options.width),
            transform: pickTransform(options),
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
        this.__touch()
        return this
    }

    addMesh(options: Renderer3DMeshOptionsType) {
        if (!options.vertices || options.vertices.length === 0 || options.vertices.length % 3 !== 0) {
            throw new Error("Scene3D.addMesh: vertices must contain groups of three.")
        }

        const vertices = options.vertices.map(function (point) {
            return [point[0] || 0, point[1] || 0, point[2] || 0]
        })
        const color = options.texture ? "#ffffff" : (options.color || "#4a90d9")
        const colors = options.colors && options.colors.length === vertices.length
            ? options.colors.slice()
            : vertices.map(function () { return color })
        const normals = options.normals && options.normals.length === vertices.length
            ? options.normals.map(function (normal) {
                return [normal[0] || 0, normal[1] || 0, normal[2] || 0]
            })
            : null
        const uvs = options.uvs && options.uvs.length === vertices.length
            ? options.uvs.map(function (uv) { return [uv[0] || 0, uv[1] || 0] })
            : null

        if (options.texture && !uvs) {
            throw new Error("Scene3D.addMesh: uvs must match vertices when texture is provided.")
        }

        this.primitives.push({
            kind: "mesh",
            vertices: vertices,
            bounds: boundsOf(vertices),
            colors: colors,
            normals: normals,
            uvs: uvs,
            texture: options.texture,
            wireframe: options.wireframe === true,
            color: color,
            transform: pickTransform(options),
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
        this.__touch()
        return this
    }

    addSurface(options: Renderer3DSurfaceOptionsType) {
        const mesh = buildSurface(options)

        this.primitives.push({
            kind: "mesh",
            vertices: mesh.vertices,
            bounds: boundsOf(mesh.vertices),
            colors: mesh.colors,
            normals: mesh.normals,
            uvs: null,
            wireframe: options.wireframe === true,
            color: mesh.fallbackColor,
            transform: pickTransform(options),
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
        this.__touch()
        return this
    }

    /**
     * 加入一份 vislite/geometry 生成的几何（立方体、球、管、胶囊、地形……）。
     * 顶点在加入时按 transform 烘焙成世界坐标，后续渲染、拾取、贴图都走 mesh 通路。
     */
    addGeometry(source: GeometryDataType, options: Renderer3DGeometryOptionsType = {}) {
        if (!source || !source.position || !source.index) {
            throw new Error("Scene3D.addGeometry: a geometry from vislite/geometry is required.")
        }

        const color = options.texture ? "#ffffff" : (options.color || "#4a90d9")
        
        // addGeometry 的 options 本身就是一份 transform（position / rotation / scale）
        const baked = bakeGeometry(source, options, color)

        this.primitives.push({
            kind: "mesh",
            vertices: baked.vertices,
            bounds: boundsOf(baked.vertices),
            colors: baked.colors,
            normals: baked.normals,
            uvs: options.texture ? baked.uvs : null,
            texture: options.texture,
            wireframe: options.wireframe === true,
            color: color,
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
        this.__touch()
        return this
    }

    /**
     * 同一份几何铺多个实例（林海、塔群、护栏这类重复结构）。
     * 实例只带变换和颜色，顶点在加入时展开进同一个批次，一次 draw call 画完。
     */
    addInstances(source: GeometryDataType, instances: Renderer3DInstanceType[], options: Renderer3DInstancesOptionsType = {}) {
        if (!source || !source.position || !source.index) {
            throw new Error("Scene3D.addInstances: a geometry from vislite/geometry is required.")
        }
        if (!instances || instances.length === 0) return this

        const color = options.texture ? "#ffffff" : (options.color || "#4a90d9")
        const baked = bakeInstances(source, options, instances, color)

        this.primitives.push({
            kind: "mesh",
            vertices: baked.vertices,
            bounds: boundsOf(baked.vertices),
            colors: baked.colors,
            normals: baked.normals,
            uvs: options.texture ? baked.uvs : null,
            texture: options.texture,
            wireframe: options.wireframe === true,
            color: color,
            instanceRanges: baked.instanceRanges,
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
        this.__touch()
        return this
    }

    // 盒子的 5 个可见面，按前、后、左、右、顶的顺序组织顶点
    getBoxFaces(primitive: Scene3DBoxPrimitiveType): Box3DFaceType[] {
        return getBoxFaces(primitive)
    }
}

