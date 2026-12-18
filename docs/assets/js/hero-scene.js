/* 首页首屏的实时 3D 场景：机房 glTF 模型、自动环绕和机柜悬浮检查。 */
/* 线上（非 localhost / 127.0.0.1 / file:）统一走 jsDelivr CDN；本地开发优先读仓库产物，失败再回退 CDN。 */
/* 版本号只有一份：docs/assets/js/versions.js 的 window.DOCS_RUNTIME（和示例页、playground 共用）。 */
const RUNTIME = window.DOCS_RUNTIME || { vislite: ["2.1.0", "2.0.0"], renderer3d: ["0.2.0", "0.1.0"] };

function cdnUrl(pkg, version, path) {
    return `https://cdn.jsdelivr.net/npm/${pkg}@${version}/${path}`;
}

// 每个包可能有多条 CDN 候选（新版 → 旧版），发版前新版还没上 npm 也能正常打开
const CDN_VISLITE = RUNTIME.vislite.map((v) => cdnUrl("vislite", v, "lib/index.umd.min.js"));
const CDN_RENDERER3D = RUNTIME.renderer3d.map((v) => cdnUrl("@vislite/renderer3d", v, "dist/renderer3d.min.js"));
const CDN_GLTF = RUNTIME.renderer3d.map((v) => cdnUrl("@vislite/renderer3d", v, "dist/gltf.min.js"));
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
    // 本地开发优先使用仓库内依赖与本包产物，docs 里还有一份 docs:vendor 同步过来的副本
    // （docs 单独起静态服务时读不到仓库根的 node_modules / dist），最后才回退 CDN。
    const visliteSources = IS_LOCAL
        ? [
            new URL("node_modules/vislite/lib/index.umd.min.js", REPO_ROOT).href,
            new URL("vislite.min.js", DOCS_VENDOR_DIR).href,
            ...CDN_VISLITE
        ]
        : [...CDN_VISLITE];
    const rendererSources = IS_LOCAL
        ? [
            new URL("dist/renderer3d.min.js", REPO_ROOT).href,
            new URL("renderer3d.min.js", DOCS_VENDOR_DIR).href,
            ...CDN_RENDERER3D
        ]
        : [...CDN_RENDERER3D];
    const gltfSources = IS_LOCAL
        ? [
            new URL("gltf.min.js", DOCS_VENDOR_DIR).href,
            new URL("dist/gltf.min.js", REPO_ROOT).href,
            ...CDN_GLTF
        ]
        : [...CDN_GLTF];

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
    // 相机、手势、取景都由 renderer3d 负责（内部是 vislite/camera + vislite/orbit），
    // 这里只留首页自己的状态：是否正在拖、悬停到哪台机柜、上次操作时间。
    const state = {
        baseDistance: 18,
        dragging: false,
        hovered: null,
        hoverTexture: null,
        lastX: 0,
        lastY: 0,
        lastInteraction: performance.now() - 1800
    };

    let model = null;

    function draw() {
        renderer.render();
    }

    // 取景：整机包围盒装进视口交给 renderer.fitView，
    // 之后只做首页的构图微调（机房地面偏下，视点稍微压低）
    function fitView() {
        const bounds = boundsOfScene(renderer.scene.primitives);
        if (!Number.isFinite(bounds.min[0]) || !Number.isFinite(bounds.max[0])) return;

        renderer.fitView(1.05);
        renderer.camera.center[1] = Math.max(-2.5, bounds.min[1] - 2.0);

        state.baseDistance = renderer.camera.distance;
        attachControls();
    }

    // 轨道手势直接接 vislite/orbit：缩放范围跟着取景距离走，首页不需要平移
    function attachControls() {
        renderer.attachControls({
            rotateSpeed: 0.7,
            pan: false,
            damping: 0,
            minDistance: state.baseDistance * 0.72,
            maxDistance: state.baseDistance * 1.75
        });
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

    // 悬停只替换贴图引用再重绘，不重建场景：机房 100 个节点，逐次 begin() 会明显掉帧。
    // 这里记下被改过的图元原始外观，移开时原样还原。
    const originalLook = new Map();

    function highlightCabinet(nodeIndex) {
        const primitives = nodePrimitives(nodeIndex);
        if (!primitives.length) return;

        for (const primitive of primitives) {
            if (!originalLook.has(primitive)) {
                originalLook.set(primitive, {
                    texture: primitive.texture,
                    color: primitive.color,
                    colors: primitive.colors
                });
            }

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

    function restoreLook() {
        originalLook.forEach(function (saved, primitive) {
            primitive.texture = saved.texture;
            primitive.color = saved.color;
            primitive.colors = saved.colors;
        });
        originalLook.clear();
    }

    function rebuild() {
        // begin() 之后图元都是新对象，旧的外观快照直接作废
        originalLook.clear();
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
        restoreLook();
        state.hovered = null;
        draw();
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
            // 只换被悬停那台的贴图，其余还原，然后原地重绘
            restoreLook();
            state.hovered = nodeIndex;
            highlightCabinet(nodeIndex);
            draw();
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
    // 相机被谁改都行（自动环绕 / orbitControl），这里只是「发现变了就重绘一帧」
    const lastView = {
        alpha: renderer.camera.alpha,
        beta: renderer.camera.beta,
        distance: renderer.camera.distance
    };
    function autoRotate(now) {
        const delta = Math.min(48, now - lastTick);
        lastTick = now;
        const camera = renderer.camera;

        // 闲置时围绕机房缓慢环绕；拖拽中或鼠标悬浮到机柜时暂停，方便查看提示。
        if (!state.dragging && state.hovered === null && now - state.lastInteraction > 1400) {
            camera.beta = (camera.beta + delta * 0.0016) % 360;
        }

        if (camera.beta !== lastView.beta || camera.alpha !== lastView.alpha || camera.distance !== lastView.distance) {
            lastView.beta = camera.beta;
            lastView.alpha = camera.alpha;
            lastView.distance = camera.distance;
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

        // 拖拽旋转、滚轮缩放由 renderer.attachControls()（vislite/orbit）处理，
        // 这里只记「正在拖」，用来暂停自动环绕和换鼠标样式。
        stageBox.addEventListener("pointerdown", (event) => {
            state.dragging = true;
            state.lastX = event.clientX;
            state.lastY = event.clientY;
            state.lastInteraction = performance.now();
            stageBox.classList.add("is-dragging");
            clearHover();
            event.preventDefault();
        });

        window.addEventListener("pointermove", (event) => {
            state.lastInteraction = performance.now();
            if (state.dragging) {
                state.lastX = event.clientX;
                state.lastY = event.clientY;
                return;
            }

            if (!insideStage(event)) {
                clearHover();
                return;
            }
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
    }
}
