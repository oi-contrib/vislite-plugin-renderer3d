import Matrix4 from "vislite/Matrix4"

import type Renderer3DType from "../../types/Renderer3D"
import type {
    Renderer3DBoxOptionsType,
    Renderer3DPointOptionsType,
    Renderer3DLineOptionsType,
    Renderer3DMeshOptionsType,
    Renderer3DSurfaceOptionsType,
    Renderer3DGeometryOptionsType,
    Renderer3DInstancesOptionsType,
    Renderer3DInstanceType,
    Renderer3DTransformType,
    Renderer3DGroupOptionsType,
    Renderer3DGroupType,
    Scene3DPrimitiveType,
    Scene3DBoxPrimitiveType,
    Scene3DPointPrimitiveType,
    Scene3DLinePrimitiveType,
    Scene3DMeshPrimitiveType
} from "../../types/Renderer3D"
import type { GeometryDataType } from "./geometry"

const DEG = Math.PI / 180
const RAD = 180 / Math.PI

interface GroupEntryType {
    primitive: Scene3DPrimitiveType
    /** 子图元相对 group 枢轴的本地矩阵（列主序） */
    matrix: number[]
}

/** group 内部使用的变换：保留可读的 TRS，同时带上完整矩阵以表达剪切 */
type MatrixTransformType = Required<Renderer3DTransformType> & { matrix: number[] }

function scaleArray(scale?: number | number[]): number[] {
    if (scale === undefined) return [1, 1, 1]
    if (typeof scale === "number") return [scale, scale, scale]
    return [
        scale[0] === undefined ? 1 : scale[0],
        scale[1] === undefined ? 1 : scale[1],
        scale[2] === undefined ? 1 : scale[2]
    ]
}

function normalizeTransform(transform?: Renderer3DTransformType | null): Required<Renderer3DTransformType> {
    const position = transform && transform.position ? transform.position : [0, 0, 0]
    const rotation = transform && transform.rotation ? transform.rotation : [0, 0, 0]
    return {
        position: [
            position[0] || 0,
            position[1] || 0,
            position[2] || 0
        ],
        rotation: [
            rotation[0] || 0,
            rotation[1] || 0,
            rotation[2] || 0
        ],
        scale: scaleArray(transform ? transform.scale : undefined)
    }
}

function matrixOf(transform: Required<Renderer3DTransformType>): number[] {
    return new Matrix4().compose(
        transform.position,
        [transform.rotation[0] * DEG, transform.rotation[1] * DEG, transform.rotation[2] * DEG],
        scaleArray(transform.scale)
    ).value()
}

/** a × b，两个矩阵都是列主序 */
function multiplyMatrix(a: number[], b: number[]): number[] {
    return new Matrix4().multiply(a, true).multiply(b, true).value()
}

/** 用矩阵反推一套 TRS，供调试 / 兼容旧字段；真正渲染使用 matrix */
function fromMatrix(matrix: number[]): MatrixTransformType {
    const result = new Matrix4().multiply(matrix, true).decompose()
    return {
        position: result.position,
        rotation: [
            result.rotation[0] * RAD,
            result.rotation[1] * RAD,
            result.rotation[2] * RAD
        ],
        scale: result.scale,
        matrix: matrix
    }
}

/** 先应用 child，再应用 parent，返回完整矩阵 */
export function composeMatrix(parent: number[], child: number[]): number[] {
    return multiplyMatrix(parent, child)
}

/** 兼容旧接口：返回矩阵反推的 TRS（不含剪切信息） */
export function composeTransform(parent: Renderer3DTransformType, child: Renderer3DTransformType): Required<Renderer3DTransformType> {
    return fromMatrix(composeMatrix(matrixOf(normalizeTransform(parent)), matrixOf(normalizeTransform(child))))
}

