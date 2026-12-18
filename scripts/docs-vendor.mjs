import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")

const vendorFiles = [
    {
        source: resolve(root, "node_modules/@oipage/shader/dist/shader.min.js"),
        target: resolve(root, "docs/assets/vendor/shader.min.js")
    },
    {
        source: resolve(root, "node_modules/vislite/lib/index.umd.min.js"),
        target: resolve(root, "docs/editor/vendor/vislite.umd.min.js")
    },
    {
        source: resolve(root, "node_modules/vislite/lib/index.umd.min.js"),
        target: resolve(root, "docs/assets/vendor/vislite.min.js")
    },
    {
        // 示例脚本直接用 vislite/geometry 生成几何，需要它的独立 UMD
        source: resolve(root, "node_modules/vislite/lib/geometry/index.umd.min.js"),
        target: resolve(root, "docs/assets/vendor/vislite.geometry.min.js")
    },
    {
        source: resolve(root, "node_modules/vislite/lib/camera/index.umd.min.js"),
        target: resolve(root, "docs/assets/vendor/vislite.camera.min.js")
    },
    {
        source: resolve(root, "node_modules/vislite/lib/orbit/index.umd.min.js"),
        target: resolve(root, "docs/assets/vendor/vislite.orbit.min.js")
    },
    {
        source: resolve(root, "dist/renderer3d.min.js"),
        target: resolve(root, "docs/assets/vendor/renderer3d.min.js")
    },
    {
        source: resolve(root, "dist/renderer3d.min.js"),
        target: resolve(root, "docs/editor/vendor/renderer3d.min.js")
    },
    {
        source: resolve(root, "dist/obj.esm.min.mjs"),
        target: resolve(root, "docs/editor/vendor/obj.esm.min.mjs")
    },
    {
        source: resolve(root, "dist/stl.esm.min.mjs"),
        target: resolve(root, "docs/editor/vendor/stl.esm.min.mjs")
    },
    {
        source: resolve(root, "dist/ply.esm.min.mjs"),
        target: resolve(root, "docs/editor/vendor/ply.esm.min.mjs")
    },
    {
        source: resolve(root, "dist/gltf.min.js"),
        target: resolve(root, "docs/assets/vendor/gltf.min.js")
    }
]

for (const file of vendorFiles) {
    if (!existsSync(file.source)) {
        throw new Error(`[docs:vendor] 找不到 ${file.source}，请先执行 npm install`)
    }

    mkdirSync(dirname(file.target), { recursive: true })
    copyFileSync(file.source, file.target)
    console.log(`[docs:vendor] ${file.source} -> ${file.target}`)
}

// 文档里示例用的版本号统一从「已安装的包」读出来，不手写，
// 线上才会用到这些号（拼 jsDelivr URL），本地永远读 node_modules / dist / vendor。
const legacy = {
    vislite: ["2.1.0", "2.0.0"],
    renderer3d: ["0.2.0", "0.1.0"]
}

function versionOf(path) {
    if (!existsSync(path)) {
        throw new Error(`[docs:vendor] 找不到 ${path}，请先执行 npm install`)
    }
    return JSON.parse(readFileSync(path, "utf8")).version
}

function chain(version, fallbacks) {
    const list = [version]

    // 预发布版（如 2.1.0-alpha.0）先试自己，再退到它对应的正式版
    const base = version.split("-")[0]
    if (base !== version) {
        list.push(base)
    }

    for (const item of fallbacks) {
        if (list.indexOf(item) < 0) {
            list.push(item)
        }
    }

    return list
}

const runtime = {
    vislite: chain(versionOf(resolve(root, "node_modules/vislite/package.json")), legacy.vislite),
    renderer3d: chain(versionOf(resolve(root, "package.json")), legacy.renderer3d)
}

const runtimeFile = resolve(root, "docs/assets/js/versions.js")
const runtimeCode = `// 由 scripts/docs-vendor.mjs 生成，不要手改（npm run docs:vendor）
// 本地（file: / localhost / 127.0.0.1）读 node_modules、dist、assets/vendor；
// 线上只发 docs/，走 jsDelivr，所以这里给出「新版 -> 旧版」的兜底链。
window.DOCS_RUNTIME = ${JSON.stringify(runtime, null, 4)}
`

writeFileSync(runtimeFile, runtimeCode, "utf8")
console.log(`[docs:vendor] ${runtimeFile} (${JSON.stringify(runtime)})`)

