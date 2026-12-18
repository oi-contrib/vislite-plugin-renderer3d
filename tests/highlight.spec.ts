// @ts-nocheck —— 用例只保证运行行为，类型检查交给 src
import { describe, expect, it } from "./support/unit"
import { resolveHighlight, highlightColor, highlightTint } from "../src/core/highlight"

/**
 * 高亮样式解析测试（纯逻辑，不需要 GL 环境）
 */
describe("高亮样式归一化", function () {

    it("false / null / 空对象都表示不做任何改变", function () {
        expect(resolveHighlight(false)).toBeNull()
        expect(resolveHighlight(null)).toBeNull()
        expect(resolveHighlight(undefined as any)).toBeNull()
        expect(resolveHighlight({})).toBeNull()
        expect(resolveHighlight({ color: null, opacity: null })).toBeNull()
    })

    it("只写 amount 时补齐默认值", function () {
        const style = resolveHighlight({ amount: 0.5 })
        if (!style) throw new Error("style missing")

        expect(style.amount).toBe(0.5)
        expect(style.toward).toBe("light")
        expect(style.grow).toBe(0)
        expect(style.size).toBe(0)
        expect(style.opacity).toBeNull()
        expect(style.color).toBeNull()
    })

    it("越界数值被夹到合法区间", function () {
        const style = resolveHighlight({ amount: 3, opacity: 2, grow: -1, size: -4 })
        if (!style) throw new Error("style missing")

        expect(style.amount).toBe(1)
        expect(style.opacity).toBe(1)
        expect(style.grow).toBe(0)
        expect(style.size).toBe(0)
    })

    it("toward 只接受 light / dark，其他值回落到 light", function () {
        const style = resolveHighlight({ amount: 0.2, toward: "up" as any })
        if (!style) throw new Error("style missing")
        expect(style.toward).toBe("light")
    })
})

describe("高亮取色与贴图系数", function () {

    it("顶点色按 amount 朝白混色，写了 color 就直接用", function () {
        const lightStyle = resolveHighlight({ amount: 0.5 })
        if (!lightStyle) throw new Error("style missing")
        expect(highlightColor("rgb(0, 0, 0)", lightStyle)).toBe("rgba(128, 128, 128, 1)")

        const directStyle = resolveHighlight({ color: "#ffd166" })
        if (!directStyle) throw new Error("style missing")
        expect(highlightColor("rgb(0, 0, 0)", directStyle)).toBe("#ffd166")
    })

    it("amount 为 0 时顶点色保持原样", function () {
        const style = resolveHighlight({ amount: 0 })
        if (!style) throw new Error("style missing")
        expect(highlightColor("rgb(12, 34, 56)", style)).toBe("rgb(12, 34, 56)")
    })

    it("贴图图元算的是乘数，朝白提亮时大于 1", function () {
        const style = resolveHighlight({ amount: 0.25 })
        if (!style) throw new Error("style missing")

        const tint = highlightTint(style)
        expect(tint.length).toBe(3)
        expect(tint[0]).toBeCloseTo(1.25, 5)
        expect(tint[1]).toBeCloseTo(1.25, 5)
        expect(tint[2]).toBeCloseTo(1.25, 5)
    })

    it("朝黑压暗时乘数小于 1", function () {
        const style = resolveHighlight({ amount: 0.25, toward: "dark" })
        if (!style) throw new Error("style missing")
        expect(highlightTint(style)[0]).toBeCloseTo(0.75, 5)
    })

    it("写了 color 时按颜色通道做滤镜，并允许轻微提亮", function () {
        const style = resolveHighlight({ color: "#ffd166" })
        if (!style) throw new Error("style missing")

        const tint = highlightTint(style)
        // 红通道保持满值，绿通道被压，蓝通道被压得最多
        expect(tint[0]).toBeGreaterThan(1)
        expect(tint[1]).toBeLessThan(tint[0])
        expect(tint[2]).toBeLessThan(tint[1])
    })
})