/**
 * 可复用的枢轴 / 分组。
 *
 * group 的 position 就是枢轴位置，子图元用本地坐标添加；修改 group 的
 * rotation / scale 时，整组零件会绕这个枢轴一起变换。group 可以嵌套。
 */
export default class Group3D implements Renderer3DGroupType {

    private __renderer: Renderer3DType
    private __parent: Group3D | null
    private __transform: Required<Renderer3DTransformType>
    private __entries: GroupEntryType[] = []
    private __groups: Group3D[] = []
    private __destroyed: boolean = false

    constructor(renderer: Renderer3DType, options: Renderer3DGroupOptionsType = {}, parent: Group3D | null = null) {
        this.__renderer = renderer
        this.__parent = parent
        this.__transform = normalizeTransform(options)
    }

    get parent(): Renderer3DGroupType | null {
        return this.__parent as Renderer3DGroupType | null
    }

    get transform(): Required<Renderer3DTransformType> {
        return normalizeTransform(this.__transform)
    }

    get children(): Scene3DPrimitiveType[] {
        return this.__entries.map(function (entry) { return entry.primitive })
    }

    private __assertAlive() {
        if (this.__destroyed) {
            throw new Error("Renderer3DGroup: this group has been destroyed.")
        }
    }

    private __worldMatrix(): number[] {
        const local = matrixOf(this.__transform)
        if (!this.__parent) return local
        return multiplyMatrix(this.__parent.__worldMatrix(), local)
    }

    private __apply(primitive: Scene3DPrimitiveType, matrix: number[]) {
        const patch: any = { transform: fromMatrix(matrix) }
        if (primitive.kind === "box" || primitive.kind === "point") {
            // x / y / z 已经并进 transform，不清零会重复位移。
            patch.x = 0
            patch.y = 0
            patch.z = 0
        }
        this.__renderer.update(primitive, patch)
    }

    private __refresh() {
        if (this.__destroyed) return

        const world = this.__worldMatrix()

        for (let i = this.__entries.length - 1; i >= 0; i--) {
            const entry = this.__entries[i]
            if (this.__renderer.scene.primitives.indexOf(entry.primitive) < 0) {
                this.__entries.splice(i, 1)
                continue
            }
            this.__apply(entry.primitive, multiplyMatrix(world, entry.matrix))
        }

        for (let i = 0; i < this.__groups.length; i++) {
            this.__groups[i].__refresh()
        }
    }

    setTransform(transform: Renderer3DTransformType) {
        this.__assertAlive()
        const normalized = normalizeTransform(transform)
        if (transform.position) this.__transform.position = normalized.position
        if (transform.rotation) this.__transform.rotation = normalized.rotation
        if (transform.scale !== undefined) this.__transform.scale = normalized.scale
        this.__refresh()
        return this
    }

    setPosition(position: number[]) {
        return this.setTransform({ position: position })
    }

    setRotation(rotation: number[]) {
        return this.setTransform({ rotation: rotation })
    }

    setScale(scale: number | number[]) {
        return this.setTransform({ scale: scale })
    }

    addBox(options: Renderer3DBoxOptionsType) {
        this.__assertAlive()
        this.__renderer.addBox(options)
        const primitive = this.__renderer.lastPrimitive as Scene3DBoxPrimitiveType
        const local = normalizeTransform(options.transform)
        const center = [options.x || 0, options.y || 0, options.z || 0]
        // 原图元是 L ∘ T(center)；把 center 并进平移后再挂 group。
        const base = multiplyMatrix(matrixOf(local), matrixOf(normalizeTransform({ position: center })))
        this.__entries.push({ primitive: primitive, matrix: base })
        this.__apply(primitive, multiplyMatrix(this.__worldMatrix(), base))
        return primitive
    }

