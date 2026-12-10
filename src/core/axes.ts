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
    return String(rounded)
}

function line(points: number[][], color: string): Renderer3DLineOptionsType {
    return { points: points, color: color, userData: { __axes: true } }
}

/**
 * 坐标轴只生成折线，文字交给 DOM overlay。
 * 这样文字始终是清晰的 2D 文本，缩放时也不用重建纹理。
 */
export function buildAxes(options: Renderer3DAxesOptionsType = {}): AxesBuild {
    const x = normalizeAxis(options.x)
    const y = normalizeAxis(options.y)
    const z = normalizeAxis(options.z)

    const color = options.color || "#8b98ab"
    const gridColor = options.gridColor || "rgba(148, 163, 184, 0.22)"
    const showGrid = options.showGrid !== false
    const showTicks = options.showTicks !== false
    const showLabels = options.showLabels !== false

    const lines: Renderer3DLineOptionsType[] = []
    const labels: AxesLabel[] = []
    const tickSize = 0.035

    // 三条主轴从同一起点出发；网格铺在 Y 最小值平面。
    lines.push(line([[x.min, y.min, z.min], [x.max, y.min, z.min]], color))
    lines.push(line([[x.min, y.min, z.min], [x.min, y.max, z.min]], color))
    lines.push(line([[x.min, y.min, z.min], [x.min, y.min, z.max]], color))

    if (showGrid) {
        for (let i = 1; i < x.ticks.length - 1; i++) {
            lines.push(line([[x.ticks[i], y.min, z.min], [x.ticks[i], y.min, z.max]], gridColor))
        }
        for (let i = 1; i < z.ticks.length - 1; i++) {
            lines.push(line([[x.min, y.min, z.ticks[i]], [x.max, y.min, z.ticks[i]]], gridColor))
        }
    }

    for (let i = 0; i < x.ticks.length; i++) {
        const tick = x.ticks[i]
        if (showTicks) {
            lines.push(line([[tick, y.min, z.min], [tick, y.min + tickSize, z.min]], color))
        }
        if (showLabels && x.showLabels) {
            labels.push({
                key: "x-" + i,
                text: formatTick(x, tick),
                position: [tick, y.min - 0.075, z.min],
                kind: "tick"
            })
        }
    }

    for (let i = 0; i < y.ticks.length; i++) {
        const tick = y.ticks[i]
        if (showTicks) {
            lines.push(line([[x.min, tick, z.min], [x.min + tickSize, tick, z.min]], color))
        }
        if (showLabels && y.showLabels) {
            labels.push({
                key: "y-" + i,
                text: formatTick(y, tick),
                position: [x.min - 0.075, tick, z.min],
                kind: "tick"
            })
        }
    }

    for (let i = 0; i < z.ticks.length; i++) {
        const tick = z.ticks[i]
        if (showTicks) {
            lines.push(line([[x.min, y.min, tick], [x.min + tickSize, y.min, tick]], color))
        }
        if (showLabels && z.showLabels) {
            labels.push({
                key: "z-" + i,
                text: formatTick(z, tick),
                position: [x.min - 0.075, y.min, tick],
                kind: "tick"
            })
        }
    }

    if (showLabels) {
        // 轴名放在最后一个刻度之外，避免和 max 刻度文字叠在一起。
        const padX = Math.max(0.3, (x.max - x.min) * 0.12)
        const padY = Math.max(0.25, (y.max - y.min) * 0.08)
        const padZ = Math.max(0.25, (z.max - z.min) * 0.08)

        if (x.label) labels.push({ key: "x-name", text: x.label, position: [x.max + padX, y.min, z.min], kind: "name" })
        if (y.label) labels.push({ key: "y-name", text: y.label, position: [x.min - padY * 1.2, y.max + padY * 1.4, z.min], kind: "name" })
        if (z.label) labels.push({ key: "z-name", text: z.label, position: [x.min - padZ, y.min, z.max], kind: "name" })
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
