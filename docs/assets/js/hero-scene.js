/* 首页首屏的实时 3D 场景：机房 glTF 模型、自动环绕和机柜悬浮检查。 */
/* 线上（非 localhost / 127.0.0.1 / file:）统一走 jsDelivr CDN；本地开发优先读仓库产物，失败再回退 CDN。 */
const CDN_VISLITE = "https://cdn.jsdelivr.net/npm/vislite@2.0.0/lib/index.umd.min.js";
const CDN_RENDERER3D = "https://cdn.jsdelivr.net/npm/@vislite/renderer3d@0.1.0/dist/renderer3d.min.js";
const CDN_GLTF = "https://cdn.jsdelivr.net/npm/@vislite/renderer3d@0.1.0/dist/gltf.min.js";
const CABINET_PATTERN = /^cabinet-\d+$/;
const HIGHLIGHT_COLOR = "#26c98a";

const IS_LOCAL = location.protocol === "file:" ||
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1";

// 本文件位于 docs/assets/js/，向上三级即仓库根目录（node_modules / dist 均在根目录）。
const REPO_ROOT = new URL("../../../", import.meta.url);
const DOCS_VENDOR_DIR = new URL("../vendor/", import.meta.url);

function projectUrl(path) {
    return new URL(path, new URL("./", window.location.href)).href;
}

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.onload = () => {
            script.remove();
            resolve();
        };
        script.onerror = () => {
            script.remove();
            reject(new Error("load failed: " + src));
        };
        document.head.appendChild(script);
    });
}

async function loadFirst(urls) {
    let lastError = null;
    for (const url of urls) {
        try {
            await loadScript(url);
            return;
        } catch (error) {
            lastError = error;
        }
    }
    throw lastError || new Error("no source");
}

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("image load failed: " + url));
        image.src = url;
    });
}

async function ensureRuntime() {
    // 线上只走 CDN（GitHub Pages 仅发布 docs/，仓库根的 node_modules / dist 不会上线）；
    // 本地开发优先使用仓库内依赖与本包产物，加载失败时再回退 CDN。
    const visliteSources = IS_LOCAL
        ? [
            new URL("node_modules/vislite/lib/index.umd.min.js", REPO_ROOT).href,
            CDN_VISLITE
        ]
        : [CDN_VISLITE];
    const rendererSources = IS_LOCAL
        ? [
            new URL("dist/renderer3d.min.js", REPO_ROOT).href,
            CDN_RENDERER3D
        ]
        : [CDN_RENDERER3D];
    const gltfSources = IS_LOCAL
        ? [
            new URL("gltf.min.js", DOCS_VENDOR_DIR).href,
            new URL("dist/gltf.min.js", REPO_ROOT).href,
            CDN_GLTF
        ]
        : [CDN_GLTF];

    if (!window.VISLiteRenderer3D || !window.VISLiteRenderer3D.Renderer3D) {
        await loadFirst(visliteSources);
        await loadFirst(rendererSources);
    }

    if (!window.VISLiteRenderer3DGltf || !window.VISLiteRenderer3DGltf.gltf) {
        await loadFirst(gltfSources);
    }
}

function boundsOfPrimitive(primitive) {
    if (primitive.bounds) return primitive.bounds;

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const point of primitive.vertices || []) {
        for (let axis = 0; axis < 3; axis++) {
            if (point[axis] < min[axis]) min[axis] = point[axis];
            if (point[axis] > max[axis]) max[axis] = point[axis];
        }
    }
    return { min, max };
}

function boundsOfScene(primitives) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];

    for (const primitive of primitives) {
        if (primitive.kind !== "mesh") continue;
        const bounds = boundsOfPrimitive(primitive);
        for (let axis = 0; axis < 3; axis++) {
            if (bounds.min[axis] < min[axis]) min[axis] = bounds.min[axis];
            if (bounds.max[axis] > max[axis]) max[axis] = bounds.max[axis];
        }
    }

    return { min, max };
}

function isCabinet(data) {
    return !!(data && CABINET_PATTERN.test(String(data.nodeName || "")));
}

function formatCoordinate(value) {
    return Number.isFinite(value) ? value.toFixed(2) : "—";
}

function formatTooltip(tooltip, data) {
    const title = tooltip.querySelector("[data-tip-title]");
    const x = tooltip.querySelector("[data-tip-x]");
    const z = tooltip.querySelector("[data-tip-z]");
    const type = tooltip.querySelector("[data-tip-type]");

    if (title) title.textContent = data.title;
    if (x) x.textContent = data.x;
    if (z) z.textContent = data.z;
    if (type) type.textContent = data.type;
}

