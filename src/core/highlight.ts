import color from "vislite/color"
import type { Renderer3DHighlightStyleType } from "../../types/Renderer3D"

const WHITE = "rgb(255, 255, 255)"
const BLACK = "rgb(0, 0, 0)"

/**
 * 解析后的高亮样式：把"可选配置"折叠成"渲染时可直接用"的形态。
 * 用 { color, opacity, grow, size } 四个字段表达，null 表示"这一项不改"。
 */
export interface HighlightStyleType {
    /** 直接指定的高亮色；null 表示按 amount / toward 从原色算 */
    color: string | null
    /** 覆盖透明度；null 表示保持原透明度 */
    opacity: number | null
    /** 围绕图元包围盒中心放大的比例，0 表示不放大 */
    grow: number
    /** 点/线额外增加的像素，0 表示不加 */
    size: number
    /** 颜色混合方向 */
    toward: "light" | "dark"
    /** 颜色混合比例 0-1 */
    amount: number
}

function hasValue(value: unknown) {
    return value !== undefined && value !== null && value !== false
}

/**
 * 把用户传入的高亮样式规范化。
 * 空对象 / false / null 都表示"什么都不改"，返回 null，渲染时直接跳过。
 */
export function resolveHighlight(style?: Renderer3DHighlightStyleType | false | null): HighlightStyleType | null {
    if (!style || typeof style !== "object") return null

    const configured = hasValue(style.color) || hasValue(style.amount) || hasValue(style.toward) ||
        hasValue(style.opacity) || hasValue(style.grow) || hasValue(style.size)

    if (!configured) return null

    const amount = typeof style.amount === "number" ? Math.max(0, Math.min(1, style.amount)) : 0.32

    return {
        color: typeof style.color === "string" && style.color ? style.color : null,
        opacity: typeof style.opacity === "number" ? Math.max(0, Math.min(1, style.opacity)) : null,
        grow: typeof style.grow === "number" && style.grow > 0 ? style.grow : 0,
        size: typeof style.size === "number" && style.size > 0 ? style.size : 0,
        toward: style.toward === "dark" ? "dark" : "light",
        amount: amount
    }
}

/**
 * 高亮时的顶点颜色：写了 color 就用它，否则把原色朝白（或黑）混合 amount。
 * 这样深浅、艳淡的原始配色都能得到统一观感的"提亮"。
 */
export function highlightColor(value: string, style: HighlightStyleType): string {
    if (style.color) return style.color
    if (style.amount <= 0) return value

    try {
        return color.mix(value, style.toward === "dark" ? BLACK : WHITE, style.amount)
    } catch (e) {
        return value
    }
}

/**
 * 贴图图元的高亮系数：[r, g, b] 三个乘数，最终和纹理颜色相乘。
 * 贴图本身已经带颜色，再"混成某个色"会被纹理盖掉，所以这里走乘法：
 * 写了 color 就当作颜色滤镜，否则整体提亮（1 + amount）或压暗（1 - amount）。
 */
export function highlightTint(style: HighlightStyleType): number[] {
    if (style.color) {
        const rgb = color.parse(style.color)
        const result = [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255]
        // 允许带一点提亮量，避免整片贴图变暗
        const boost = 1 + Math.min(0.5, style.amount)
        return [Math.min(2, result[0] * boost), Math.min(2, result[1] * boost), Math.min(2, result[2] * boost)]
    }

    if (style.amount <= 0) return [1, 1, 1]
    const factor = style.toward === "dark" ? 1 - style.amount : 1 + style.amount
    return [factor, factor, factor]
}
