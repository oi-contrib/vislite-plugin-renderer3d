import type {
    Box3DFaceType,
    Renderer3DBoxOptionsType,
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

function normalizeOpacity(opacity?: number) {
    if (opacity === undefined) return 1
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

/**
 * 3D 场景：只负责收集图元，不接触 WebGL
 */
export default class Scene3D {

    primitives: Scene3DPrimitiveType[] = []

    clear() {
        this.primitives = []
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
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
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
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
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
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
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
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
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
            opacity: normalizeOpacity(options.opacity),
            seriesIndex: options.seriesIndex,
            dataIndex: options.dataIndex,
            userData: options.userData
        })
        return this
    }

    // 盒子的 5 个可见面，按前、后、左、右、顶的顺序组织顶点
    getBoxFaces(primitive: Scene3DBoxPrimitiveType): Box3DFaceType[] {
        return getBoxFaces(primitive)
    }
}
