/**
 * 起一个只读静态服务，直接用浏览器跑 tests/index.spec.html。
 * 用例打包产物是 tests/dist/tests.js（npm test 生成），
 * 双击 HTML 也行，但有些浏览器对 file:// 下的脚本有限制，所以提供这个入口。
 *
 * 用法：npm run test:serve
 */
import http from "node:http"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const port = Number(process.env.PORT || 8143)

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".gltf": "model/gltf+json",
    ".bin": "application/octet-stream"
}

const server = http.createServer(function (req, res) {
    const url = decodeURIComponent((req.url || "/").split("?")[0])
    const filePath = path.join(root, url === "/" ? "/tests/index.spec.html" : url)

    if (!filePath.startsWith(root)) {
        res.writeHead(403).end("forbidden")
        return
    }

    fs.readFile(filePath, function (error, buffer) {
        if (error) {
            res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("404 " + url)
            return
        }
        res.writeHead(200, { "content-type": MIME[path.extname(filePath)] || "application/octet-stream" })
        res.end(buffer)
    })
})

server.listen(port, "127.0.0.1", function () {
    console.log("用例页：http://127.0.0.1:" + port + "/tests/index.spec.html")
    console.log("页面右上角面板显示“共 N 个用例，失败 0 个”才算通过；Ctrl+C 结束。")
})
