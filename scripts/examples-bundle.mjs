/**
 * 把 docs/assets/js/data/examples.js（ESM）打包成 docs/assets/renderer3d-examples.js（全局 IIFE）。
 * demo 页用普通 script 标签加载，不能直接吃 ESM，所以由这个脚本单向生成，避免两份数据各改一半。
 *
 *   node ./scripts/examples-bundle.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourcePath = path.join(root, "docs/assets/js/data/examples.js");
const targetPath = path.join(root, "docs/assets/renderer3d-examples.js");

const { EXAMPLES } = await import(pathToFileURL(sourcePath).href);

const json = JSON.stringify(EXAMPLES, null, 4);

const output = `/* 示例数据：demo 页与 playground 共用。由 scripts/examples-bundle.mjs 生成，请改 docs/assets/js/data/examples.js。 */
(function () {
    var EXAMPLES = ${json};

    var LIST = Object.keys(EXAMPLES).map(function (id) {
        return {
            id: id,
            title: EXAMPLES[id].title,
            meta: EXAMPLES[id].meta,
            category: EXAMPLES[id].category
        };
    });

    function get(id) {
        return EXAMPLES[id] || EXAMPLES.bars;
    }

    function stop() {
        if (window.__renderer3dSceneStop) {
            try { window.__renderer3dSceneStop(); } catch (error) { /* 场景清理失败不阻断重跑 */ }
            window.__renderer3dSceneStop = null;
        }
        if (window.__roadRushStop) {
            try { window.__roadRushStop(); } catch (error) { /* 旧示例的清理钩子 */ }
            window.__roadRushStop = null;
        }
    }

    function build(renderer, id, code) {
        var source = code == null ? get(id).code : code;
        stop();
        (new Function("renderer", source))(renderer);
    }

    function fullCode(id, sceneCode) {
        var example = get(id);
        var camera = example.camera || {};
        var source = sceneCode == null ? example.code : sceneCode;

        return [
            "var Renderer3D = window.VISLiteRenderer3D.Renderer3D;",
            "",
            "var renderer = new Renderer3D(stage, {",
            "    width: stage.clientWidth,",
            "    height: stage.clientHeight,",
            "    dpr: window.devicePixelRatio || 1,",
            "    camera: {",
            "        center: [" + (camera.center || [0, 0.4, 0]).join(", ") + "],",
            "        alpha: " + (camera.alpha == null ? 30 : camera.alpha) + ",",
            "        beta: " + (camera.beta == null ? 45 : camera.beta) + ",",
            "        distance: 5.2,",
            "        projection: \\"" + (camera.projection || "perspective") + "\\",",
            "        orthoSize: " + (camera.orthoSize == null ? 2.5 : camera.orthoSize),
            "    }",
            "});",
            "",
            "renderer.begin();",
            "",
            source,
            "",
            "renderer.render();"
        ].join("\\n");
    }

    window.Renderer3DExamples = {
        list: LIST,
        examples: EXAMPLES,
        get: get,
        build: build,
        stop: stop,
        fullCode: fullCode
    };
}());
`;

fs.writeFileSync(targetPath, output, "utf8");

console.log("[examples] " + Object.keys(EXAMPLES).length + " 个示例 -> " + path.relative(root, targetPath));
