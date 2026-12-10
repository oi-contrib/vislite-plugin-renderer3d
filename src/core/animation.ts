/*!
 * glTF 节点动画控制器：在 CPU 侧重算节点 TRS，再复用 model.ts 的图元构建。
 *
 * 处理节点 translation / rotation / scale / weights（含 CUBICSPLINE 切线）；带 JOINTS_0 / WEIGHTS_0 与 JOINTS_1 / WEIGHTS_1 的蒙皮网格会在每帧按关节姿态烘焙，morph target 按节点权重逐帧混合。
 * 每帧重建模型图元，适合文档级场景；超大模型建议后续切换到 GPU 骨骼。
 */

import Scene3D from "./scene"
import { addModelToScene } from "./model"

import type {
    ModelAnimationChannelType,
    ModelAnimationType,
    ModelAssetType,
    ModelNodeType
} from "../../types/ModelAsset"
import type { Renderer3DModelOptionsType } from "../../types/Renderer3D"

const EPS = 1e-6
const ANIMATION_OWNER = Symbol("renderer3d.animationOwner")

function cloneNodes(nodes: ModelNodeType[]) {
    return nodes.map((node) => ({
        ...node,
        translation: node.translation ? node.translation.slice() : undefined,
        rotation: node.rotation ? node.rotation.slice() : undefined,
        scale: node.scale ? node.scale.slice() : undefined,
        matrix: node.matrix ? node.matrix.slice() : undefined,
        weights: node.weights ? node.weights.slice() : undefined
    }))
}

function resetNode(node: ModelNodeType, base?: ModelNodeType) {
    if (!base) return
    node.translation = base.translation ? base.translation.slice() : undefined
    node.rotation = base.rotation ? base.rotation.slice() : undefined
    node.scale = base.scale ? base.scale.slice() : undefined
    node.matrix = base.matrix ? base.matrix.slice() : undefined
    node.weights = base.weights ? base.weights.slice() : undefined
}

function lerp(a: number, b: number, t: number) {
    return a + (b - a) * t
}

function slerp(a: number[], b: number[], t: number) {
    let ax = a[0], ay = a[1], az = a[2], aw = a[3]
    let bx = b[0], by = b[1], bz = b[2], bw = b[3]
    let dot = ax * bx + ay * by + az * bz + aw * bw
    if (dot < 0) {
        dot = -dot
        bx = -bx; by = -by; bz = -bz; bw = -bw
    }
    if (dot > 0.9995) {
        const x = lerp(ax, bx, t), y = lerp(ay, by, t), z = lerp(az, bz, t), w = lerp(aw, bw, t)
        const length = Math.hypot(x, y, z, w) || 1
        return [x / length, y / length, z / length, w / length]
    }

    const angle = Math.acos(Math.max(-1, Math.min(1, dot)))
    const sin = Math.sin(angle)
    const wa = Math.sin((1 - t) * angle) / sin
    const wb = Math.sin(t * angle) / sin
    return [ax * wa + bx * wb, ay * wa + by * wb, az * wa + bz * wb, aw * wa + bw * wb]
}

function channelComponents(channel: ModelAnimationChannelType) {
    if (channel.path === "rotation") return 4
    if (channel.path === "weights") {
        const keyCount = channel.input.length || 0
        if (!keyCount) return 0
        const valuesPerKey = channel.output.length / keyCount
        return channel.interpolation === "CUBICSPLINE" ? valuesPerKey / 3 : valuesPerKey
    }
    return 3
}

function valueAt(channel: ModelAnimationChannelType, index: number, cubic: boolean) {
    const components = channelComponents(channel)
    const stride = cubic ? components * 3 : components
    const offset = index * stride + (cubic ? components : 0)
    return channel.output.slice(offset, offset + components)
}

function tangentAt(channel: ModelAnimationChannelType, index: number, outgoing: boolean) {
    const components = channelComponents(channel)
    const stride = components * 3
    const offset = index * stride + (outgoing ? components * 2 : 0)
    return channel.output.slice(offset, offset + components)
}

