import type Scene3D from "./scene"
import type { ModelAssetType, ModelMaterialType, ModelNodeType, ModelPrimitiveType } from "../../types/ModelAsset"
import type { Renderer3DModelOptionsType } from "../../types/Renderer3D"

function composeMatrix(translation?: number[], rotation?: number[], scale?: number[]) {
    const t = translation || [0, 0, 0]
    const q = rotation || [0, 0, 0, 1]
    const s = scale || [1, 1, 1]
    const x = q[0], y = q[1], z = q[2], w = q[3]
    const x2 = x + x, y2 = y + y, z2 = z + z
    const xx = x * x2, xy = x * y2, xz = x * z2
    const yy = y * y2, yz = y * z2, zz = z * z2
    const wx = w * x2, wy = w * y2, wz = w * z2
    return [
        (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
        (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
        (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
        t[0], t[1], t[2], 1
    ]
}

function multiplyMatrix(a: number[], b: number[]) {
    const out = new Array(16)
    for (let col = 0; col < 4; col += 1) {
        for (let row = 0; row < 4; row += 1) {
            out[col * 4 + row] =
                a[row] * b[col * 4] +
                a[4 + row] * b[col * 4 + 1] +
                a[8 + row] * b[col * 4 + 2] +
                a[12 + row] * b[col * 4 + 3]
        }
    }
    return out
}

function nodeMatrix(node: ModelNodeType) {
    if (node.matrix && node.matrix.length === 16) return node.matrix.slice()
    return composeMatrix(node.translation, node.rotation, node.scale)
}

function transformPoint(matrix: number[], point: ArrayLike<number>) {
    const x = point[0], y = point[1], z = point[2]
    const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15] || 1
    return [
        (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w,
        (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w,
        (matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]) / w
    ]
}

function transformNormal(matrix: number[], normal: ArrayLike<number>) {
    const a00 = matrix[0], a10 = matrix[1], a20 = matrix[2]
    const a01 = matrix[4], a11 = matrix[5], a21 = matrix[6]
    const a02 = matrix[8], a12 = matrix[9], a22 = matrix[10]
    const x = normal[0], y = normal[1], z = normal[2]
    const nx = (a11 * a22 - a12 * a21) * x + (a12 * a20 - a10 * a22) * y + (a10 * a21 - a11 * a20) * z
    const ny = (a02 * a21 - a01 * a22) * x + (a00 * a22 - a02 * a20) * y + (a01 * a20 - a00 * a21) * z
    const nz = (a01 * a12 - a02 * a11) * x + (a02 * a10 - a00 * a12) * y + (a00 * a11 - a01 * a10) * z
    const length = Math.hypot(nx, ny, nz) || 1
    return [nx / length, ny / length, nz / length]
}

function determinant(matrix: number[]) {
    const a00 = matrix[0], a10 = matrix[1], a20 = matrix[2]
    const a01 = matrix[4], a11 = matrix[5], a21 = matrix[6]
    const a02 = matrix[8], a12 = matrix[9], a22 = matrix[10]
    return a00 * (a11 * a22 - a12 * a21) - a01 * (a10 * a22 - a12 * a20) + a02 * (a10 * a21 - a11 * a20)
}

function baseColorFactorOf(material?: ModelMaterialType) {
    return (material && material.baseColorFactor) || [1, 1, 1, 1]
}

function colorOf(material?: ModelMaterialType) {
    const factor = baseColorFactorOf(material)
    const r = Math.round((factor[0] === undefined ? 1 : factor[0]) * 255)
    const g = Math.round((factor[1] === undefined ? 1 : factor[1]) * 255)
    const b = Math.round((factor[2] === undefined ? 1 : factor[2]) * 255)
    return `rgb(${r},${g},${b})`
}

function opacityOf(material?: ModelMaterialType) {
    if (!material || material.alphaMode !== "BLEND") return 1
    const factor = material.baseColorFactor || [1, 1, 1, 1]
    const alpha = factor[3] === undefined ? 1 : factor[3]
    return Math.max(0, Math.min(1, alpha))
}

function vertexColorOf(
    data: ArrayLike<number> | undefined,
    vertexIndex: number,
    stride: number,
    factor: number[] = [1, 1, 1, 1]
) {
    if (!data || stride <= 0) return null
    const offset = vertexIndex * stride
    if (offset + 2 >= data.length) return null
    const normalize = (value: number) => Math.max(0, Math.min(1, value > 1 ? value / 255 : value))
    const fr = factor[0] === undefined ? 1 : factor[0]
    const fg = factor[1] === undefined ? 1 : factor[1]
    const fb = factor[2] === undefined ? 1 : factor[2]
    const r = Math.round(normalize(data[offset]) * fr * 255)
    const g = Math.round(normalize(data[offset + 1]) * fg * 255)
    const b = Math.round(normalize(data[offset + 2]) * fb * 255)
    const alpha = stride >= 4 && offset + 3 < data.length ? normalize(data[offset + 3]) : 1
    return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`
}

function vertexColorStride(data: ArrayLike<number> | undefined, vertexCount: number) {
    if (!data || !data.length) return 0
    if (data.length === vertexCount * 4) return 4
    if (data.length === vertexCount * 3) return 3
    return 4
}

function worldMatrices(model: ModelAssetType) {
    const byId = new Map<string, ModelNodeType>()
    const children = new Map<string, string[]>()
    const roots: ModelNodeType[] = []
    model.nodes.forEach((node) => {
        const id = node.id || `${node.name || "node"}-${byId.size}`
        if (!node.id) node.id = id
        byId.set(id, node)
        if (!node.parent) roots.push(node)
    })
    model.nodes.forEach((node) => {
        if (!node.parent) return
        const list = children.get(node.parent) || []
        list.push(node.id || "")
        children.set(node.parent, list)
    })

    const matrices = new Map<string, number[]>()
    const walk = (node: ModelNodeType, parent?: number[]) => {
        const world = parent ? multiplyMatrix(parent, nodeMatrix(node)) : nodeMatrix(node)
        matrices.set(node.id || "", world)
        ;(children.get(node.id || "") || []).forEach((childId) => {
            const child = byId.get(childId)
            if (child) walk(child, world)
        })
    }
    roots.forEach((node) => walk(node))

    // 处理 parent 指向不存在节点的情况，避免整棵子树丢失。
    model.nodes.forEach((node) => {
        if (!matrices.has(node.id || "")) walk(node)
    })
    return matrices
}

function identityMatrix() {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

interface SkinSetType {
    joints: ArrayLike<number>
    weights: ArrayLike<number>
}

interface SkinSetupType {
    sets: SkinSetType[]
    jointMatrices: number[][]
}

/**
 * 按节点 / mesh 权重把 morph target 的增量叠加到基础属性。
 * 只有权重非零时才复制数组；静态模型不启用 morph 时没有额外分配。
 */
function morphAttributes(
    primitive: ModelPrimitiveType,
    meshWeights: number[] | undefined,
    node: ModelNodeType
) {
    const attributes = primitive.attributes
    const targets = primitive.targets || []
    if (!targets.length) return { position: attributes.POSITION, normal: attributes.NORMAL }
    const weights = node.weights && node.weights.length ? node.weights : (meshWeights || [])
    let position: number[] | Float32Array | number[] | undefined
    let normal: number[] | Float32Array | number[] | undefined
    for (let targetIndex = 0; targetIndex < targets.length; targetIndex += 1) {
        const weight = Number(weights[targetIndex]) || 0
        if (Math.abs(weight) < 1e-8) continue
        const target = targets[targetIndex]
        if (target.POSITION && target.POSITION.length) {
            if (!position) position = Array.from(attributes.POSITION)
            const source = target.POSITION
            for (let i = 0; i < position.length; i += 1) position[i] += (source[i] || 0) * weight
        }
        if (target.NORMAL && target.NORMAL.length && attributes.NORMAL) {
            if (!normal) normal = Array.from(attributes.NORMAL)
            const source = target.NORMAL
            for (let i = 0; i < normal.length; i += 1) normal[i] += (source[i] || 0) * weight
        }
    }
    return {
        position: position || attributes.POSITION,
        normal: normal || attributes.NORMAL
    }
}

/**
 * 准备一个 primitive 的关节矩阵。jointWorld * inverseBind 把
 * 网格局部坐标直接映射到世界坐标，因此蒙皮网格不再叠加 mesh 节点矩阵。
 * glTF 允许 JOINTS_0 / WEIGHTS_0 与 JOINTS_1 / WEIGHTS_1 两组，共 8 个权重。
 */
function skinSetup(
    model: ModelAssetType,
    node: ModelNodeType,
    attributes: { JOINTS_0?: ArrayLike<number>; WEIGHTS_0?: ArrayLike<number>; JOINTS_1?: ArrayLike<number>; WEIGHTS_1?: ArrayLike<number> },
    matrices: Map<string, number[]>
): SkinSetupType | null {
    if (node.skin === undefined || !model.skins || !model.skins[node.skin]) return null
    const skin = model.skins[node.skin]!
    if (!skin.joints || !skin.joints.length) return null

    const sets: SkinSetType[] = []
    for (let index = 0; index < 2; index += 1) {
        const joints = attributes[index === 0 ? "JOINTS_0" : "JOINTS_1"]
        const weights = attributes[index === 0 ? "WEIGHTS_0" : "WEIGHTS_1"]
        if (!joints || !weights) continue
        if (!joints.length || joints.length % 4 !== 0 || joints.length !== weights.length) continue
        sets.push({ joints, weights })
    }
    if (!sets.length) return null

    const jointMatrices = skin.joints.map((jointId, index) => {
        const jointWorld = matrices.get(jointId) || identityMatrix()
        const inverseBind = skin.inverseBindMatrices && skin.inverseBindMatrices[index]
        return inverseBind && inverseBind.length === 16
            ? multiplyMatrix(jointWorld, inverseBind)
            : jointWorld
    })
    return { sets, jointMatrices }
}

/** 一个顶点的所有关节权重混合矩阵；权重和为 0 时返回 null，退回节点矩阵。 */
function skinMatrixAt(skin: SkinSetupType, vertexIndex: number) {
    const offset = vertexIndex * 4
    const blended = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    let total = 0
    for (const set of skin.sets) {
        if (offset + 3 >= set.joints.length) continue
        for (let i = 0; i < 4; i += 1) {
            const weight = Number(set.weights[offset + i]) || 0
            if (weight <= 0) continue
            const jointIndex = Math.round(Number(set.joints[offset + i]))
            const matrix = skin.jointMatrices[jointIndex]
            if (!matrix) continue
            total += weight
            for (let k = 0; k < 16; k += 1) blended[k] += matrix[k] * weight
        }
    }
    if (total <= 0) return null
    for (let k = 0; k < 16; k += 1) blended[k] /= total
    return blended
}

/**
 * 把 ModelAsset 的节点和网格翻译成场景图元。
 *
 * 这是核心包唯一消费模型数据的地方；加载器只负责解析，不关心渲染。
 */
export function addModelToScene(
    scene: Scene3D,
    model: ModelAssetType,
    options: Renderer3DModelOptionsType = {}
) {
    const matrices = worldMatrices(model)
    const useTextures = options.textures !== false

    model.nodes.forEach((node, nodeIndex) => {
        if (node.mesh === undefined || node.mesh === null) return
        const mesh = model.meshes[node.mesh]
        if (!mesh) return
        const world = matrices.get(node.id || "")
        if (!world) return
        const determinantValue = determinant(world)
        const userData = {
            ...(node.extras && typeof node.extras === "object" ? node.extras : {}),
            nodeId: node.id,
            nodeName: node.name,
            mesh: node.mesh,
            node: nodeIndex
        }

        mesh.primitives.forEach((primitive, primitiveIndex) => {
            const attributes = primitive.attributes || ({} as any)
            const morphed = morphAttributes(primitive, mesh.weights, node)
            const position = morphed.position
            const normalData = morphed.normal
            if (!position || !position.length) return
            const skin = skinSetup(model, node, attributes, matrices)
            const colorData = attributes.COLOR_0
            const vertexCount = position.length / 3
            const colorStride = vertexColorStride(colorData, vertexCount)
            const materialIndex = primitive.material
            const material = materialIndex !== undefined && model.materials
                ? model.materials[materialIndex]
                : undefined
            const textureIndex = material && material.baseColorTexture !== undefined
                ? material.baseColorTexture
                : undefined
            const texture = useTextures && textureIndex !== undefined && model.textures
                ? model.textures[textureIndex]
                : null
            const textureSource = texture && texture.source ? texture.source : null
            const uvData = textureSource && attributes.TEXCOORD_0 ? attributes.TEXCOORD_0 : null
            const color = colorOf(material)
            const colorFactor = baseColorFactorOf(material)
            const opacity = opacityOf(material)
            const indices = primitive.indices && primitive.indices.length
                ? Array.from(primitive.indices)
                : Array.from({ length: position.length / 3 }, (_, i) => i)
            const mode = primitive.mode || "triangles"
            const extra = {
                ...userData,
                primitive: primitiveIndex,
                mode,
                ...(node.skin !== undefined ? { skin: node.skin } : {})
            }

            if (mode === "points") {
                indices.forEach((vertexIndex) => {
                    const p = vertexIndex * 3
                    if (p + 2 >= position.length) return
                    const matrix = (skin && skinMatrixAt(skin, vertexIndex)) || world
                    const point = transformPoint(matrix, [position[p], position[p + 1], position[p + 2]])
                    scene.addPoint({
                        x: point[0], y: point[1], z: point[2],
                        color: vertexColorOf(colorData, vertexIndex, colorStride, colorFactor) || color,
                        opacity,
                        size: 4,
                        seriesIndex: nodeIndex,
                        dataIndex: primitiveIndex,
                        userData: extra
                    })
                })
                return
            }

            if (mode === "lines") {
                for (let i = 0; i + 1 < indices.length; i += 2) {
                    const a = indices[i] * 3
                    const b = indices[i + 1] * 3
                    if (a + 2 >= position.length || b + 2 >= position.length) continue
                    const matrixA = (skin && skinMatrixAt(skin, indices[i])) || world
                    const matrixB = (skin && skinMatrixAt(skin, indices[i + 1])) || world
                    const p0 = transformPoint(matrixA, [position[a], position[a + 1], position[a + 2]])
                    const p1 = transformPoint(matrixB, [position[b], position[b + 1], position[b + 2]])
                    const colorA = vertexColorOf(colorData, indices[i], colorStride, colorFactor)
                    const colorB = vertexColorOf(colorData, indices[i + 1], colorStride, colorFactor)
                    scene.addLine({
                        points: [p0, p1],
                        color,
                        colors: colorA && colorB ? [colorA, colorB] : undefined,
                        opacity,
                        seriesIndex: nodeIndex,
                        dataIndex: primitiveIndex,
                        userData: extra
                    })
                }
                return
            }

            if (determinantValue < 0) {
                for (let i = 0; i + 2 < indices.length; i += 3) {
                    const swap = indices[i + 1]
                    indices[i + 1] = indices[i + 2]
                    indices[i + 2] = swap
                }
            }

            const vertices: number[][] = []
            const normals: number[][] = []
            const uvs: number[][] = []
            const colors: string[] = []
            for (let i = 0; i < indices.length; i += 1) {
                const vertexIndex = indices[i]
                const p = vertexIndex * 3
                if (p + 2 >= position.length) continue
                const matrix = (skin && skinMatrixAt(skin, vertexIndex)) || world
                vertices.push(transformPoint(matrix, [position[p], position[p + 1], position[p + 2]]))
                if (colorData) {
                    colors.push(vertexColorOf(colorData, vertexIndex, colorStride, colorFactor) || color)
                }
                if (normalData && normalData.length >= p + 3) {
                    normals.push(transformNormal(matrix, [
                        normalData[p], normalData[p + 1], normalData[p + 2]
                    ]))
                }
                if (uvData && uvData.length >= vertexIndex * 2 + 2) {
                    uvs.push([uvData[vertexIndex * 2], uvData[vertexIndex * 2 + 1]])
                }
            }
            if (!vertices.length || vertices.length % 3 !== 0) return

            scene.addMesh({
                vertices,
                normals: normals.length === vertices.length ? normals : undefined,
                uvs: uvData && uvs.length === vertices.length ? uvs : undefined,
                texture: uvData && uvs.length === vertices.length ? textureSource || undefined : undefined,
                colors: colors.length === vertices.length ? colors : undefined,
                color,
                opacity,
                seriesIndex: nodeIndex,
                dataIndex: primitiveIndex,
                userData: extra
            })
        })
    })
}
