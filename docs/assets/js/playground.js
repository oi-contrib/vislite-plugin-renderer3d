/* playground：代码编辑、Shader 高亮、iframe 预览通信。 */
import { getExample, fullCode } from "./data/examples.js";
import { codeColors } from "./theme.js?v=20261218docs19";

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
    const stage = document.getElementById("preview-stage");
    const placeholder = document.getElementById("preview-placeholder");
    const stateTitle = document.getElementById("preview-state-title");
    const stateDetail = document.getElementById("preview-state-detail");
    const retryButton = document.getElementById("preview-retry");
    if (!input || !frame) return;

    const params = new URLSearchParams(window.location.search);
    const exampleId = params.get("example") || "bars";
    const example = getExample(exampleId);
    const previewUrl = `./demo/api/renderer3d.html?embed=1&example=${encodeURIComponent(exampleId)}&v=20261218docs19`;
    let previewReady = false;
    let loadTimer = 0;

    document.title = `${example.title} · playground · @vislite/renderer3d`;
    title.textContent = example.title;
    meta.textContent = example.meta;
    category.textContent = example.category;
    if (crumbTitle) crumbTitle.textContent = example.title;
    input.value = example.code;

    const highlight = (source, target) => {
        if (window.Shader && window.Shader.toHTML) {
            target.innerHTML = window.Shader.toHTML("javascript", source, codeColors());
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

    const setPreviewState = (state, heading, detail) => {
        if (!placeholder) return;
        placeholder.hidden = state === "ready";
        placeholder.classList.toggle("is-error", state === "error");
        if (heading && stateTitle) stateTitle.textContent = heading;
        if (detail && stateDetail) stateDetail.textContent = detail;
        if (retryButton) retryButton.hidden = state !== "error";
        if (runButton) runButton.disabled = state !== "ready";
        if (stage) stage.setAttribute("aria-busy", state === "loading" ? "true" : "false");
    };

    const clearLoadTimer = () => {
        if (loadTimer) {
            window.clearTimeout(loadTimer);
            loadTimer = 0;
        }
    };

    const failPreview = (message) => {
        clearLoadTimer();
        previewReady = false;
        setPreviewState("error", "预览没有启动", message);
        modeChip.textContent = "不可用";
        setStatus(message, "error");
    };

    const startPreview = () => {
        clearLoadTimer();
        previewReady = false;
        setPreviewState("loading", "正在准备实时预览", "正在初始化 WebGL 场景，首次加载会编译着色器。");
        modeChip.textContent = "准备中";
        setStatus(`正在加载${example.title}…`);
        loadTimer = window.setTimeout(() => {
            if (!previewReady) {
                failPreview("预览加载超时。请检查本地服务是否仍在运行，或重新加载预览。");
            }
        }, 12000);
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
            if (!frame.contentWindow) return false;
            frame.contentWindow.postMessage(Object.assign({ type }, payload || {}), "*");
            return true;
        } catch (error) {
            failPreview(`预览通信失败：${error.message}`);
            return false;
        }
    };

    const runCode = () => {
        if (!previewReady) {
            setStatus("预览仍在加载，请稍候再运行。");
            return;
        }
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
            clearLoadTimer();
            previewReady = true;
            setPreviewState("ready");
            modeChip.textContent = data.mode || "WebGL";
            setStatus("预览已就绪，修改代码后点击运行。");
        } else if (data.type === "renderer3d:run-result") {
            modeChip.textContent = data.mode || modeChip.textContent;
            if (data.ok) {
                previewReady = true;
                setPreviewState("ready");
                setStatus(`运行成功 · ${data.mode || "WebGL"}`, "ok");
            } else {
                setStatus(`运行失败 · ${data.error}`, "error");
            }
        }
    };
    const onFrameLoad = () => {
        startPreview();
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
    const onRetry = () => {
        startPreview();
        frame.src = `${previewUrl}&retry=${Date.now()}`;
    };

    input.addEventListener("input", onInput);
    input.addEventListener("scroll", onScroll);
    input.addEventListener("keydown", onKeydown);
    runButton.addEventListener("click", runCode);
    frame.addEventListener("load", onFrameLoad);
    if (retryButton) retryButton.addEventListener("click", onRetry);
    window.addEventListener("message", onMessage);
    window.addEventListener("theme:change", onThemeChange);
    for (const tab of tabs) tab.addEventListener("click", onTabClick);

    window.__renderer3dPlaygroundCleanup = () => {
        clearLoadTimer();
        window.removeEventListener("message", onMessage);
        window.removeEventListener("theme:change", onThemeChange);
    };

    startPreview();
    frame.src = previewUrl;
    paintCode();
}
