import { Unit } from "@oipage/testjs"

/**
 * 浏览器端用例运行器：结果面板、统计和逐条渲染都交给 @oipage/testjs（Unit.web）。
 *
 * 这里多包一层，只补两件 testjs 目前做不到的事：
 * 1. testjs 的 it() 是同步执行，async 用例必须先 await 完成，再把成功/失败回填给它，
 *    否则 await 之后的断言失败会变成没人捕获的 Promise 异常；
 * 2. testjs 自带断言较少，这里补上 toHaveLength / toBeCloseTo / toBeInstanceOf / toThrow。
 */

type TestCase = {
    name: string
    run: () => void | Promise<void>
}

type TestSuite = {
    name: string
    cases: TestCase[]
}

const unit = Unit.web()

const suites: TestSuite[] = []
let current: TestSuite | null = null

export function describe(name: string, fn: () => void) {
    const suite: TestSuite = { name: name, cases: [] }
    suites.push(suite)

    const parent = current
    current = suite
    try {
        fn()
    } finally {
        current = parent
    }
}

export function it(name: string, fn: () => void | Promise<void>) {
    if (!current) throw new Error("it() 必须写在 describe() 里面")
    current.cases.push({ name: name, run: fn })
}

export function expect(value: any): any {
    return enhance(unit.expect(value))
}

export async function run() {
    const stats = { suites: 0, cases: 0, failed: 0 }

    for (let i = 0; i < suites.length; i++) {
        const suite = suites[i]
        stats.suites++

        // 空套件只为先渲染分组标题，用例本身逐条交给 testjs 统计
        unit.describe(suite.name, () => { })

        for (let j = 0; j < suite.cases.length; j++) {
            const item = suite.cases[j]
            stats.cases++

            let error: Error | null = null
            try {
                await item.run()
            } catch (e) {
                error = e instanceof Error ? e : new Error(String(e))
            }
            if (error) stats.failed++

            unit.it(item.name, () => {
                if (error) throw error
            })
        }
    }

    return stats
}

/* ---------------- 补充断言 ---------------- */

function enhance(matcher: any) {
    attach(matcher)
    if (matcher.not) attach(matcher.not)
    return matcher
}

function attach(matcher: any) {
    matcher.toHaveLength = function (length: number) {
        const actual = this.value == null ? undefined : this.value.length
        check(this, actual === length, `Expected length ${length} but got ${actual}`)
    }

    matcher.toBeCloseTo = function (value: number, digits?: number) {
        const precision = digits === undefined ? 2 : digits
        check(this, isClose(this.value, value, precision),
            `Expected ${this.value} to be close to ${value} (${precision} digits)`)
    }

    matcher.toBeInstanceOf = function (ctor: any) {
        check(this, typeof this.value === "object" && this.value instanceof ctor,
            `Expected value to be an instance of ${ctor && ctor.name}`)
    }

    matcher.toThrow = function (expected?: string | RegExp) {
        if (typeof this.value !== "function") {
            throw new Error("toThrow 只能用于 expect(函数)")
        }

        let error: any = null
        try {
            this.value()
        } catch (e) {
            error = e
        }

        const threw = error !== null
        const matched = threw
            && (expected === undefined
                || (typeof expected === "string" && messageOf(error).indexOf(expected) > -1)
                || (expected instanceof RegExp && expected.test(messageOf(error))))

        check(this, matched, threw
            ? `Expected thrown error ${JSON.stringify(messageOf(error))} to match ${expected}`
            : "Expected function to throw")
    }
}

function check(matcher: any, passed: boolean, message: string) {
    const ok = matcher.isNot ? !passed : passed
    if (!ok) throw new Error(message)
}

function isClose(a: any, b: any, digits: number) {
    // 允许 ±Infinity 与自身比较
    if (Object.is(a, b)) return true
    if (typeof a !== "number" || typeof b !== "number") return false
    return Math.abs(a - b) < Math.pow(10, -digits) / 2
}

function messageOf(error: any) {
    if (error == null) return ""
    if (typeof error === "string") return error
    return String(error.message === undefined ? error : error.message)
}
