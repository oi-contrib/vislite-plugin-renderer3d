const COLOR_NAMES: { [name: string]: string } = {
    black: "#000000",
    white: "#ffffff",
    red: "#ff0000",
    green: "#008000",
    blue: "#0000ff",
    yellow: "#ffff00",
    orange: "#ffa500",
    gray: "#808080",
    grey: "#808080"
}

function clamp(value: number) {
    if (value < 0) return 0
    if (value > 255) return 255
    return Math.round(value)
}

/**
 * 颜色解析：支持 #rgb / #rgba / #rrggbb / #rrggbbaa / rgb() / rgba() / 少量常用关键字
 * 返回 [r, g, b, a]，分量范围 0-255；解析失败回退黑色。
 */
export default function parseColor(color: string): number[] {
    if (!color) return [0, 0, 0, 255]

    let value = String(color).trim().toLowerCase()

    if (COLOR_NAMES[value]) value = COLOR_NAMES[value]

    if (value.charAt(0) === "#") {
        const hex = value.slice(1)

        const parse = function (value: string) {
            const result = parseInt(value, 16)
            return isNaN(result) ? 0 : result
        }

        if (hex.length === 3 || hex.length === 4) {
            const r = parse(hex.charAt(0) + hex.charAt(0))
            const g = parse(hex.charAt(1) + hex.charAt(1))
            const b = parse(hex.charAt(2) + hex.charAt(2))
            if (isNaN(r) || isNaN(g) || isNaN(b)) return [0, 0, 0, 255]
            const a = hex.length === 4
                ? parse(hex.charAt(3) + hex.charAt(3))
                : 255
            return [r, g, b, a]
        }

        if (hex.length === 6 || hex.length === 8) {
            const r = parse(hex.slice(0, 2))
            const g = parse(hex.slice(2, 4))
            const b = parse(hex.slice(4, 6))
            if (isNaN(r) || isNaN(g) || isNaN(b)) return [0, 0, 0, 255]
            const a = hex.length === 8
                ? parse(hex.slice(6, 8))
                : 255
            return [r, g, b, a]
        }

        return [0, 0, 0, 255]
    }

    const match = value.match(/^rgba?\(([^)]+)\)$/)
    if (match) {
        const parts = match[1].split(",")
        if (parts.length >= 3) {
            const alpha = parts.length >= 4
                ? clamp(parseFloat(parts[3]) * 255)
                : 255
            return [
                clamp(parseFloat(parts[0])),
                clamp(parseFloat(parts[1])),
                clamp(parseFloat(parts[2])),
                alpha
            ]
        }
    }

    return [0, 0, 0, 255]
}


/**
 * 按系数调整颜色明暗，返回 rgb() 字符串
 */
export function shadeColor(color: string, factor: number): string {
    const rgb = parseColor(color)

    return "rgb(" +
        Math.max(0, Math.min(255, Math.round(rgb[0] * factor))) + "," +
        Math.max(0, Math.min(255, Math.round(rgb[1] * factor))) + "," +
        Math.max(0, Math.min(255, Math.round(rgb[2] * factor))) +
        ")"
}
