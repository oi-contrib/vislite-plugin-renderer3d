/* playground：代码编辑、Shader 高亮、iframe 预览通信。 */
import { getExample, fullCode } from "./data/examples.js";

export function initPlayground() {
    if (window.__renderer3dPlaygroundCleanup) {
        window.__renderer3dPlaygroundCleanup();
        window.__renderer3dPlaygroundCleanup = null;
    }

    const input = document.getElementById("code-input");
    const codeHighlight = document.getElementById("code-highlight");
    const codeBehind = document.getElementById("code-behind");
    const codeEditor = document.getElementById("code-editor");
    const fullView = document.getElementById("full-view");
    const fullCodeEl = document.getElementById("full-code");
    const tabs = Array.from(document.querySelectorAll("[data-code-tab]"));
    const runButton = document.getElementById("run-code");
    const frame = document.getElementById("preview-frame");
    const status = document.getElementById("run-status");
    const modeChip = document.getElementById("mode-chip");
    const title = document.getElementById("preview-title");
    const meta = document.getElementById("preview-meta");
    const category = document.getElementById("preview-category");
    const crumbTitle = document.getElementById("crumb-title");
    if (!input || !frame) return;

    const params = new URLSearchParams(window.location.search);
    const exampleId = params.get("example") || "bars";
    const example = getExample(exampleId);
    const previewUrl = `./demo/api/renderer3d.html?embed=1&example=${encodeURIComponent(exampleId)}`;

    document.title = `${example.title} · playground · @vislite/renderer3d`;
    title.textContent = example.title;
    meta.textContent = example.meta;
    category.textContent = example.category;
    if (crumbTitle) crumbTitle.textContent = example.title;
    input.value = example.code;

    const highlight = (source, target) => {
        if (window.Shader && window.Shader.toHTML) {
            target.innerHTML = window.Shader.toHTML("javascript", source);
        } else {
            target.textContent = source;
        }
    };

    const paintCode = () => {
        highlight(input.value, codeHighlight);
        codeBehind.scrollTop = input.scrollTop;
        codeBehind.scrollLeft = input.scrollLeft;
    };

    const setStatus = (message, kind) => {
        status.textContent = message;
        status.className = `run-status${kind ? ` is-${kind}` : ""}`;
    };

    const setTab = (name) => {
        for (const tab of tabs) {
            const active = tab.getAttribute("data-code-tab") === name;
            tab.classList.toggle("is-active", active);
            tab.setAttribute("aria-selected", active ? "true" : "false");
        }
        const isFull = name === "full";
        codeEditor.classList.toggle("is-full", isFull);
        fullView.hidden = !isFull;
        if (isFull) {
            highlight(fullCode(exampleId, input.value), fullCodeEl);
        } else {
            paintCode();
            input.focus();
        }
    };

    const askPreview = (type, payload) => {
        try {
            if (!frame.contentWindow) {
                setStatus("预览尚未就绪，请稍候再运行。");
                return false;
            }
            frame.contentWindow.postMessage(Object.assign({ type }, payload || {}), "*");
            return true;
        } catch (error) {
            setStatus(`预览通信失败：${error.message}`, "error");
            return false;
        }
    };

    const runCode = () => {
        setStatus("正在运行…");
        askPreview("renderer3d:run", { code: input.value });
    };

    const onInput = () => {
        paintCode();
        setStatus("代码已修改，点击运行查看结果。");
    };
    const onScroll = () => {
        codeBehind.scrollTop = input.scrollTop;
        codeBehind.scrollLeft = input.scrollLeft;
    };
    const onKeydown = (event) => {
        if (event.key === "Tab") {
            event.preventDefault();
            const start = input.selectionStart;
            const end = input.selectionEnd;
            input.setRangeText("    ", start, end, "end");
            input.dispatchEvent(new Event("input", { bubbles: true }));
        } else if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            runCode();
        }
    };
    const onMessage = (event) => {
        const data = event.data || {};
        if (data.type === "renderer3d:probe-result") {
            modeChip.textContent = data.mode;
            setStatus("预览已就绪，修改代码后点击运行。");
        } else if (data.type === "renderer3d:run-result") {
            modeChip.textContent = data.mode;
            if (data.ok) setStatus(`运行成功 · ${data.mode}`, "ok");
            else setStatus(`运行失败 · ${data.error}`, "error");
        }
    };
    const onFrameLoad = () => {
        setStatus("正在检测预览…");
        askPreview("renderer3d:probe");
    };
    const onTabClick = (event) => {
        const tab = event.target.closest ? event.target.closest("[data-code-tab]") : null;
        if (tab) setTab(tab.getAttribute("data-code-tab"));
    };
    const onThemeChange = () => {
        if (!fullView.hidden) {
            highlight(fullCode(exampleId, input.value), fullCodeEl);
        }
        paintCode();
    };

    input.addEventListener("input", onInput);
    input.addEventListener("scroll", onScroll);
    input.addEventListener("keydown", onKeydown);
    runButton.addEventListener("click", runCode);
    frame.addEventListener("load", onFrameLoad);
    window.addEventListener("message", onMessage);
    window.addEventListener("theme:change", onThemeChange);
    for (const tab of tabs) tab.addEventListener("click", onTabClick);

    window.__renderer3dPlaygroundCleanup = () => {
        window.removeEventListener("message", onMessage);
        window.removeEventListener("theme:change", onThemeChange);
    };

    frame.src = previewUrl;
    paintCode();
}
