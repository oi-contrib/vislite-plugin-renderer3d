const pkg = require("./package.json")
const pluginNodeResolve = require("@rollup/plugin-node-resolve")
const pluginTypescript = require("@rollup/plugin-typescript")

const banner = `/*!
 * @vislite/renderer3d v${pkg.version}
 * git+https://github.com/oi-contrib/vislite-plugin-renderer3d.git
 */`

function createConfig(input, file, name, external) {
    return {
        input,
        external,
        output: [
            {
                file: `./dist/${file}.js`,
                format: "umd",
                name,
                globals: {
                    vislite: "VISLite"
                },
                exports: "named",
                banner
            },
            {
                file: `./dist/${file}.esm.mjs`,
                format: "es",
                banner
            }
        ],
        plugins: [
            pluginNodeResolve(),
            pluginTypescript({
                tsconfig: "./tsconfig.json",
                declaration: false
            })
        ]
    }
}

module.exports = [
    createConfig(
        "./src/index.ts",
        "renderer3d",
        "VISLiteRenderer3D",
        function (id) {
            return id === "vislite" || id.indexOf("vislite/") === 0
        }
    ),
    createConfig("./src/gltf/index.ts", "gltf", "VISLiteRenderer3DGltf", function () { return false }),
    createConfig("./src/obj/index.ts", "obj", "VISLiteRenderer3DObj", function () { return false }),
    createConfig("./src/stl/index.ts", "stl", "VISLiteRenderer3DStl", function () { return false }),
    createConfig("./src/ply/index.ts", "ply", "VISLiteRenderer3DPly", function () { return false })
]
