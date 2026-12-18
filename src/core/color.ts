import color from "vislite/color"

/**
 * 颜色解析：支持 #rgb / #rgba / #rrggbb / #rrggbbaa / rgb() / rgba() / 少量常用关键字
 * 返回 [r, g, b, a]，分量范围 0-255；解析失败回退黑色。
 *
 * 具体解析规则下沉到 vislite/color，渲染器只保留 0-255 的数组口径，
 * 这样 2D 图形库、3D 渲染器可以共用同一套颜色语义。
 */
export default function parseColor(value: string): number[] {
    return color.parse(value)
}


/**
 * 按系数调整颜色明暗，返回 rgb() 字符串
 */
export function shadeColor(value: string, factor: number): string {
    return color.shade(value, factor)
}

export { color }
