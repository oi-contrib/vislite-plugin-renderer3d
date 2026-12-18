/**
 * 浏览器用例入口：汇总所有 *.spec.ts，交给 tests/support/unit 串行执行。
 * 构建产物是 tests/dist/tests.js（IIFE），由 tests/index.spec.html 直接加载，
 * 因此双击 HTML 即可跑，不需要起服务。
 */

import { run } from "./support/unit"

import "./animation.spec"
import "./bounds.spec"
import "./camera3d.spec"
import "./editor-document.spec"
import "./editor-glb.spec"
import "./editor-scene.spec"
import "./formats.spec"
import "./gltf-loader.spec"
import "./highlight.spec"
import "./model-scene.spec"
import "./morph.spec"
import "./occlusion.spec"
import "./renderer3d.spec"
import "./scene3d.spec"
import "./skinning.spec"

const summary = document.getElementById("summary")

function showSummary(text: string, failed: number) {
    if (!summary) return
    summary.textContent = text
    summary.className = failed > 0 ? "summary summary-failed" : "summary summary-passed"
}

run().then((stats) => {
    showSummary(
        `共 ${stats.suites} 个套件、${stats.cases} 个用例，失败 ${stats.failed} 个`,
        stats.failed
    )
    console.log(`[renderer3d] 用例执行完成：${stats.cases} 个用例，失败 ${stats.failed} 个`)
}).catch((error) => {
    showSummary("用例运行器异常，请查看控制台", 1)
    console.error(error)
})