function cubicValue(a: number[], b: number[], tangentA: number[], tangentB: number[], ratio: number, delta: number) {
    const t2 = ratio * ratio
    const t3 = t2 * ratio
    const h00 = 2 * t3 - 3 * t2 + 1
    const h10 = t3 - 2 * t2 + ratio
    const h01 = -2 * t3 + 3 * t2
    const h11 = t3 - t2
    const out: number[] = []
    for (let i = 0; i < a.length; i += 1) {
        const p0 = a[i] === undefined ? 0 : a[i]
        const p1 = b[i] === undefined ? 0 : b[i]
        const m0 = (tangentA[i] === undefined ? 0 : tangentA[i]) * delta
        const m1 = (tangentB[i] === undefined ? 0 : tangentB[i]) * delta
        out.push(h00 * p0 + h10 * m0 + h01 * p1 + h11 * m1)
    }
    return out
}

function sampleChannel(channel: ModelAnimationChannelType, time: number) {
    const components = channelComponents(channel)
    const cubic = channel.interpolation === "CUBICSPLINE"
    const stride = cubic ? components * 3 : components
    const keyCount = Math.floor(channel.output.length / stride)
    const times = channel.input
    if (!keyCount || !times.length) return null

    if (time <= times[0] || keyCount === 1) return valueAt(channel, 0, cubic)
    const last = Math.min(keyCount - 1, times.length - 1)
    if (time >= times[last]) return valueAt(channel, last, cubic)

    let index = 0
    while (index < last && time >= times[index + 1]) index += 1
    const t0 = times[index]
    const t1 = times[index + 1]
    const ratio = t1 - t0 > EPS ? (time - t0) / (t1 - t0) : 0
    const clamped = Math.max(0, Math.min(1, ratio))
    const a = valueAt(channel, index, cubic)
    const b = valueAt(channel, index + 1, cubic)
    if (!a || !b) return null

    if (channel.interpolation === "STEP") return a
    if (cubic) {
        const value = cubicValue(a, b, tangentAt(channel, index, true), tangentAt(channel, index + 1, false), clamped, t1 - t0)
        if (channel.path === "rotation" && value.length >= 4) {
            const length = Math.hypot(value[0], value[1], value[2], value[3]) || 1
            return [value[0] / length, value[1] / length, value[2] / length, value[3] / length]
        }
        return value
    }
    if (channel.path === "rotation" && a.length >= 4 && b.length >= 4) {
        return slerp(a, b, clamped)
    }

    const out: number[] = []
    for (let i = 0; i < components; i += 1) {
        out.push(lerp(a[i] === undefined ? 0 : a[i], b[i] === undefined ? 0 : b[i], clamped))
    }
    return out
}

/**
 * 一个 ModelAsset 的可播放实例。控制器自己维护节点副本与场景图元，
 * 每次 update/seek 只替换自己加入的那一段 primitives，不碰业务自己画的其它图元。
 */
export default class ModelAnimationController {

    private __scene: Scene3D
    private __asset: ModelAssetType
    private __baseNodes: ModelNodeType[]
    private __baseById: Map<string, ModelNodeType> = new Map()
    private __nodes: ModelNodeType[]
    private __nodeById: Map<string, ModelNodeType>
    private __options: Renderer3DModelOptionsType
    private __animations: ModelAnimationType[]
    private __clipIndex: number = 0
    private __time: number = 0
    private __playing: boolean = false
    private __start: number = 0
    private __count: number = 0

    private __rangeStart() {
        const current = this.__scene.primitives.findIndex((primitive: any) => primitive && primitive[ANIMATION_OWNER] === this)
        return current >= 0 ? current : Math.min(this.__start, this.__scene.primitives.length)
    }

    private __rangeCount() {
        return this.__scene.primitives.reduce((count, primitive: any) => count + (primitive && primitive[ANIMATION_OWNER] === this ? 1 : 0), 0)
    }

