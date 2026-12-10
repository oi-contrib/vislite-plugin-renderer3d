import { copyFileSync, existsSync, mkdirSync } from "node:fs"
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
