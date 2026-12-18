const pkg = require("./package.json")
const pluginNodeResolve = require("@rollup/plugin-node-resolve")
const pluginTypescript = require("@rollup/plugin-typescript")

const banner = `/*!
 * @vislite/renderer3d v${pkg.version}
 * git+https://github.com/oi-contrib/vislite-plugin-renderer3d.git
 */`

function commonPlugins() {
    return [
        pluginNodeResolve(),
        pluginTypescript({
            tsconfig: "./tsconfig.json",
            declaration: false
        })
    ]
}

/**
 * 主入口要出两份产物，两者对 vislite 的处理不一样：
 * - UMD 要能被 <script> 直接引入：只把 vislite 主包当外部依赖（全局 VISLite），
 *   vislite/camera、vislite/geometry、vislite/pick、vislite/color 这些子路径模块内联进产物，
 *   这样页面只需要引一个 vislite 主包，不用再逐个引子模块脚本；
 * - ESM 保留全部 vislite 子路径 import，交给使用方的构建工具按 exports 解析。
 */
function createMainConfig(format) {
    const isUmd = format === "umd"

    return {
        input: "./src/index.ts",
        external: isUmd
            ? function (id) { return id === "vislite" }
            : function (id) { return id === "vislite" || id.indexOf("vislite/") === 0 },
        output: [
            {
                file: isUmd ? "./dist/renderer3d.js" : "./dist/renderer3d.esm.mjs",
                format: format,
                name: "VISLiteRenderer3D",
                globals: { vislite: "VISLite" },
                exports: "named",
                banner: banner
            }
        ],
        plugins: commonPlugins()
    }
}

function createConfig(input, file, name) {
    return {
        input,
        external: function () { return false },
        output: [
            {
                file: `./dist/${file}.js`,
                format: "umd",
                name,
                globals: { vislite: "VISLite" },
                exports: "named",
                banner: banner
            },
            {
                file: `./dist/${file}.esm.mjs`,
                format: "es",
                banner: banner
            }
        ],
        plugins: commonPlugins()
    }
}

module.exports = [
    createMainConfig("umd"),
    createMainConfig("es"),
    createConfig("./src/gltf/index.ts", "gltf", "VISLiteRenderer3DGltf"),
    createConfig("./src/obj/index.ts", "obj", "VISLiteRenderer3DObj"),
    createConfig("./src/stl/index.ts", "stl", "VISLiteRenderer3DStl"),
    createConfig("./src/ply/index.ts", "ply", "VISLiteRenderer3DPly")
]