    constructor(scene: Scene3D, asset: ModelAssetType, options: Renderer3DModelOptionsType = {}) {
        this.__scene = scene
        this.__asset = asset
        this.__options = { textures: options.textures !== false }
        this.__baseNodes = cloneNodes(asset.nodes)
        for (const node of this.__baseNodes) {
            if (node.id) this.__baseById.set(node.id, node)
        }
        this.__nodes = cloneNodes(asset.nodes)
        this.__nodeById = new Map()
        for (const node of this.__nodes) {
            if (node.id) this.__nodeById.set(node.id, node)
        }
        this.__animations = (asset.animations || []).filter((clip) => clip && clip.channels && clip.channels.length)
        this.__start = scene.primitives.length
        this.__rebuild()
    }

    get clips() {
        return this.__animations.map((clip, index) => clip.name || `动画 ${index + 1}`)
    }

    get clipName() {
        const clip = this.__animations[this.__clipIndex]
        return clip ? clip.name || `动画 ${this.__clipIndex + 1}` : ""
    }

    get duration() {
        let max = 0
        const clip = this.__animations[this.__clipIndex]
        if (!clip) return 0
        // 编辑器允许剪辑时长独立于最后一个关键帧，便于在空尾段继续插帧。
        const declared = Number(clip.duration) || 0
        if (declared > max) max = declared
        for (const channel of clip.channels) {
            const last = channel.input.length ? channel.input[channel.input.length - 1] : 0
            if (last > max) max = last
        }
        return max
    }

    get currentTime() {
        return this.__time
    }

    get playing() {
        return this.__playing
    }

    play() {
        this.__playing = true
        return this
    }

    pause() {
        this.__playing = false
        return this
    }

    seek(seconds: number) {
        this.__time = Math.max(0, Number(seconds) || 0)
        this.__apply()
        return this
    }

    update(deltaSeconds: number) {
        if (!this.__playing) return this
        const duration = this.duration
        if (!duration) return this
        this.__time += Math.max(0, Number(deltaSeconds) || 0)
        if (this.__time > duration) this.__time = this.__time % duration
        this.__apply()
        return this
    }

    selectClip(nameOrIndex: string | number) {
        let index = -1
        if (typeof nameOrIndex === "number") index = nameOrIndex
        else index = this.__animations.findIndex((clip, i) => (clip.name || `动画 ${i + 1}`) === nameOrIndex)
        if (index < 0 || index >= this.__animations.length) return this
        this.__clipIndex = index
        this.__time = 0
        this.__apply()
        return this
    }

    dispose() {
        const start = this.__rangeStart()
        const count = this.__rangeCount() || this.__count
        this.__scene.primitives.splice(start, count)
        this.__count = 0
        this.__playing = false
        return this
    }

    private __apply() {
        const clip = this.__animations[this.__clipIndex]
        if (!clip) return
        const duration = this.duration
        const time = duration > 0 ? Math.min(this.__time, duration) : 0

        for (const node of this.__nodes) {
            resetNode(node, this.__baseById.get(node.id || ""))
        }

        for (const channel of clip.channels) {
            const node = this.__nodeById.get(channel.node)
            if (!node) continue
            const value = sampleChannel(channel, time)
            if (!value) continue
            node.matrix = undefined
            if (channel.path === "rotation") {
                const length = Math.hypot(value[0], value[1], value[2], value[3]) || 1
                node.rotation = [value[0] / length, value[1] / length, value[2] / length, value[3] / length]
            } else if (channel.path === "translation") {
                node.translation = value
            } else if (channel.path === "scale") {
                node.scale = value
            } else if (channel.path === "weights") {
                node.weights = value
            }
        }

        this.__rebuild()
    }

    private __rebuild() {
        const temp = new Scene3D()
        addModelToScene(temp, { ...this.__asset, nodes: this.__nodes }, this.__options)
        const next = temp.primitives as any[]
        for (const primitive of next) primitive[ANIMATION_OWNER] = this
        const start = this.__rangeStart()
        this.__scene.primitives.splice(start, this.__rangeCount() || this.__count, ...next)
        this.__start = start
        this.__count = next.length
    }
}
