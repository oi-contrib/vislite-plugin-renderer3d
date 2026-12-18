import type {
    Renderer3DAxesOptionsType,
    Renderer3DAxisOptionsType,
    Renderer3DLineOptionsType
} from "../../types/Renderer3D"

export interface AxesLabel {
    key: string
    text: string
    position: number[]
    /** axis-name 用更亮的颜色，tick 用小号字。 */
    kind: "name" | "tick"
    /** 原点标签不被模型遮挡，保证 (0,0,0) 始终可读。 */
    origin?: boolean
}

export interface AxesBuild {
    lines: Renderer3DLineOptionsType[]
    labels: AxesLabel[]
    range: {
        x: [number, number]
        y: [number, number]
        z: [number, number]
    }
}

interface NormalizedAxis {
    min: number
    max: number
    ticks: number[]
    label?: string
    showLabels: boolean
    formatter?: (value: number) => string
}

function normalizeAxis(axis: Renderer3DAxisOptionsType = {}): NormalizedAxis {
    let min = axis.min === undefined ? -1 : axis.min
    let max = axis.max === undefined ? 1 : axis.max

    if (min > max) {
        const temp = min
        min = max
        max = temp
    }
    if (min === max) max = min + 1

    let ticks: number[]
    if (Array.isArray(axis.ticks)) {
        ticks = axis.ticks.slice()
    } else {
        const count = Math.max(2, Math.floor(axis.ticks === undefined ? 5 : axis.ticks))
        ticks = []
        for (let i = 0; i < count; i++) {
            ticks.push(min + (max - min) * i / (count - 1))
        }
    }

    return {
        min: min,
        max: max,
        ticks: ticks,
        label: axis.label,
        showLabels: axis.showLabels !== false,
        formatter: axis.formatter
    }
}

function formatTick(axis: NormalizedAxis, value: number) {
    if (axis.formatter) return axis.formatter(value)
    const rounded = Math.round(value * 100) / 100
    return String(Object.is(rounded, -0) ? 0 : rounded)
}

function line(points: number[][], color: string): Renderer3DLineOptionsType {
    return { points: points, color: color, userData: { __axes: true } }
}

function resolveOrigin(
    value: Renderer3DAxesOptionsType["origin"],
    x: NormalizedAxis,
    y: NormalizedAxis,
    z: NormalizedAxis
): [number, number, number] {
    if (value === "min") return [x.min, y.min, z.min]
    if (Array.isArray(value) && value.length >= 3 &&
        Number.isFinite(value[0]) && Number.isFinite(value[1]) && Number.isFinite(value[2])) {
        return [value[0], value[1], value[2]]
    }
    // 默认使用真正的坐标原点，三条主轴在 (0,0,0) 相交。
    return [0, 0, 0]
}

/**
 * 坐标轴只生成折线，文字交给 DOM overlay。
 * 这样文字始终是清晰的 2D 文本，缩放时也不用重建纹理。
 */
export function buildAxes(options: Renderer3DAxesOptionsType = {}): AxesBuild {
    const x = normalizeAxis(options.x)
    const y = normalizeAxis(options.y)
    const z = normalizeAxis(options.z)
    const origin = resolveOrigin(options.origin, x, y, z)
    const [ox, oy, oz] = origin

    const color = options.color || "#8b98ab"
    const gridColor = options.gridColor || "rgba(148, 163, 184, 0.22)"
    const showGrid = options.showGrid !== false
    const showTicks = options.showTicks !== false
    const showLabels = options.showLabels !== false

    const lines: Renderer3DLineOptionsType[] = []
    const labels: AxesLabel[] = []
    const tickSize = 0.035
    const isZero = (value: number) => Math.abs(value) < 1e-9
    const zeroOrigin = isZero(ox) && isZero(oy) && isZero(oz)

    // 网格铺在原点所在的 X/Z 平面；三条主轴从同一个 origin 出发。
    if (showGrid) {
        for (let i = 1; i < x.ticks.length - 1; i++) {
            if (isZero(x.ticks[i])) continue
            lines.push(line([[x.ticks[i], oy, z.min], [x.ticks[i], oy, z.max]], gridColor))
        }
        for (let i = 1; i < z.ticks.length - 1; i++) {
            if (isZero(z.ticks[i])) continue
            lines.push(line([[x.min, oy, z.ticks[i]], [x.max, oy, z.ticks[i]]], gridColor))
        }
    }

    lines.push(line([[x.min, oy, oz], [x.max, oy, oz]], color))
    lines.push(line([[ox, y.min, oz], [ox, y.max, oz]], color))
    lines.push(line([[ox, oy, z.min], [ox, oy, z.max]], color))

    // 原点在 (0,0,0) 时，三个轴的 0 刻度会投影到同一点，只保留一个“0”，避免文字叠三遍。
    let originLabelDrawn = false

    for (let i = 0; i < x.ticks.length; i++) {
        const tick = x.ticks[i]
        if (showTicks) {
            lines.push(line([[tick, oy, oz], [tick, oy + tickSize, oz]], color))
        }
        if (showLabels && x.showLabels && !(zeroOrigin && isZero(tick) && originLabelDrawn)) {
            labels.push({
                key: "x-" + i,
                text: formatTick(x, tick),
                position: [tick, oy - 0.075, oz],
                kind: "tick",
                origin: zeroOrigin && isZero(tick)
            })
            if (zeroOrigin && isZero(tick)) originLabelDrawn = true
        }
    }

    for (let i = 0; i < y.ticks.length; i++) {
        const tick = y.ticks[i]
        if (showTicks) {
            lines.push(line([[ox, tick, oz], [ox + tickSize, tick, oz]], color))
        }
        if (showLabels && y.showLabels && !(zeroOrigin && isZero(tick) && originLabelDrawn)) {
            labels.push({
                key: "y-" + i,
                text: formatTick(y, tick),
                position: [ox - 0.075, tick, oz],
                kind: "tick",
                origin: zeroOrigin && isZero(tick)
            })
            if (zeroOrigin && isZero(tick)) originLabelDrawn = true
        }
    }

    for (let i = 0; i < z.ticks.length; i++) {
        const tick = z.ticks[i]
        if (showTicks) {
            lines.push(line([[ox, oy, tick], [ox + tickSize, oy, tick]], color))
        }
        if (showLabels && z.showLabels && !(zeroOrigin && isZero(tick) && originLabelDrawn)) {
            labels.push({
                key: "z-" + i,
                text: formatTick(z, tick),
                position: [ox - 0.075, oy, tick],
                kind: "tick",
                origin: zeroOrigin && isZero(tick)
            })
            if (zeroOrigin && isZero(tick)) originLabelDrawn = true
        }
    }

    if (showLabels) {
        // 轴名放在最后一个刻度之外，避免和 max 刻度文字叠在一起。
        const padX = Math.max(0.3, (x.max - x.min) * 0.12)
        const padY = Math.max(0.25, (y.max - y.min) * 0.08)
        const padZ = Math.max(0.25, (z.max - z.min) * 0.08)

        if (x.label) labels.push({ key: "x-name", text: x.label, position: [x.max + padX, oy, oz], kind: "name" })
        if (y.label) labels.push({ key: "y-name", text: y.label, position: [ox - padY * 1.2, y.max + padY * 1.4, oz], kind: "name" })
        if (z.label) labels.push({ key: "z-name", text: z.label, position: [ox - padZ, oy, z.max + padZ], kind: "name" })
    }

    return {
        lines: lines,
        labels: labels,
        range: {
            x: [x.min, x.max],
            y: [y.min, y.max],
            z: [z.min, z.max]
        }
    }
}