    addPoint(options: Renderer3DPointOptionsType) {
        this.__assertAlive()
        this.__renderer.addPoint(options)
        const primitive = this.__renderer.lastPrimitive as Scene3DPointPrimitiveType
        const local = normalizeTransform(options.transform)
        const center = [options.x || 0, options.y || 0, options.z || 0]
        const base = multiplyMatrix(matrixOf(local), matrixOf(normalizeTransform({ position: center })))
        this.__entries.push({ primitive: primitive, matrix: base })
        this.__apply(primitive, multiplyMatrix(this.__worldMatrix(), base))
        return primitive
    }

    addLine(options: Renderer3DLineOptionsType) {
        return this.__addWithMatrix<Scene3DLinePrimitiveType>(function (group: Group3D) {
            group.__renderer.addLine(options)
        }, matrixOf(normalizeTransform(options.transform)))
    }

    addMesh(options: Renderer3DMeshOptionsType) {
        return this.__addWithMatrix<Scene3DMeshPrimitiveType>(function (group: Group3D) {
            group.__renderer.addMesh(options)
        }, matrixOf(normalizeTransform(options.transform)))
    }

    addSurface(options: Renderer3DSurfaceOptionsType) {
        return this.__addWithMatrix<Scene3DMeshPrimitiveType>(function (group: Group3D) {
            group.__renderer.addSurface(options)
        }, matrixOf(normalizeTransform(options.transform)))
    }

    /** 几何的分组变换在顶点之外，不会二次烘焙 */
    addGeometry(source: GeometryDataType, options: Renderer3DGeometryOptionsType = {}) {
        this.__assertAlive()
        this.__renderer.addGeometry(source, options)
        const primitive = this.__renderer.lastPrimitive as Scene3DMeshPrimitiveType
        this.__entries.push({ primitive: primitive, matrix: matrixOf(normalizeTransform()) })
        this.__apply(primitive, this.__worldMatrix())
        return primitive
    }

    /** 实例的本地 transform 先烘焙，group 变换再走图元 transform */
    addInstances(source: GeometryDataType, instances: Renderer3DInstanceType[], options: Renderer3DInstancesOptionsType = {}) {
        this.__assertAlive()
        this.__renderer.addInstances(source, instances, options)
        const primitive = this.__renderer.lastPrimitive as Scene3DMeshPrimitiveType
        this.__entries.push({ primitive: primitive, matrix: matrixOf(normalizeTransform()) })
        this.__apply(primitive, this.__worldMatrix())
        return primitive
    }

    private __addWithMatrix<T extends Scene3DPrimitiveType>(add: (group: Group3D) => void, matrix: number[]): T {
        this.__assertAlive()
        add(this)
        const primitive = this.__renderer.lastPrimitive as T
        this.__entries.push({ primitive: primitive, matrix: matrix })
        this.__apply(primitive, multiplyMatrix(this.__worldMatrix(), matrix))
        return primitive
    }

    addGroup(options: Renderer3DGroupOptionsType = {}) {
        this.__assertAlive()
        const group = new Group3D(this.__renderer, options, this)
        this.__groups.push(group)
        group.__refresh()
        return group
    }

    remove(primitive: Scene3DPrimitiveType) {
        this.__assertAlive()
        for (let i = 0; i < this.__entries.length; i++) {
            if (this.__entries[i].primitive === primitive) {
                this.__entries.splice(i, 1)
                this.__renderer.remove(primitive)
                break
            }
        }
        return this
    }

    clear() {
        if (this.__destroyed) return this
        for (let i = 0; i < this.__entries.length; i++) {
            this.__renderer.remove(this.__entries[i].primitive)
        }
        this.__entries = []

        // destroy() 会把自己从 __groups 摘掉，用 while 避免边删边遍历漏项。
        while (this.__groups.length > 0) {
            this.__groups[0].destroy()
        }
        return this
    }

    destroy() {
        if (this.__destroyed) return this
        this.clear()
        if (this.__parent) {
            const index = this.__parent.__groups.indexOf(this)
            if (index >= 0) this.__parent.__groups.splice(index, 1)
        }
        this.__parent = null
        this.__destroyed = true
        return this
    }
}