export async function initHeroScene() {
    const stage = document.getElementById("hero-canvas");
    if (!stage) return;

    const loading = document.getElementById("hero-loading");
    const tooltip = document.getElementById("preview-tooltip");
    const stageBox = stage.closest(".preview-stage");

    try {
        await ensureRuntime();
    } catch (error) {
        if (loading) loading.textContent = "实时场景资源加载失败";
        console.error(error);
        return;
    }

    let renderer;
    try {
        renderer = new window.VISLiteRenderer3D.Renderer3D(stage, {
            width: stage.clientWidth || 460,
            height: stage.clientHeight || 348,
            dpr: Math.min(window.devicePixelRatio || 1, 2),
            camera: {
                center: [0.6, 1.0, 0.6],
                alpha: 24,
                beta: 32,
                distance: 18,
                projection: "perspective"
            },
            light: { ambient: 0.7, intensity: 0.75 },
            context: { alpha: true, antialias: true, premultipliedAlpha: false }
        });
    } catch (error) {
        if (loading) loading.textContent = "WebGL 不可用";
        console.error(error);
        return;
    }

    const modelUrl = projectUrl("./assets/machine-room/machineRoom.gltf");
    const hoverTextureUrl = projectUrl("./assets/machine-room/cabinet-hover.jpg");
    const state = {
        alpha: 24,
        beta: 32,
        distance: 18,
        baseDistance: 18,
        dragging: false,
        hovered: null,
        hoverTexture: null,
        lastX: 0,
        lastY: 0,
        lastInteraction: performance.now() - 1800
    };

    let model = null;

    function applyCamera() {
        renderer.camera.alpha = state.alpha;
        renderer.camera.beta = state.beta;
        renderer.camera.distance = state.distance;
    }

    function draw() {
        applyCamera();
        renderer.render();
    }

    function fitView() {
        const bounds = boundsOfScene(renderer.scene.primitives);
        if (!Number.isFinite(bounds.min[0]) || !Number.isFinite(bounds.max[0])) return;

        const width = Math.max(1, bounds.max[0] - bounds.min[0]);
        const height = Math.max(1, bounds.max[1] - bounds.min[1]);
        const aspect = Math.max(0.6, stage.clientWidth / Math.max(1, stage.clientHeight));
        const fov = (renderer.camera.fov || 50) * Math.PI / 180;
        const horizontalDistance = (width / 2) / (Math.tan(fov / 2) * aspect);
        const verticalDistance = (height / 2) / Math.tan(fov / 2);
        const distance = Math.max(horizontalDistance, verticalDistance, 10) * 1.56;

        renderer.camera.center = [
            (bounds.min[0] + bounds.max[0]) / 2,
            // 机房地面占画面下方较多，视点稍微压低让模型整体居中。
            Math.max(-2.5, bounds.min[1] - 2.0),
            (bounds.min[2] + bounds.max[2]) / 2
        ];
        state.baseDistance = distance;
        state.distance = distance;
    }

    function nodePrimitives(nodeIndex) {
        return renderer.scene.primitives.filter((primitive) => {
            return primitive.kind === "mesh" &&
                primitive.userData &&
                primitive.userData.node === nodeIndex;
        });
    }

    function selectionBounds(nodeIndex) {
        const primitives = nodePrimitives(nodeIndex);
        return boundsOfScene(primitives);
    }

    function highlightCabinet(nodeIndex) {
        const primitives = nodePrimitives(nodeIndex);
        if (!primitives.length) return;

        for (const primitive of primitives) {
            if (state.hoverTexture) {
                // 参考图二的绿色柜面：保留原始 UV，只替换成绿色机柜贴图。
                primitive.texture = state.hoverTexture;
                primitive.color = "#ffffff";
                primitive.colors = (primitive.vertices || []).map(() => "#ffffff");
            } else {
                // 贴图未就绪时退化为纯绿色，保证选中态一定可见。
                primitive.texture = undefined;
                primitive.color = HIGHLIGHT_COLOR;
                primitive.colors = (primitive.vertices || []).map(() => HIGHLIGHT_COLOR);
            }
        }
    }

    function rebuild() {
        renderer.begin();
        if (model) {
            renderer.addModel(model);
            if (state.hovered !== null) highlightCabinet(state.hovered);
        }
        draw();
    }

    function hideTooltip() {
        if (tooltip) tooltip.hidden = true;
    }

    function showTooltip(nodeIndex, x, y, stageWidth, stageHeight) {
        if (!tooltip) return;

        const primitives = nodePrimitives(nodeIndex);
        const data = primitives[0] ? primitives[0].userData || {} : {};
        const bounds = selectionBounds(nodeIndex);
        const centerX = Number.isFinite(bounds.min[0])
            ? (bounds.min[0] + bounds.max[0]) / 2
            : NaN;
        const centerZ = Number.isFinite(bounds.min[2])
            ? (bounds.min[2] + bounds.max[2]) / 2
            : NaN;

        formatTooltip(tooltip, {
            title: data.nodeName || "cabinet",
            x: formatCoordinate(centerX),
            z: formatCoordinate(centerZ),
            type: "机柜"
        });
        tooltip.hidden = false;

        const tooltipWidth = tooltip.offsetWidth;
        const tooltipHeight = tooltip.offsetHeight;
        let left = x + 14;
        let top = y - tooltipHeight - 12;

        if (left + tooltipWidth > stageWidth - 8) left = x - tooltipWidth - 14;
        if (top < 8) top = y + 14;
        if (top + tooltipHeight > stageHeight - 8) top = stageHeight - tooltipHeight - 8;

        tooltip.style.left = Math.max(8, left) + "px";
        tooltip.style.top = Math.max(8, top) + "px";
    }

    function clearHover() {
        hideTooltip();
        if (stageBox && !state.dragging) stageBox.style.cursor = "auto";
        if (state.hovered === null) return;
        state.hovered = null;
        rebuild();
    }

    function hoverAt(clientX, clientY) {
        if (!stageBox) return;

        const rect = stageBox.getBoundingClientRect();
        const hit = renderer.hitTest(clientX - rect.left, clientY - rect.top);
        if (!hit || hit.kind !== "mesh" || !isCabinet(hit.userData)) {
            clearHover();
            return;
        }

        const nodeIndex = hit.userData.node;
        if (stageBox) stageBox.style.cursor = "pointer";
        if (nodeIndex !== state.hovered) {
            state.hovered = nodeIndex;
            rebuild();
        }
        showTooltip(nodeIndex, clientX - rect.left, clientY - rect.top, rect.width, rect.height);
    }

    function insideStage(event) {
        if (!stageBox) return false;
        const rect = stageBox.getBoundingClientRect();
        return event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top && event.clientY <= rect.bottom;
    }

    if (loading) {
        loading.textContent = "机房模型加载中…";
        loading.hidden = false;
    }

    try {
        model = await window.VISLiteRenderer3DGltf.gltf.load(modelUrl, {
            onProgress: (name, index, total) => {
                if (loading && total) loading.textContent = "机房模型加载中 · " + name + " " + index + "/" + total;
            }
        });
        try {
            state.hoverTexture = await loadImage(hoverTextureUrl);
        } catch (error) {
            state.hoverTexture = null;
            console.warn("机柜高亮贴图加载失败，使用纯色高亮", error);
        }
    } catch (error) {
        if (loading) loading.textContent = "机房模型加载失败";
        console.error(error);
        return;
    }

    rebuild();
    fitView();
    draw();
    if (loading) loading.hidden = true;

    if (stageBox) stageBox.style.cursor = "auto";

    let lastTick = performance.now();
    function autoRotate(now) {
        const delta = Math.min(48, now - lastTick);
        lastTick = now;
        if (!state.dragging && state.hovered === null && now - state.lastInteraction > 1400) {
            // 围绕机房缓慢环绕；鼠标悬浮到机柜时暂停，方便查看提示。
            state.beta = (state.beta + delta * 0.0016) % 360;
            draw();
        }
        window.requestAnimationFrame(autoRotate);
    }
    window.requestAnimationFrame(autoRotate);

    window.addEventListener("resize", () => {
        const width = stage.clientWidth;
        const height = stage.clientHeight;
        if (!width || !height) return;
        renderer.resize(width, height);
        fitView();
        draw();
    });

    if (stageBox) {
        stageBox.addEventListener("pointerenter", (event) => {
            state.lastInteraction = performance.now();
            hoverAt(event.clientX, event.clientY);
        });

        stageBox.addEventListener("pointerleave", () => {
            if (state.dragging) return;
            state.lastInteraction = performance.now();
            clearHover();
        });

        stageBox.addEventListener("pointerdown", (event) => {
            state.dragging = true;
            state.lastX = event.clientX;
            state.lastY = event.clientY;
            state.lastInteraction = performance.now();
            stageBox.classList.add("is-dragging");
            if (stageBox.setPointerCapture) stageBox.setPointerCapture(event.pointerId);
            clearHover();
            event.preventDefault();
        });

        window.addEventListener("pointermove", (event) => {
            if (state.dragging) {
                const dx = event.clientX - state.lastX;
                const dy = event.clientY - state.lastY;
                state.lastX = event.clientX;
                state.lastY = event.clientY;
                state.beta -= dx * 0.35;
                state.alpha = Math.max(-68, Math.min(72, state.alpha + dy * 0.22));
                state.lastInteraction = performance.now();
                draw();
                return;
            }

            if (!insideStage(event)) {
                clearHover();
                return;
            }
            state.lastInteraction = performance.now();
            hoverAt(event.clientX, event.clientY);
        });

        function finishDrag() {
            state.dragging = false;
            state.lastInteraction = performance.now();
            stageBox.classList.remove("is-dragging");
            if (insideStage({ clientX: state.lastX, clientY: state.lastY })) {
                hoverAt(state.lastX, state.lastY);
            }
        }

        window.addEventListener("pointerup", finishDrag);
        window.addEventListener("pointercancel", finishDrag);

        stageBox.addEventListener("wheel", (event) => {
            event.preventDefault();
            const min = state.baseDistance * 0.72;
            const max = state.baseDistance * 1.75;
            state.distance = Math.max(min, Math.min(max, state.distance + event.deltaY * 0.02));
            state.lastInteraction = performance.now();
            draw();
        }, { passive: false });
    }
}
