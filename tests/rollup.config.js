const pluginNodeResolve = require("@rollup/plugin-node-resolve")
const pluginCommonjs = require("@rollup/plugin-commonjs")
const pluginTypescript = require("@rollup/plugin-typescript")

const banner = `/*!
 * renderer3d test suite（浏览器用例，由 @oipage/testjs 执行）
 */`

module.exports = {
    input: "./tests/index.ts",
    output: [
        {
            file: "./tests/dist/tests.js",
            format: "iife",
            name: "Renderer3DTests",
            sourcemap: true,
            banner
        }
    ],
    plugins: [
        pluginNodeResolve(),
        pluginCommonjs(),
        pluginTypescript({
            tsconfig: "./tests/tsconfig.json",
            declaration: false,
            sourceMap: true,
            noEmitOnError: false
        })
    ]
}
