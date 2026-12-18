/* Renderer3D 模型编辑器：glTF/GLB、OBJ/STL/PLY 导入、实时视口与 GLB / ModelAsset 导出。 */
import {
    loadModelFiles,
    modelToGlb,
    modelToJson,
    sceneDocumentToJson,
    downloadBlob,
    materialColor,
    materialOpacity,
    nodeMatrix,
    multiplyMatrix,
    transformPoint,
    transformNormal,
    matrixDeterminant
} from "./model-io.js?v=20261128v27";
import {
    createDefaultScene,
    addPrimitive,
    removeSubtree,
    cloneSubtree,
    renameNode,
    modelForGlbExport,
    isHelperNode,
    helperLabel
} from "./editor-scene.js?v=20261128v5";
import { initTheme, currentTheme } from "../assets/js/theme.js?v=20261217ui2";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const uiIcon = (name) => `<svg class="ui-icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

const VIEWPORT_THEMES = {
    dark: {
        selection: "#7ee787",
        selectionPoint: "#b8ffc2",
        helper: "#cf9a68",
        helperSelected: "#f1c08d",
        lightPoint: "#ffd8a8",
        grid: "#5b6572",
        gridAxis: "#8d7861",
        skeleton: "#ffd166",
        skeletonEdge: "#63e6ff",
        skeletonSelected: "#7ee787",
        axisX: "#ff7b72",
        axisY: "#8ee08e",
        axisZ: "#79b8ff"
    },
    light: {
        selection: "#2f8f5b",
        selectionPoint: "#1f7a4a",
        helper: "#9a6a3a",
        helperSelected: "#b45309",
        lightPoint: "#c2741a",
        grid: "#a6b3c1",
        gridAxis: "#7b6a58",
        skeleton: "#a56a13",
        skeletonEdge: "#0f6f8f",
        skeletonSelected: "#2f8f5b",
        axisX: "#d34a44",
        axisY: "#2f8f5b",
        axisZ: "#1b74b8"
    }
};

function viewportTheme() {
    return VIEWPORT_THEMES[currentTheme() === "dark" ? "dark" : "light"];
}

function updateThemeMeta() {
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", currentTheme() === "dark" ? "#1d1d1f" : "#f2f5f9");
}

function applyRendererBackground() {
    const renderer = state.renderer;
    if (!renderer || !renderer.gl) return;
    const rgb = currentTheme() === "dark" ? [47, 48, 52] : [244, 247, 251];
    renderer.gl.clearColor(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 1);
}

function refreshThemeRendering() {
    applyRendererBackground();
    if (!state.model) return;
    if (state.animationMode) {
        if (!state.animationPlaying) renderAnimationFrame();
        return;
    }
    renderModel();
}

function initEditorTheme() {
    updateThemeMeta();
    window.addEventListener("theme:change", () => {
        updateThemeMeta();
        refreshThemeRendering();
    });
    initTheme({ storageKey: "renderer3d-editor-theme", defaultTheme: "dark" });
}

const state = {
    file: null,
    model: null,
    result: null,
    renderer: null,
    selectedNode: null,
    selectedNodes: [],
    editorHidden: new Set(),
    editorLocked: new Set(),
    selectedPrimitive: 0,
    fitDistance: 6,
    tool: "select",
    grid: true,
    snap: false,
    history: [],
    historyIndex: -1,
    historyLimit: 60,
    dirty: false,
    loading: false,
    toastTimer: 0,
    deferredInstall: null,
    bounds: null,
    drawCalls: 0,
    triangles: 0,
    lines: 0,
    points: 0,
    animator: null,
    animationMode: false,
    animationPlaying: false,
    animationFrame: 0,
    animationLast: 0,
    animationTime: 0,
    animationClipIndex: 0,
    curveOpen: false,
    curvePath: "translation",
    curveComponent: 0,
    curveDrag: null,
    curveRange: null,
    advancedOpen: false,
    animationLayers: [],
    animationConstraints: [],
    advancedSignature: "",
    cameraView: null,
    mainLightId: null,
    skeleton: false,
    localBounds: null,
    selectionLabelPoint: null,
    selectionGizmoPoint: null,
    selectionPivotPoint: null,
    addMenuOpen: false,
    fileMenuOpen: false,
    treeMenuNode: null,
    dragNodeId: null,
    textureMaterialIndex: null,
    textureSlot: "baseColorTexture",
    texturePreviewUrl: null,
    textureDialogOpen: false,
    numericSession: null,
    gizmoDrag: null,
    needsNewSceneAfterSave: false
};

function toast(message, duration = 2800) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => { el.hidden = true; }, duration);
}

function fileName(file) {
    return file && file.name ? file.name : "untitled.scene";
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

function formatNumber(value, digits = 3) {
    return Number(value || 0).toFixed(digits);
}

/* ------------------------------ transform math ------------------------------ */

const DEG = Math.PI / 180;

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function normalize3(vector) {
    const length = Math.hypot(vector[0], vector[1], vector[2]) || 1;
    return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function cross3(a, b) {
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
    ];
}

function quatFromMatrix(values) {
    const m00 = values[0], m01 = values[4], m02 = values[8];
    const m10 = values[1], m11 = values[5], m12 = values[9];
    const m20 = values[2], m21 = values[6], m22 = values[10];
    const trace = m00 + m11 + m22;
    let x, y, z, w;

    if (trace > 0) {
        const s = Math.sqrt(trace + 1) * 2;
        w = 0.25 * s;
        x = (m21 - m12) / s;
        y = (m02 - m20) / s;
        z = (m10 - m01) / s;
    } else if (m00 > m11 && m00 > m22) {
        const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
        w = (m21 - m12) / s;
        x = 0.25 * s;
        y = (m01 + m10) / s;
        z = (m02 + m20) / s;
    } else if (m11 > m22) {
        const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
        w = (m02 - m20) / s;
        x = (m01 + m10) / s;
        y = 0.25 * s;
        z = (m12 + m21) / s;
    } else {
        const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
        w = (m10 - m01) / s;
        x = (m02 + m20) / s;
        y = (m12 + m21) / s;
        z = 0.25 * s;
    }

    const length = Math.hypot(x, y, z, w) || 1;
    return [x / length, y / length, z / length, w / length];
}

function quatToEuler(quat) {
    const [x, y, z, w] = quat;
    const sinRoll = 2 * (w * x + y * z);
    const cosRoll = 1 - 2 * (x * x + y * y);
    const sinPitch = clamp(2 * (w * y - z * x), -1, 1);
    const sinYaw = 2 * (w * z + x * y);
    const cosYaw = 1 - 2 * (y * y + z * z);
    return [
        Math.atan2(sinRoll, cosRoll),
        Math.asin(sinPitch),
        Math.atan2(sinYaw, cosYaw)
    ];
}

function eulerToQuat(euler) {
    const halfX = euler[0] / 2;
    const halfY = euler[1] / 2;
    const halfZ = euler[2] / 2;
    const cx = Math.cos(halfX);
    const cy = Math.cos(halfY);
    const cz = Math.cos(halfZ);
    const sx = Math.sin(halfX);
    const sy = Math.sin(halfY);
    const sz = Math.sin(halfZ);
    return [
        sx * cy * cz - cx * sy * sz,
        cx * sy * cz + sx * cy * sz,
        cx * cy * sz - sx * sy * cz,
        cx * cy * cz + sx * sy * sz
    ];
}

function trsFromNode(node) {
    let translation = node.translation ? node.translation.slice(0, 3) : [0, 0, 0];
    let rotation = node.rotation ? node.rotation.slice(0, 4) : [0, 0, 0, 1];
    let scale = node.scale ? node.scale.slice(0, 3) : [1, 1, 1];

    if (node.matrix && node.matrix.length === 16) {
        const m = node.matrix;
        translation = [m[12], m[13], m[14]];
        scale = [
            Math.hypot(m[0], m[1], m[2]),
            Math.hypot(m[4], m[5], m[6]),
            Math.hypot(m[8], m[9], m[10])
        ];
        const determinant = matrixDeterminant(m);
        if (determinant < 0) scale[0] = -scale[0];
        rotation = quatFromMatrix([
            m[0] / (scale[0] || 1), m[1] / (scale[0] || 1), m[2] / (scale[0] || 1),
            m[4] / (scale[1] || 1), m[5] / (scale[1] || 1), m[6] / (scale[1] || 1),
            m[8] / (scale[2] || 1), m[9] / (scale[2] || 1), m[10] / (scale[2] || 1)
        ]);
    }

    return { translation, rotation, scale };
}

function ensureNodeTrs(node) {
    if (!node) return null;
    const trs = trsFromNode(node);
    node.translation = trs.translation;
    node.rotation = trs.rotation;
    node.scale = trs.scale;
    delete node.matrix;
    return trs;
}

function eulerDegrees(quat) {
    return quatToEuler(quat).map((value) => value / DEG);
}

function cloneModelDocument(model) {
    if (!model) return null;
    return {
        ...model,
        nodes: (model.nodes || []).map((node) => ({
            ...node,
            translation: node.translation ? node.translation.slice(0, 3) : undefined,
            rotation: node.rotation ? node.rotation.slice(0, 4) : undefined,
            scale: node.scale ? node.scale.slice(0, 3) : undefined,
            matrix: node.matrix ? node.matrix.slice(0, 16) : undefined,
            weights: node.weights ? node.weights.slice() : undefined,
            extras: node.extras ? structuredClone(node.extras) : undefined
        })),
        meshes: (model.meshes || []).map((mesh) => ({
            ...mesh,
            primitives: (mesh.primitives || []).map((primitive) => ({
                ...primitive,
                attributes: { ...(primitive.attributes || {}) },
                targets: (primitive.targets || []).map((target) => ({ ...target })),
                weights: primitive.weights ? primitive.weights.slice() : undefined
            })),
            weights: mesh.weights ? mesh.weights.slice() : undefined
        })),
        materials: (model.materials || []).map((material) => ({
            ...material,
            baseColorFactor: material.baseColorFactor ? material.baseColorFactor.slice(0, 4) : [1, 1, 1, 1],
            emissiveFactor: material.emissiveFactor ? material.emissiveFactor.slice(0, 3) : undefined
        })),
        textures: (model.textures || []).map((texture) => ({ ...texture })),
        skins: (model.skins || []).map((skin) => ({
            ...skin,
            joints: (skin.joints || []).slice(),
            inverseBindMatrices: skin.inverseBindMatrices ? skin.inverseBindMatrices.slice() : undefined
        })),
        animations: (model.animations || []).map((animation) => ({
            ...animation,
            channels: (animation.channels || []).map((channel) => ({
                ...channel,
                input: channel.input ? new Float32Array(channel.input) : channel.input,
                output: channel.output ? new Float32Array(channel.output) : channel.output
            }))
        }))
    };
}

function snapshotModel(model) {
    return {
        kind: "model",
        model: cloneModelDocument(model),
        editor: {
            hidden: [...state.editorHidden],
            locked: [...state.editorLocked],
            selectedNode: state.selectedNode,
            selectedNodes: state.selectedNodes.slice(),
            animationClipIndex: state.animationClipIndex,
            animationLayers: (state.animationLayers || []).map((layer) => ({ ...layer })),
            animationConstraints: (state.animationConstraints || []).map((constraint) => ({ ...constraint }))
        }
    };
}

function restoreModelSnapshot(snapshot) {
    if (!snapshot || !snapshot.model) return;
    state.model = cloneModelDocument(snapshot.model);
    state.result = state.result ? { ...state.result, model: state.model } : { model: state.model };
    state.localBounds = null;
    state.fitDistance = 0;
    if (snapshot.editor) {
        state.editorHidden = new Set(snapshot.editor.hidden || []);
        state.editorLocked = new Set(snapshot.editor.locked || []);
        if (snapshot.editor.selectedNode) state.selectedNode = snapshot.editor.selectedNode;
        if (Array.isArray(snapshot.editor.selectedNodes)) state.selectedNodes = snapshot.editor.selectedNodes.slice();
        if (typeof snapshot.editor.animationClipIndex === "number") {
            state.animationClipIndex = snapshot.editor.animationClipIndex;
        }
        if (Array.isArray(snapshot.editor.animationLayers)) {
            state.animationLayers = snapshot.editor.animationLayers.map((layer) => ({ ...layer }));
        }
        if (Array.isArray(snapshot.editor.animationConstraints)) {
            state.animationConstraints = snapshot.editor.animationConstraints.map((constraint) => ({ ...constraint }));
        }
    }
    state.selectedNodes = state.selectedNodes.filter((id) => state.model.nodes.some((node) => node.id === id));
    if (state.selectedNode && !state.model.nodes.some((node) => node.id === state.selectedNode)) {
        state.selectedNode = null;
        state.selectedPrimitive = 0;
    } else if (state.selectedNode && state.selectedPrimitive) {
        const node = state.model.nodes.find((item) => item.id === state.selectedNode);
        const mesh = node && node.mesh !== undefined ? state.model.meshes[node.mesh] : null;
        if (!mesh || !mesh.primitives[state.selectedPrimitive]) state.selectedPrimitive = 0;
    }
    pruneEditorMembership();
}


/* ------------------------------ file state ------------------------------ */

function setChip(file, status) {
    const chipName = $("#file-name");
    const chipStatus = $("#file-status");
    const dot = $("#file-dot");
    const viewportFile = $("#viewport-file");
    if (chipName) chipName.textContent = fileName(file);
    if (chipStatus) chipStatus.textContent = status;
    if (dot) dot.classList.toggle("is-selected", Boolean(state.model));
    if (viewportFile) viewportFile.textContent = fileName(file);
}

function showEmptyState(title, note) {
    const emptyState = $("#empty-state");
    if (!emptyState) return;
    emptyState.hidden = false;
    const heading = $("h1", emptyState);
    const paragraph = $("p", emptyState);
    const noteEl = $(".empty-note", emptyState);
    if (heading) heading.textContent = title;
    if (paragraph) paragraph.textContent = "拖入 .glb / .gltf / .obj / .stl / .ply / .scene.json（外链 glTF 请同时选择 .bin 和贴图，OBJ 请带上 MTL），或从文件选择。";
    if (noteEl) noteEl.textContent = note;
}

function hideEmptyState() {
    const emptyState = $("#empty-state");
    if (emptyState) emptyState.hidden = true;
}

function openFilePicker() {
    const input = $("#file-input");
    if (!input) return;
    input.value = "";
    input.click();
}

/* ------------------------------- renderer ------------------------------- */

function ensureRenderer() {
    if (state.renderer) {
        applyRendererBackground();
        return state.renderer;
    }
    const host = $("#viewport-3d");
    if (!host) throw new Error("找不到 3D 视口");
    if (!window.VISLiteRenderer3D || !window.VISLiteRenderer3D.Renderer3D) {
        throw new Error("Renderer3D 运行库没有加载");
    }
    const width = Math.max(1, host.clientWidth || host.parentElement.clientWidth);
    const height = Math.max(1, host.clientHeight || host.parentElement.clientHeight);
    state.renderer = new window.VISLiteRenderer3D.Renderer3D(host, {
        width,
        height,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
        context: { alpha: true, antialias: true, premultipliedAlpha: false },
        camera: { fov: 50, alpha: 30, beta: 38, distance: 6 }
    });
    applyRendererBackground();
    // 悬停只做提亮，选中交给编辑器自己的描边，避免两套标记打架
    // 机柜、机身这类深色外壳在 0.22 下几乎看不出反馈，提到 0.28
    state.renderer.setHighlight({ hover: { amount: 0.28 }, select: false });
    return state.renderer;
}

function worldMatrices(model, nodes = model.nodes) {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const children = new Map();
    nodes.forEach((node) => {
        if (node.parent && byId.has(node.parent)) {
            if (!children.has(node.parent)) children.set(node.parent, []);
            children.get(node.parent).push(node.id);
        }
    });
    const matrices = new Map();
    const roots = nodes.filter((node) => !node.parent || !byId.has(node.parent));

    function walk(node, parentMatrix) {
        const local = nodeMatrix(node);
        const world = parentMatrix ? multiplyMatrix(parentMatrix, local) : local;
        matrices.set(node.id, world);
        (children.get(node.id) || []).forEach((childId) => walk(byId.get(childId), world));
    }

    roots.forEach((node) => walk(node, null));
    return matrices;
}

function lerpValue(a, b, ratio) {
    return a + (b - a) * ratio;
}

function slerpQuaternion(a, b, ratio) {
    let ax = a[0], ay = a[1], az = a[2], aw = a[3];
    let bx = b[0], by = b[1], bz = b[2], bw = b[3];
    let dot = ax * bx + ay * by + az * bz + aw * bw;
    if (dot < 0) {
        bx = -bx; by = -by; bz = -bz; bw = -bw; dot = -dot;
    }
    if (dot > 0.9995) {
        const out = [ax + (bx - ax) * ratio, ay + (by - ay) * ratio, az + (bz - az) * ratio, aw + (bw - aw) * ratio];
        const length = Math.hypot(out[0], out[1], out[2], out[3]) || 1;
        return [out[0] / length, out[1] / length, out[2] / length, out[3] / length];
    }
    dot = Math.max(-1, Math.min(1, dot));
    const theta0 = Math.acos(dot);
    const theta = theta0 * ratio;
    const sin0 = Math.sin(theta0);
    const s0 = Math.sin(theta0 - theta) / sin0;
    const s1 = Math.sin(theta) / sin0;
    return [ax * s0 + bx * s1, ay * s0 + by * s1, az * s0 + bz * s1, aw * s0 + bw * s1];
}

function animationComponents(channel) {
    if (channel.path === "rotation") return 4;
    if (channel.path === "weights") {
        const keyCount = (channel.input || []).length;
        if (!keyCount) return 0;
        const valuesPerKey = (channel.output || []).length / keyCount;
        return channel.interpolation === "CUBICSPLINE" ? valuesPerKey / 3 : valuesPerKey;
    }
    return 3;
}

function animationValueAt(channel, index, cubic) {
    const components = animationComponents(channel);
    const stride = cubic ? components * 3 : components;
    const offset = index * stride + (cubic ? components : 0);
    return (channel.output || []).slice(offset, offset + components);
}

function animationTangentAt(channel, index, outgoing) {
    const components = animationComponents(channel);
    const stride = components * 3;
    const offset = index * stride + (outgoing ? components * 2 : 0);
    return (channel.output || []).slice(offset, offset + components);
}

function cubicAnimationValue(a, b, tangentA, tangentB, ratio, delta) {
    const t2 = ratio * ratio;
    const t3 = t2 * ratio;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + ratio;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const out = [];
    for (let index = 0; index < a.length; index += 1) {
        out.push(
            h00 * (a[index] || 0) +
            h10 * (tangentA[index] || 0) * delta +
            h01 * (b[index] || 0) +
            h11 * (tangentB[index] || 0) * delta
        );
    }
    return out;
}

function sampleAnimationChannel(channel, time) {
    const components = animationComponents(channel);
    const cubic = channel.interpolation === "CUBICSPLINE";
    const stride = cubic ? components * 3 : components;
    const output = channel.output || [];
    const times = channel.input || [];
    const keyCount = Math.floor(output.length / stride);
    if (!keyCount || !times.length) return null;
    if (time <= times[0] || keyCount === 1) return animationValueAt(channel, 0, cubic);
    const last = Math.min(keyCount - 1, times.length - 1);
    if (time >= times[last]) return animationValueAt(channel, last, cubic);
    let index = 0;
    while (index < last && time >= times[index + 1]) index += 1;
    const start = times[index];
    const end = times[index + 1];
    const ratio = end - start > 1e-6 ? (time - start) / (end - start) : 0;
    const clamped = Math.max(0, Math.min(1, ratio));
    const a = animationValueAt(channel, index, cubic);
    const b = animationValueAt(channel, index + 1, cubic);
    if (channel.interpolation === "STEP") return a;
    if (cubic) {
        const value = cubicAnimationValue(a, b, animationTangentAt(channel, index, true), animationTangentAt(channel, index + 1, false), clamped, end - start);
        if (channel.path === "rotation" && value.length >= 4) {
            const length = Math.hypot(value[0], value[1], value[2], value[3]) || 1;
            return [value[0] / length, value[1] / length, value[2] / length, value[3] / length];
        }
        return value;
    }
    if (channel.path === "rotation" && a.length >= 4 && b.length >= 4) return slerpQuaternion(a, b, clamped);
    return Array.from({ length: components }, (_, index) => lerpValue(a[index] || 0, b[index] || 0, clamped));
}

function activeAnimationLayers() {
    const configured = (state.animationLayers || []).filter((layer) => layer && layer.enabled !== false);
    if (configured.length) return configured;
    return [{ clip: state.animationClipIndex, weight: 1, speed: 1, offset: 0, implicit: true }];
}

function animationLayerClip(layer) {
    const clips = (state.model && state.model.animations) || [];
    const index = Math.max(0, Math.round(Number(layer && layer.clip) || 0));
    return clips[index] || null;
}

function animationLayerTime(layer, clip, time) {
    const speed = Number(layer && layer.speed);
    const offset = Number(layer && layer.offset);
    const duration = animationClipDuration(clip);
    const local = (Number.isFinite(speed) ? speed : 1) * time + (Number.isFinite(offset) ? offset : 0);
    return clamp(local, 0, duration);
}

function cloneAnimationNodes(model) {
    return model.nodes.map((node) => ({
        ...node,
        translation: node.translation ? node.translation.slice() : undefined,
        rotation: node.rotation ? node.rotation.slice() : undefined,
        scale: node.scale ? node.scale.slice() : undefined,
        matrix: node.matrix ? node.matrix.slice() : undefined,
        weights: node.weights ? node.weights.slice() : undefined
    }));
}

/**
 * 多剪辑动画层：每个层按自身速度 / 偏移取局部时间，同一个节点的同一通道
 * 按层权重做加权平均；没有配置层时回退到当前剪辑。
 */
function animationNodesAt(model, time) {
    const nodes = cloneAnimationNodes(model);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const layers = activeAnimationLayers();
    const accumulators = new Map();

    const accumulator = (nodeId, path) => {
        const nodeAccumulators = accumulators.get(nodeId) || {};
        if (!nodeAccumulators[path]) nodeAccumulators[path] = { weight: 0, value: null };
        accumulators.set(nodeId, nodeAccumulators);
        return nodeAccumulators[path];
        };

    layers.forEach((layer) => {
        const clip = animationLayerClip(layer);
        const weight = clamp(Number(layer && layer.weight) || 0, 0, 1);
        if (!clip || weight <= 0) return;
        const localTime = animationLayerTime(layer, clip, time);
        (clip.channels || []).forEach((channel) => {
            const node = byId.get(channel.node);
            if (!node) return;
            const value = sampleAnimationChannel(channel, localTime);
            if (!value) return;
            const slot = accumulator(node.id, channel.path);
            slot.weight += weight;
            if (channel.path === "rotation") {
                if (!slot.value) slot.value = [0, 0, 0, 0];
                const base = node.rotation || [0, 0, 0, 1];
                const sign = base[0] * value[0] + base[1] * value[1] + base[2] * value[2] + base[3] * value[3] < 0 ? -1 : 1;
                for (let i = 0; i < 4; i += 1) slot.value[i] += value[i] * sign * weight;
            } else {
                const length = channel.path === "weights"
                    ? Math.max((node.weights || []).length, value.length)
                    : 3;
                if (!slot.value) slot.value = new Array(length).fill(0);
                for (let i = 0; i < length; i += 1) slot.value[i] += (Number(value[i]) || 0) * weight;
            }
        });
    });

    accumulators.forEach((paths, nodeId) => {
        const node = byId.get(nodeId);
        if (!node || !Object.keys(paths).length) return;
        node.matrix = undefined;
        Object.entries(paths).forEach(([path, slot]) => {
            if (!slot.value || slot.weight <= 0) return;
            if (path === "rotation") {
                const value = slot.value.map((component) => component / slot.weight);
                const length = Math.hypot(value[0], value[1], value[2], value[3]) || 1;
                node.rotation = value.map((component) => component / length);
            } else if (path === "translation" || path === "scale") {
                node[path] = slot.value.map((component) => component / slot.weight);
            } else if (path === "weights") {
                node.weights = slot.value.map((component) => component / slot.weight);
            }
        });
    });

    return nodes;
}

function quatConjugate(quat) {
    return [-quat[0], -quat[1], -quat[2], quat[3]];
}

function quatFromUnitVectors(from, to) {
    const a = normalize3(from);
    const b = normalize3(to);
    const dotValue = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1);
    if (dotValue > 0.9999) return [0, 0, 0, 1];
    if (dotValue < -0.9999) {
        let axis = cross3([0, 1, 0], a);
        if (Math.hypot(axis[0], axis[1], axis[2]) < 1e-4) axis = cross3([1, 0, 0], a);
        axis = normalize3(axis);
        return [axis[0], axis[1], axis[2], 0];
    }
    const axis = cross3(a, b);
    return [axis[0], axis[1], axis[2], 1 + dotValue];
}

function quatLookRotation(eye, target, negate = false) {
    let forward = normalize3([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
    if (negate) forward = [-forward[0], -forward[1], -forward[2]];
    let up = [0, 1, 0];
    if (Math.abs(forward[1]) > 0.999) up = [0, 0, 1];
    const right = normalize3(cross3(up, forward));
    const correctedUp = normalize3(cross3(forward, right));
    return quatFromMatrix([
        right[0], right[1], right[2], 0,
        correctedUp[0], correctedUp[1], correctedUp[2], 0,
        forward[0], forward[1], forward[2], 0,
        0, 0, 0, 1
    ]);
}

function nodeWorldPoint(matrices, nodeId) {
    const matrix = matrices.get(nodeId);
    return matrix ? [matrix[12], matrix[13], matrix[14]] : null;
}

function applyNodeWorldRotation(model, nodes, node, desiredWorld, weight, matrices) {
    if (!node || !desiredWorld) return;
    const parent = node.parent ? nodes.find((item) => item.id === node.parent) : null;
    const parentRotation = parent && matrices.has(parent.id)
        ? quatFromMatrix(matrices.get(parent.id))
        : [0, 0, 0, 1];
    const localDesired = quatMultiply(quatConjugate(parentRotation), desiredWorld);
    node.rotation = slerpQuaternion(node.rotation || [0, 0, 0, 1], localDesired, clamp(weight, 0, 1));
    delete node.matrix;
}

function solveTwoBoneIk(model, nodes, endNode, targetNode, weight) {
    if (!endNode || !targetNode || endNode.id === targetNode.id) return false;
    const midNode = endNode.parent ? nodes.find((node) => node.id === endNode.parent) : null;
    const rootNode = midNode && midNode.parent ? nodes.find((node) => node.id === midNode.parent) : null;
    if (!midNode || !rootNode) return false;
    let matrices = worldMatrices(model, nodes);
    const root = nodeWorldPoint(matrices, rootNode.id);
    const mid = nodeWorldPoint(matrices, midNode.id);
    const end = nodeWorldPoint(matrices, endNode.id);
    const target = nodeWorldPoint(matrices, targetNode.id);
    if (!root || !mid || !end || !target) return false;
    const lengthA = Math.hypot(mid[0] - root[0], mid[1] - root[1], mid[2] - root[2]);
    const lengthB = Math.hypot(end[0] - mid[0], end[1] - mid[1], end[2] - mid[2]);
    if (lengthA < 1e-5 || lengthB < 1e-5) return false;
    const toTarget = [target[0] - root[0], target[1] - root[1], target[2] - root[2]];
    const distance = Math.max(Math.abs(lengthA - lengthB) + 1e-4, Math.min(lengthA + lengthB - 1e-4, Math.hypot(...toTarget)));
    const direction = normalize3(toTarget);
    const along = (lengthA * lengthA - lengthB * lengthB + distance * distance) / (2 * distance);
    const height = Math.sqrt(Math.max(0, lengthA * lengthA - along * along));
    // 用当前肘部相对根-目标轴的偏移确定弯曲平面，目标正对时回退到世界上方向。
    const elbowOffset = [
        mid[0] - root[0],
        mid[1] - root[1],
        mid[2] - root[2]
    ];
    const projected = elbowOffset[0] * direction[0] + elbowOffset[1] * direction[1] + elbowOffset[2] * direction[2];
    let bend = normalize3([
        elbowOffset[0] - direction[0] * projected,
        elbowOffset[1] - direction[1] * projected,
        elbowOffset[2] - direction[2] * projected
    ]);
    if (Math.hypot(bend[0], bend[1], bend[2]) < 1e-4
        || Math.abs(bend[0]) + Math.abs(bend[1]) + Math.abs(bend[2]) < 1e-4) {
        bend = normalize3(cross3(direction, [0, 1, 0]));
        if (Math.hypot(bend[0], bend[1], bend[2]) < 1e-4) bend = [0, 0, 1];
    }
    const elbow = [
        root[0] + direction[0] * along + bend[0] * height,
        root[1] + direction[1] * along + bend[1] * height,
        root[2] + direction[2] * along + bend[2] * height
    ];
    const rootWorldQuat = quatFromMatrix(matrices.get(rootNode.id));
    const rootDirection = quatFromUnitVectors([mid[0] - root[0], mid[1] - root[1], mid[2] - root[2]], [elbow[0] - root[0], elbow[1] - root[1], elbow[2] - root[2]]);
    applyNodeWorldRotation(model, nodes, rootNode, quatMultiply(rootDirection, rootWorldQuat), weight, matrices);
    matrices = worldMatrices(model, nodes);
    const newMid = nodeWorldPoint(matrices, midNode.id);
    const newEnd = nodeWorldPoint(matrices, endNode.id);
    if (!newMid || !newEnd) return true;
    const midWorldQuat = quatFromMatrix(matrices.get(midNode.id));
    const midDirection = quatFromUnitVectors([newEnd[0] - newMid[0], newEnd[1] - newMid[1], newEnd[2] - newMid[2]], [target[0] - newMid[0], target[1] - newMid[1], target[2] - newMid[2]]);
    applyNodeWorldRotation(model, nodes, midNode, quatMultiply(midDirection, midWorldQuat), weight, matrices);
    return true;
}

function applyAnimationConstraints(model, nodes) {
    const constraints = state.animationConstraints || [];
    if (!constraints.length) return nodes;
    let matrices = worldMatrices(model, nodes);
    constraints.forEach((constraint) => {
        if (!constraint || constraint.enabled === false) return;
        const weight = clamp(Number(constraint.weight) || 0, 0, 1);
        if (weight <= 0) return;
        const node = nodes.find((item) => item.id === constraint.node);
        const target = nodes.find((item) => item.id === constraint.target);
        if (!node || !target) return;
        if (constraint.type === "lookAt") {
            const eye = nodeWorldPoint(matrices, node.id);
            const targetPoint = nodeWorldPoint(matrices, target.id);
            if (!eye || !targetPoint) return;
            const desired = quatLookRotation(eye, targetPoint, node.editorHelper === "camera");
            applyNodeWorldRotation(model, nodes, node, desired, weight, matrices);
            matrices = worldMatrices(model, nodes);
        } else if (constraint.type === "copyRotation") {
            const sourceRotation = quatFromMatrix(matrices.get(target.id) || IDENTITY_MATRIX4);
            applyNodeWorldRotation(model, nodes, node, sourceRotation, weight, matrices);
            matrices = worldMatrices(model, nodes);
        } else if (constraint.type === "ik2") {
            if (solveTwoBoneIk(model, nodes, node, target, weight)) {
                matrices = worldMatrices(model, nodes);
            }
        }
    });
    return nodes;
}

function drawSkeleton(model, nodes = model.nodes) {
    if (!state.skeleton || !state.renderer || !model || !model.skins || !model.skins.length) return;
    const matrices = worldMatrices(model, nodes);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const joints = new Set();
    model.skins.forEach((skin) => (skin.joints || []).forEach((id) => joints.add(id)));
    const edges = new Set();
    // 骨线需要压在网格上方；沿视线向相机抬一点，避免被同一深度的三角形遮挡。
    const eye = state.renderer.camera && state.renderer.camera.eye ? state.renderer.camera.eye() : [0, 0, 0];
    const bounds = state.bounds;
    const bias = bounds ? Math.max(bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2], 1) * 0.035 : 0.04;
    const lifted = (point) => {
        const direction = [eye[0] - point[0], eye[1] - point[1], eye[2] - point[2]];
        const length = Math.hypot(direction[0], direction[1], direction[2]) || 1;
        return [point[0] + direction[0] / length * bias, point[1] + direction[1] / length * bias, point[2] + direction[2] / length * bias];
    };
    const palette = viewportTheme();
    joints.forEach((id) => {
        if (isNodeHidden(id)) return;
        const matrix = matrices.get(id);
        if (!matrix) return;
        const point = lifted(transformPoint(matrix, [0, 0, 0]));
        const selected = state.selectedNode === id;
        state.renderer.addPoint({
            x: point[0], y: point[1], z: point[2],
            color: selected ? palette.skeletonSelected : palette.skeleton,
            size: selected ? 8 : 6,
            opacity: 0.95,
            userData: { nodeId: id, joint: true }
        });
        let parentId = byId.get(id) && byId.get(id).parent;
        while (parentId && !joints.has(parentId)) {
            const parentNode = byId.get(parentId);
            parentId = parentNode && parentNode.parent;
        }
        if (!parentId || !matrices.has(parentId)) return;
        const edge = `${id}|${parentId}`;
        if (edges.has(edge)) return;
        edges.add(edge);
        const parentPoint = lifted(transformPoint(matrices.get(parentId), [0, 0, 0]));
        state.renderer.addLine({
            points: [parentPoint, point],
            color: state.selectedNode === id || state.selectedNode === parentId ? palette.skeletonSelected : palette.skeletonEdge,
            opacity: 0.9,
            userData: { nodeId: id, joint: true }
        });
    });
}

function updateSkeletonButton() {
    const button = $('[data-tool="skeleton"]');
    const hasSkins = Boolean(state.model && state.model.skins && state.model.skins.length);
    if (!hasSkins) state.skeleton = false;
    if (button) {
        button.hidden = !hasSkins;
        button.classList.toggle("is-active", state.skeleton);
    }
}

function vertexColorOf(data, vertexIndex, stride, factor = [1, 1, 1, 1]) {
    if (!data || stride <= 0) return null;
    const offset = vertexIndex * stride;
    if (offset + 2 >= data.length) return null;
    const normalize = (value) => Math.max(0, Math.min(1, value > 1 ? value / 255 : value));
    const r = Math.round(normalize(data[offset]) * factor[0] * 255);
    const g = Math.round(normalize(data[offset + 1]) * factor[1] * 255);
    const b = Math.round(normalize(data[offset + 2]) * factor[2] * 255);
    const alpha = stride >= 4 && offset + 3 < data.length ? normalize(data[offset + 3]) : 1;
    return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
}

function vertexColorStride(data, vertexCount) {
    if (!data || !data.length) return 0;
    if (data.length === vertexCount * 4) return 4;
    if (data.length === vertexCount * 3) return 3;
    return 4;
}

function localMeshBounds(mesh) {
    if (!mesh) return null;
    if (!state.localBounds) state.localBounds = new WeakMap();
    if (state.localBounds.has(mesh)) return state.localBounds.get(mesh);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    (mesh.primitives || []).forEach((primitive) => {
        const position = primitive.attributes && primitive.attributes.POSITION;
        if (!position || !position.length) return;
        for (let i = 0; i + 2 < position.length; i += 3) {
            min[0] = Math.min(min[0], position[i]);
            min[1] = Math.min(min[1], position[i + 1]);
            min[2] = Math.min(min[2], position[i + 2]);
            max[0] = Math.max(max[0], position[i]);
            max[1] = Math.max(max[1], position[i + 1]);
            max[2] = Math.max(max[2], position[i + 2]);
        }
    });
    const bounds = Number.isFinite(min[0]) ? { min, max } : null;
    state.localBounds.set(mesh, bounds);
    return bounds;
}

function boxCorners(box) {
    return [
        [box.min[0], box.min[1], box.min[2]], [box.max[0], box.min[1], box.min[2]],
        [box.max[0], box.max[1], box.min[2]], [box.min[0], box.max[1], box.min[2]],
        [box.min[0], box.min[1], box.max[2]], [box.max[0], box.min[1], box.max[2]],
        [box.max[0], box.max[1], box.max[2]], [box.min[0], box.max[1], box.max[2]]
    ];
}

function worldBounds(local, matrix) {
    if (!local) return null;
    const points = boxCorners(local).map((point) => transformPoint(matrix, point));
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    points.forEach((point) => {
        for (let i = 0; i < 3; i += 1) {
            min[i] = Math.min(min[i], point[i]);
            max[i] = Math.max(max[i], point[i]);
        }
    });
    return { min, max };
}

function previewMeshBounds(model, node, mesh, world, matrices) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    (mesh.primitives || []).forEach((primitive) => {
        const attributes = primitive.attributes || {};
        const morphed = morphPreviewAttributes(primitive, mesh.weights, node);
        const position = morphed.position;
        if (!position || !position.length) return;
        const skin = previewSkin(model, node, attributes, matrices);
        for (let offset = 0; offset + 2 < position.length; offset += 3) {
            const matrix = (skin && previewSkinMatrixAt(skin, offset / 3)) || world;
            const point = transformPoint(matrix, [position[offset], position[offset + 1], position[offset + 2]]);
            for (let axis = 0; axis < 3; axis += 1) {
                min[axis] = Math.min(min[axis], point[axis]);
                max[axis] = Math.max(max[axis], point[axis]);
            }
        }
    });
    return Number.isFinite(min[0]) ? { min, max } : null;
}

function selectedWorldBounds(model, nodeId, matrices) {    const byId = new Map(model.nodes.map((node) => [node.id, node]));
    const children = new Map();
    model.nodes.forEach((node) => {
        if (node.parent && byId.has(node.parent)) {
            if (!children.has(node.parent)) children.set(node.parent, []);
            children.get(node.parent).push(node);
        }
    });
    const cache = new Map();
    function walk(id) {
        if (cache.has(id)) return cache.get(id);
        const node = byId.get(id);
        if (!node) return null;
        let bounds = null;
        const mesh = node.mesh !== undefined ? model.meshes[node.mesh] : null;
        const matrix = matrices.get(id);
        if (mesh && matrix) bounds = previewMeshBounds(model, node, mesh, matrix, matrices);
        (children.get(id) || []).forEach((child) => {
            const childBounds = walk(child.id);
            if (!childBounds) return;
            if (!bounds) bounds = { min: childBounds.min.slice(), max: childBounds.max.slice() };
            else {
                for (let i = 0; i < 3; i += 1) {
                    bounds.min[i] = Math.min(bounds.min[i], childBounds.min[i]);
                    bounds.max[i] = Math.max(bounds.max[i], childBounds.max[i]);
                }
            }
        });
        cache.set(id, bounds);
        return bounds;
    }
    return walk(nodeId);
}

function drawEditorHelpers(model, matrices) {
    const renderer = state.renderer;
    if (!renderer) return;
    const palette = viewportTheme();
    const helperNodes = model.nodes.filter(isHelperNode);
    helperNodes.forEach((node) => {
        const matrix = matrices.get(node.id);
        if (!matrix) return;
        const selected = state.selectedNode === node.id;
        const color = selected ? palette.helperSelected : palette.helper;
        const opacity = selected ? 0.95 : 0.66;
        const userData = { nodeId: node.id, helper: true };
        if (node.editorHelper === "camera") {
            const localCorners = [
                [-0.22, -0.15, -0.62], [0.22, -0.15, -0.62],
                [0.22, 0.15, -0.62], [-0.22, 0.15, -0.62]
            ];
            const apex = transformPoint(matrix, [0, 0, 0]);
            const corners = localCorners.map((point) => transformPoint(matrix, point));
            [[0, 1], [1, 2], [2, 3], [3, 0]].forEach(([a, b]) => {
                renderer.addLine({ points: [corners[a], corners[b]], color, opacity, userData });
            });
            corners.forEach((corner) => {
                renderer.addLine({ points: [apex, corner], color, opacity: opacity * 0.72, userData });
            });
            renderer.addPoint({ x: apex[0], y: apex[1], z: apex[2], color, size: selected ? 6 : 4, opacity: 0.9, userData });
        } else if (node.editorHelper === "light") {
            const center = transformPoint(matrix, [0, 0, 0]);
            const rays = [
                [0.55, 0, 0], [-0.55, 0, 0], [0, 0.55, 0], [0, -0.55, 0], [0, 0, 0.55], [0, 0, -0.55],
                [0.36, 0.36, 0.36], [-0.36, -0.36, -0.36]
            ];
            rays.forEach((direction) => {
                const end = transformPoint(matrix, direction);
                renderer.addLine({ points: [center, end], color, opacity: opacity * 0.78, userData });
            });
            renderer.addPoint({ x: center[0], y: center[1], z: center[2], color: palette.lightPoint, size: selected ? 8 : 6, opacity: 0.95, userData });
        } else if (node.editorHelper === "ground" && state.grid) {
            const size = Number(node.gridSize) || 24;
            const half = size / 2;
            const level = 0.002;
            const gridOpacity = selected ? 0.55 : 0.33;
            for (let i = -half; i <= half; i += 1) {
                const p0 = transformPoint(matrix, [i, level, -half]);
                const p1 = transformPoint(matrix, [i, level, half]);
                const p2 = transformPoint(matrix, [-half, level, i]);
                const p3 = transformPoint(matrix, [half, level, i]);
                const axisLine = i === 0;
                renderer.addLine({
                    points: [p0, p1], color: axisLine ? palette.gridAxis : palette.grid,
                    opacity: axisLine ? 0.7 : gridOpacity, userData
                });
                renderer.addLine({
                    points: [p2, p3], color: axisLine ? palette.gridAxis : palette.grid,
                    opacity: axisLine ? 0.7 : gridOpacity, userData
                });
            }
        }
    });
}

function drawSelectionOverlay(model, matrices) {
    const selected = selectedNodeInfo();
    state.selectionLabelPoint = null;
    state.selectionGizmoPoint = null;
    state.selectionPivotPoint = null;
    if (!selected) return;
    const renderer = state.renderer;
    if (!renderer) return;
    const palette = viewportTheme();
    const bounds = selectedWorldBounds(model, selected.id, matrices);
    if (bounds) {
        const corners = boxCorners(bounds);
        const edges = [
            [0, 1], [1, 2], [2, 3], [3, 0],
            [4, 5], [5, 6], [6, 7], [7, 4],
            [0, 4], [1, 5], [2, 6], [3, 7]
        ];
        edges.forEach(([a, b]) => {
            renderer.addLine({ points: [corners[a], corners[b]], color: palette.selection, opacity: 0.95, userData: { editorOverlay: true } });
        });
        corners.forEach((point) => {
            renderer.addPoint({ x: point[0], y: point[1], z: point[2], color: palette.selectionPoint, size: 3, opacity: 0.95, userData: { editorOverlay: true } });
        });
        const center = [
            (bounds.min[0] + bounds.max[0]) / 2,
            (bounds.min[1] + bounds.max[1]) / 2,
            (bounds.min[2] + bounds.max[2]) / 2
        ];
        state.selectionLabelPoint = [center[0], bounds.max[1], center[2]];
        state.selectionGizmoPoint = center;
    }
    const matrix = matrices.get(selected.id);
    if (matrix) {
        state.selectionPivotPoint = transformPoint(matrix, [0, 0, 0]);
        if (!bounds) state.selectionGizmoPoint = state.selectionPivotPoint;
        if (!bounds) state.selectionLabelPoint = state.selectionPivotPoint;
    }
}

function updateAxisWidget() {
    const widget = $("#axis-widget");
    if (!widget) return;
    const renderer = state.renderer;
    if (!renderer) {
        widget.hidden = true;
        return;
    }
    widget.hidden = false;
    const size = widget.clientWidth || 104;
    const center = size / 2;
    const radius = size * 0.335;
    const svg = $("#axis-lines");
    if (svg) svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    // 方向球只表达相机朝向，取轨道中心而不是模型包围盒中心；
    // 模型整体偏移时，轴方向不会被透视带偏。
    const originPoint = renderer.camera.center.slice();
    const origin = renderer.camera.project(originPoint[0], originPoint[1], originPoint[2]);
    const axes = [
        ["x", [1, 0, 0], false],
        ["neg-x", [-1, 0, 0], true],
        ["y", [0, 1, 0], false],
        ["neg-y", [0, -1, 0], true],
        ["z", [0, 0, 1], false],
        ["neg-z", [0, 0, -1], true]
    ].map(([key, vector, negative]) => {
        const point = renderer.camera.project(
            originPoint[0] + vector[0],
            originPoint[1] + vector[1],
            originPoint[2] + vector[2]
        );
        const dx = point[0] - origin[0];
        const dy = point[1] - origin[1];
        return { key, negative, dx, dy, length: Math.hypot(dx, dy) };
    });
    // 用统一缩放而不是逐个方向归一化：正对相机的轴会自然收缩到中心，
    // 不会因为归一化被硬推到圆周上。
    const maxLength = Math.max(1, ...axes.map((axis) => axis.length));
    const scale = radius / maxLength;
    axes.forEach(({ key, negative, dx, dy, length }) => {
        const ball = widget.querySelector(`[data-axis-ball="${key}"]`);
        if (!ball) return;
        const x = center + dx * scale;
        const y = center + dy * scale;
        const diameter = Math.max(12, size * (negative ? 0.16 : 0.185));
        ball.style.width = `${diameter}px`;
        ball.style.height = `${diameter}px`;
        ball.style.left = `${x}px`;
        ball.style.top = `${y}px`;
        ball.style.opacity = "1";
        if (!negative) {
            const line = widget.querySelector(`[data-axis-line="${key}"]`);
            if (line) {
                line.style.display = length * scale > 2 ? "" : "none";
                line.setAttribute("x1", `${center}`);
                line.setAttribute("y1", `${center}`);
                line.setAttribute("x2", `${x}`);
                line.setAttribute("y2", `${y}`);
            }
        }
    });
}

const AXIS_VIEWS = {
    "x": { alpha: 0, beta: 90 },
    "neg-x": { alpha: 0, beta: -90 },
    "y": { alpha: 82, beta: 0 },
    "neg-y": { alpha: -82, beta: 0 },
    "z": { alpha: 0, beta: 0 },
    "neg-z": { alpha: 0, beta: 180 },
    "iso": { alpha: 30, beta: 38 }
};

function alignView(key) {
    const renderer = state.renderer;
    const preset = AXIS_VIEWS[key];
    if (!renderer || !preset) return;
    renderer.camera.alpha = preset.alpha;
    renderer.camera.beta = preset.beta;
    renderer.camera.update();
    renderer.render();
    updateSelectionLabel();
}

function initAxisWidget() {
    const widget = $("#axis-widget");
    if (!widget) return;
    const activate = (event) => {
        if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        if (event.type === "click" || event.key === "Enter" || event.key === " ") {
            alignView(event.currentTarget.dataset.axisBall || "iso");
        }
    };
    widget.querySelectorAll("[data-axis-ball]").forEach((ball) => {
        ball.addEventListener("click", activate);
        ball.addEventListener("keydown", activate);
    });
    const origin = widget.querySelector(".axis-origin");
    if (origin) {
        origin.addEventListener("click", activate);
        origin.addEventListener("keydown", activate);
    }
}

function updateSelectionLabel() {
    updateAxisWidget();
    const label = $("#selection-label");
    const gizmo = $("#selection-gizmo");
    const selected = selectedNodeInfo();
    const renderer = state.renderer;
    const hide = () => {
        if (label) label.hidden = true;
        if (gizmo) gizmo.hidden = true;
    };
    if (!selected || !renderer) {
        hide();
        return;
    }
    const visible = (point) => {
        if (!point) return null;
        const projected = renderer.camera.project(point[0], point[1], point[2]);
        if (projected[2] < -1 || projected[2] > 1) return null;
        if (projected[0] < -30 || projected[0] > renderer.width + 30 || projected[1] < -30 || projected[1] > renderer.height + 30) return null;
        return projected;
    };
    const labelPoint = visible(state.selectionLabelPoint);
    const gizmoPoint = visible(state.selectionGizmoPoint);
    if (label) {
        if (!labelPoint) label.hidden = true;
        else {
            const name = $("#selection-name");
            if (name) name.textContent = selected.name || selected.id;
            label.style.left = `${labelPoint[0]}px`;
            label.style.top = `${labelPoint[1]}px`;
            label.hidden = false;
        }
    }
    if (gizmo) {
        if (!gizmoPoint || state.tool === "select") gizmo.hidden = true;
        else {
            gizmo.style.left = `${gizmoPoint[0]}px`;
            gizmo.style.top = `${gizmoPoint[1]}px`;
            gizmo.hidden = false;
        }
    }
    updateTransformGizmo();
}

function morphPreviewAttributes(primitive, meshWeights, node) {
    const basePosition = primitive.attributes && primitive.attributes.POSITION;
    const baseNormal = primitive.attributes && primitive.attributes.NORMAL;
    const targets = primitive.targets || [];
    const weights = (node && node.weights && node.weights.length) ? node.weights : (meshWeights || []);
    if (!basePosition || !targets.length || !weights.length) {
        return { position: basePosition, normal: baseNormal };
    }
    let position = basePosition;
    let normal = baseNormal;
    targets.forEach((target, targetIndex) => {
        const weight = Number(weights[targetIndex]) || 0;
        if (!weight) return;
        if (target.POSITION && target.POSITION.length) {
            if (position === basePosition) position = new Float32Array(basePosition);
            for (let i = 0; i < position.length && i < target.POSITION.length; i += 1) {
                position[i] += target.POSITION[i] * weight;
            }
        }
        if (target.NORMAL && target.NORMAL.length && baseNormal) {
            if (normal === baseNormal) normal = new Float32Array(baseNormal);
            for (let i = 0; i < normal.length && i < target.NORMAL.length; i += 1) {
                normal[i] += target.NORMAL[i] * weight;
            }
        }
    });
    return { position, normal };
}

const IDENTITY_MATRIX4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function previewSkin(model, node, attributes, matrices) {
    if (node.skin === undefined || !model.skins || !model.skins[node.skin]) return null;
    const skin = model.skins[node.skin];
    if (!skin || !skin.joints || !skin.joints.length) return null;
    const sets = [];
    for (let index = 0; index < 2; index += 1) {
        const joints = attributes[index === 0 ? "JOINTS_0" : "JOINTS_1"];
        const weights = attributes[index === 0 ? "WEIGHTS_0" : "WEIGHTS_1"];
        if (!joints || !weights || !joints.length || joints.length % 4 !== 0 || joints.length !== weights.length) continue;
        sets.push({ joints, weights });
    }
    if (!sets.length) return null;
    const meshWorld = matrices.get(node.id);
    const inverseMeshWorld = meshWorld ? invertMatrix(meshWorld) : null;
    const jointMatrices = skin.joints.map((jointId, index) => {
        const jointWorld = matrices.get(jointId) || IDENTITY_MATRIX4;
        const inverseBind = skin.inverseBindMatrices && skin.inverseBindMatrices[index];
        const skinned = inverseBind && inverseBind.length === 16 ? multiplyMatrix(jointWorld, inverseBind) : jointWorld;
        return inverseMeshWorld ? multiplyMatrix(inverseMeshWorld, skinned) : skinned;
    });
    return { sets, jointMatrices };
}

function previewSkinMatrixAt(skin, vertexIndex) {
    const offset = vertexIndex * 4;
    const blended = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    let total = 0;
    skin.sets.forEach((set) => {
        if (offset + 3 >= set.joints.length) return;
        for (let i = 0; i < 4; i += 1) {
            const weight = Number(set.weights[offset + i]) || 0;
            if (weight <= 0) continue;
            const jointIndex = Math.round(Number(set.joints[offset + i]));
            const matrix = skin.jointMatrices[jointIndex];
            if (!matrix) continue;
            total += weight;
            for (let k = 0; k < 16; k += 1) blended[k] += matrix[k] * weight;
        }
    });
    if (total <= 0) return null;
    for (let k = 0; k < 16; k += 1) blended[k] /= total;
    return blended;
}

function sceneLightNode(nodes) {
    const lights = (nodes || []).filter((node) => node.editorHelper === "light" && !isNodeHidden(node.id));
    if (state.mainLightId) {
        const main = lights.find((node) => node.id === state.mainLightId);
        if (main) return main;
    }
    return lights[0] || null;
}

function applySceneLight(nodes, matrices) {
    const renderer = state.renderer;
    if (!renderer) return;
    const light = sceneLightNode(nodes);
    if (!light) {
        renderer.setLight({ ambient: 0.55, intensity: 0.65, direction: [0.4, 0.75, 0.5], color: [1, 1, 1] });
        return;
    }
    const matrix = matrices.get(light.id);
    const point = matrix ? [matrix[12], matrix[13], matrix[14]] : [0, 0, 0];
    const length = Math.hypot(point[0], point[1], point[2]);
    const direction = length > 1e-5 ? [point[0] / length, point[1] / length, point[2] / length] : [0.4, 0.75, 0.5];
    const color = Array.isArray(light.light && light.light.color) ? light.light.color : [1, 1, 1];
    renderer.setLight({
        ambient: light.light && light.light.ambient !== undefined ? Number(light.light.ambient) : 0.55,
        intensity: light.light && light.light.intensity !== undefined ? Number(light.light.intensity) : 1,
        direction,
        color
    });
}

function renderModel(resetCamera = false, options = {}) {
    if (!state.model) return;
    const keepAnimation = Boolean(options.keepAnimation);
    const resumeAnimation = !keepAnimation && state.animationMode ? state.animationTime : null;
    if (!keepAnimation && state.animationMode) stopAnimationPreview(false);
    const renderer = ensureRenderer();
    applyRendererBackground();
    renderer.begin();

    const model = state.model;
    const documentNodes = options.nodes || model.nodes;
    const matrices = worldMatrices(model, documentNodes);
    applySceneLight(documentNodes, matrices);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    let triangles = 0;
    let drawCalls = 0;
    state.lines = 0;
    state.points = 0;

    documentNodes.forEach((node, nodeIndex) => {
        if (isNodeHidden(node.id)) return;
        if (node.mesh === undefined || node.mesh === null) return;
        // Ground 只画网格线，不绘制实体平面，避免深色地面盖住主题背景。
        if (node.editorHelper === "ground") return;
        const mesh = model.meshes[node.mesh];
        if (!mesh) return;
        const world = matrices.get(node.id);
        if (!world) return;
        const determinant = matrixDeterminant(world);
        const editorHelper = isHelperNode(node);
        const includePoint = editorHelper ? () => {} : (point) => {
            min[0] = Math.min(min[0], point[0]);
            min[1] = Math.min(min[1], point[1]);
            min[2] = Math.min(min[2], point[2]);
            max[0] = Math.max(max[0], point[0]);
            max[1] = Math.max(max[1], point[1]);
            max[2] = Math.max(max[2], point[2]);
        };

        mesh.primitives.forEach((primitive, primitiveIndex) => {
            const mode = primitive.mode || "triangles";
            const attributes = primitive.attributes || {};
            const morphed = morphPreviewAttributes(primitive, mesh.weights, node);
            const position = morphed.position;
            const normalData = morphed.normal;
            if (!position || !position.length) return;
            const skin = previewSkin(model, node, attributes, matrices);
            const colorData = attributes.COLOR_0;
            const colorStride = vertexColorStride(colorData, position.length / 3);
            const material = model.materials && model.materials[primitive.material];
            const textureIndex = material && material.baseColorTexture !== undefined ? material.baseColorTexture : undefined;
            const texture = textureIndex !== undefined && model.textures ? model.textures[textureIndex] : null;
            const textureSource = texture && texture.source ? texture.source : null;
            const uvData = textureSource && attributes.TEXCOORD_0 ? attributes.TEXCOORD_0 : null;
            const factor = previewMaterialFactor(material);
            const color = factorToCssHex(factor);
            const opacity = materialOpacity(material);
            const userData = {
                nodeId: node.id,
                nodeName: node.name,
                mesh: node.mesh,
                primitive: primitiveIndex,
                mode
            };
            let indices = primitive.indices && primitive.indices.length
                ? Array.from(primitive.indices)
                : Array.from({ length: position.length / 3 }, (_, i) => i);

            if (mode === "points") {
                let points = 0;
                indices.forEach((vertexIndex) => {
                    const p = vertexIndex * 3;
                    if (p + 2 >= position.length) return;
                    const point = transformPoint((skin && previewSkinMatrixAt(skin, vertexIndex)) || world, [position[p], position[p + 1], position[p + 2]]);
                    includePoint(point);
                    renderer.addPoint({
                        x: point[0], y: point[1], z: point[2],
                        color: vertexColorOf(colorData, vertexIndex, colorStride, factor) || color,
                        opacity,
                        size: primitive.pointSize || 3,
                        seriesIndex: nodeIndex,
                        dataIndex: primitiveIndex,
                        userData
                    });
                    points += 1;
                });
                state.points += editorHelper ? 0 : points;
                if (points && !editorHelper) drawCalls += 1;
                return;
            }

            if (mode === "lines") {
                let lines = 0;
                for (let i = 0; i + 1 < indices.length; i += 2) {
                    const a = indices[i] * 3;
                    const b = indices[i + 1] * 3;
                    if (a + 2 >= position.length || b + 2 >= position.length) continue;
                    const p0 = transformPoint((skin && previewSkinMatrixAt(skin, indices[i])) || world, [position[a], position[a + 1], position[a + 2]]);
                    const p1 = transformPoint((skin && previewSkinMatrixAt(skin, indices[i + 1])) || world, [position[b], position[b + 1], position[b + 2]]);
                    includePoint(p0);
                    includePoint(p1);
                    const colorA = vertexColorOf(colorData, indices[i], colorStride, factor);
                    const colorB = vertexColorOf(colorData, indices[i + 1], colorStride, factor);
                    renderer.addLine({
                        points: [p0, p1], color,
                        colors: colorA && colorB ? [colorA, colorB] : undefined,
                        opacity,
                        seriesIndex: nodeIndex,
                        dataIndex: primitiveIndex,
                        userData
                    });
                    lines += 1;
                }
                state.lines += editorHelper ? 0 : lines;
                if (lines && !editorHelper) drawCalls += 1;
                return;
            }

            if (determinant < 0) {
                for (let i = 0; i + 2 < indices.length; i += 3) {
                    const swap = indices[i + 1];
                    indices[i + 1] = indices[i + 2];
                    indices[i + 2] = swap;
                }
            }

            const vertices = [];
            const normals = [];
            const uvs = [];
            const colors = [];
            for (let i = 0; i < indices.length; i += 1) {
                const vertexIndex = indices[i];
                const p = vertexIndex * 3;
                if (p + 2 >= position.length) continue;
                const matrix = (skin && previewSkinMatrixAt(skin, vertexIndex)) || world;
                const point = transformPoint(matrix, [position[p], position[p + 1], position[p + 2]]);
                vertices.push(point);
                if (colorData) colors.push(vertexColorOf(colorData, vertexIndex, colorStride, factor) || color);
                includePoint(point);
                if (normalData && normalData.length >= p + 3) {
                    normals.push(transformNormal(matrix, [normalData[p], normalData[p + 1], normalData[p + 2]]));
                }
                if (uvData && uvData.length >= vertexIndex * 2 + 2) {
                    uvs.push([uvData[vertexIndex * 2], uvData[vertexIndex * 2 + 1]]);
                }
            }

            if (vertices.length % 3 !== 0 || vertices.length === 0) return;
            if (!editorHelper) triangles += vertices.length / 3;
            if (!editorHelper) drawCalls += 1;
            renderer.addMesh({
                vertices,
                normals: normals.length ? normals : undefined,
                uvs: uvData && uvs.length ? uvs : undefined,
                texture: uvData && uvs.length ? textureSource : undefined,
                colors: colors.length === vertices.length ? colors : undefined,
                color,
                opacity,
                seriesIndex: nodeIndex,
                dataIndex: primitiveIndex,
                userData
            });
        });
    });

    if (Number.isFinite(min[0]) && Number.isFinite(max[0])) {
        state.bounds = { min, max };
        if (resetCamera || !state.fitDistance) fitCamera(min, max);
    } else {
        state.bounds = null;
        if (resetCamera) {
            renderer.camera.center = [0, 0.5, 0];
            renderer.camera.distance = 6;
            renderer.camera.alpha = 30;
            renderer.camera.beta = 38;
            state.fitDistance = 0;
        }
    }

    drawEditorHelpers(model, matrices);
    drawSelectionOverlay(model, matrices);
    drawSkeleton(model, documentNodes);
    state.triangles = triangles;
    state.drawCalls = drawCalls;
    renderer.render();
    updateSelectionLabel();
    reapplyHover();
    if (resumeAnimation !== null) enterAnimationPreview(resumeAnimation, true);
}

// 场景每次重建都会换掉图元引用，悬停高亮要在重建后重新套一次
function reapplyHover() {
    const renderer = state.renderer;
    const pointer = state.hoverPointer;
    if (!renderer || !pointer || !renderer.hover) return;
    renderer.hover(pointer[0], pointer[1]);
}

function fitCamera(boundsMin, boundsMax, preserveAngles = false) {
    const renderer = state.renderer;
    if (!renderer) return;
    const center = [
        (boundsMin[0] + boundsMax[0]) / 2,
        (boundsMin[1] + boundsMax[1]) / 2,
        (boundsMin[2] + boundsMax[2]) / 2
    ];
    const radius = Math.max(
        Math.hypot(
            (boundsMax[0] - boundsMin[0]) / 2,
            (boundsMax[1] - boundsMin[1]) / 2,
            (boundsMax[2] - boundsMin[2]) / 2
        ),
        0.5
    );
    const fov = (renderer.camera.fov || 50) * Math.PI / 180;
    const distance = Math.max(7, radius / Math.sin(fov / 2) * 1.5);
    state.fitDistance = distance;
    renderer.camera.center = center;
    renderer.camera.distance = distance;
    if (!preserveAngles) {
        renderer.camera.alpha = 30;
        renderer.camera.beta = 38;
    }
}

function resizeRenderer() {
    if (!state.renderer) return;
    const wrap = $("#drop-zone");
    if (!wrap) return;
    state.renderer.resize(Math.max(1, wrap.clientWidth), Math.max(1, wrap.clientHeight));
    if (state.animationMode) renderAnimationFrame();
    else {
        state.renderer.render();
        updateSelectionLabel();
    }
}

/* ------------------------------ animation ------------------------------ */

function animationKeyDuration(clip) {
    let duration = 0;
    (clip && clip.channels || []).forEach((channel) => {
        const input = channel.input || [];
        const last = input.length ? input[input.length - 1] : 0;
        if (last > duration) duration = last;
    });
    return duration;
}

function animationClipDuration(clip) {
    const declared = Number(clip && clip.duration) || 0;
    const lastKey = animationKeyDuration(clip);
    // 剪辑可以声明比最后关键帧更长的时长；空剪辑默认 1 秒，便于先移动播放头再插帧。
    if (declared > 0) return Math.max(declared, lastKey);
    return lastKey > 0 ? lastKey : 1;
}

const ANIMATION_PATHS = ["translation", "rotation", "scale"];

function animationValueForNode(node, path) {
    if (!node) return null;
    if (path === "rotation") return node.rotation ? node.rotation.slice() : [0, 0, 0, 1];
    if (path === "translation") return node.translation ? node.translation.slice() : [0, 0, 0];
    if (path === "scale") return node.scale ? node.scale.slice() : [1, 1, 1];
    return null;
}

function animationStride(channel) {
    if (channel.path === "weights") {
        const count = (channel.input || []).length;
        return count ? (channel.output || []).length / count : 0;
    }
    const components = channel.path === "rotation" ? 4 : 3;
    return channel.interpolation === "CUBICSPLINE" ? components * 3 : components;
}

function animationNearestKeyIndex(channel, time) {
    const input = channel.input || [];
    if (!input.length) return -1;
    let best = 0;
    let distance = Infinity;
    input.forEach((value, index) => {
        const delta = Math.abs(value - time);
        if (delta < distance) {
            distance = delta;
            best = index;
        }
    });
    return best;
}

function upsertAnimationKeyframe(channel, time, value) {
    // 撤销恢复会把通道数组还原成 Float32Array；编辑前统一转成可 splice 的普通数组。
    channel.input = Array.from(channel.input || []);
    channel.output = Array.from(channel.output || []);
    const input = channel.input;
    const output = channel.output;
    const cubic = channel.interpolation === "CUBICSPLINE";
    const components = channel.path === "rotation"
        ? 4
        : channel.path === "weights"
            ? (animationComponents(channel) || value.length)
            : 3;
    const stride = cubic ? components * 3 : components;
    const epsilon = 0.002;
    const index = animationNearestKeyIndex(channel, time);
    const close = index >= 0 && Math.abs(input[index] - time) <= epsilon;
    const keyValue = cubic
        ? [...new Array(components).fill(0), ...value.slice(0, components), ...new Array(components).fill(0)]
        : value.slice(0, components);
    if (close) {
        for (let i = 0; i < stride; i += 1) output[index * stride + i] = keyValue[i] || 0;
        return index;
    }
    let insertAt = input.findIndex((item) => item > time);
    if (insertAt < 0) insertAt = input.length;
    input.splice(insertAt, 0, time);
    output.splice(insertAt * stride, 0, ...keyValue);
    return insertAt;
}

function convertAnimationChannelInterpolation(channel, interpolation) {
    const next = interpolation === "CUBICSPLINE" ? "CUBICSPLINE" : interpolation === "STEP" ? "STEP" : "LINEAR";
    if (channel.interpolation === next) return;
    const count = (channel.input || []).length;
    const components = channel.path === "rotation" ? 4 : channel.path === "weights" ? animationComponents(channel) : 3;
    const current = channel.interpolation || "LINEAR";
    const output = [];
    for (let index = 0; index < count; index += 1) {
        const value = animationValueAt(channel, index, current === "CUBICSPLINE");
        if (next === "CUBICSPLINE") {
            output.push(...new Array(components).fill(0), ...value, ...new Array(components).fill(0));
        } else {
            output.push(...value);
        }
    }
    channel.output = output;
    channel.interpolation = next;
}

function selectedAnimationClip() {
    if (!state.model || !state.model.animations) return null;
    return state.model.animations[state.animationClipIndex] || null;
}

function insertAnimationKeyframe() {
    const clip = selectedAnimationClip();
    const node = selectedNodeInfo();
    if (!clip) {
        toast("当前模型没有动画剪辑，先导入带动画的模型。", 3200);
        return;
    }
    if (!node) {
        toast("先在层级里选中一个节点，再插入关键帧。", 3200);
        return;
    }
    if (isNodeLocked(node.id)) {
        toast("节点已锁定，无法插入关键帧。", 2800);
        return;
    }
    const time = Math.max(0, state.animationTime);
    const animated = animationNodesAt(state.model, time).find((item) => item.id === node.id) || node;
    clip.channels = clip.channels || [];
    ANIMATION_PATHS.forEach((path) => {
        const value = animationValueForNode(animated, path);
        let channel = clip.channels.find((item) => item.node === node.id && item.path === path);
        if (!channel) {
            channel = { node: node.id, path, interpolation: "LINEAR", input: [], output: [] };
            clip.channels.push(channel);
        }
        if (channel.interpolation === "CUBICSPLINE") channel.output = channel.output || [];
        upsertAnimationKeyframe(channel, time, value);
    });
    pushHistory("插入关键帧");
    updateAnimationUI(true);
    renderModel(false);
    toast(`已在 ${time.toFixed(2)}s 为「${node.name || node.id}」插入 TRS 关键帧。`);
}

function nodeMorphTargetCount(node) {
    const info = selectedMeshInfo(node);
    if (!info || !info.mesh) return 0;
    return (info.mesh.primitives || []).reduce((count, primitive) => (
        Math.max(count, (primitive.targets || []).length)
    ), 0);
}

function nodeMorphWeights(node) {
    const info = selectedMeshInfo(node);
    const count = nodeMorphTargetCount(node);
    if (!info || !info.mesh || !count) return [];
    const source = node.weights && node.weights.length
        ? node.weights
        : (info.mesh.weights || []);
    return new Array(count).fill(0).map((_, index) => Number(source[index]) || 0);
}

function insertAnimationWeightsKeyframe() {
    const clip = selectedAnimationClip();
    const node = selectedNodeInfo();
    if (!clip) {
        toast("当前模型没有动画剪辑，先导入带动画的模型。", 3200);
        return;
    }
    if (!node) {
        toast("先在层级里选中一个节点，再插入权重关键帧。", 3200);
        return;
    }
    if (isNodeLocked(node.id)) {
        toast("节点已锁定，无法插入关键帧。", 2800);
        return;
    }
    const count = nodeMorphTargetCount(node);
    if (!count) {
        toast("选中节点没有 Morph target，无法插入 weights 关键帧。", 3200);
        return;
    }
    const time = Math.max(0, state.animationTime);
    const animated = animationNodesAt(state.model, time).find((item) => item.id === node.id) || node;
    const weights = nodeMorphWeights(animated);
    clip.channels = clip.channels || [];
    let channel = clip.channels.find((item) => item.node === node.id && item.path === "weights");
    if (!channel) {
        channel = { node: node.id, path: "weights", interpolation: "LINEAR", input: [], output: [] };
        clip.channels.push(channel);
    }
    upsertAnimationKeyframe(channel, time, weights);
    pushHistory("插入 Morph 关键帧");
    updateAnimationUI(true);
    renderModel(false);
    toast(`已在 ${time.toFixed(2)}s 为「${node.name || node.id}」插入 ${count} 个 Morph 权重关键帧。`);
}

function deleteAnimationKeyframe() {
    const clip = selectedAnimationClip();
    const node = selectedNodeInfo();
    if (!clip || !node) {
        toast("先选中节点和动画剪辑。", 3000);
        return;
    }
    if (isNodeLocked(node.id)) {
        toast("节点已锁定，无法删除关键帧。", 2800);
        return;
    }
    const time = Math.max(0, state.animationTime);
    let removed = 0;
    (clip.channels || []).forEach((channel) => {
        if (channel.node !== node.id) return;
        const index = animationNearestKeyIndex(channel, time);
        if (index < 0 || Math.abs((channel.input || [])[index] - time) > 0.02) return;
        const stride = animationStride(channel);
        channel.input = Array.from(channel.input || []);
        channel.output = Array.from(channel.output || []);
        channel.input.splice(index, 1);
        if (stride > 0) channel.output.splice(index * stride, stride);
        removed += 1;
    });
    clip.channels = (clip.channels || []).filter((channel) => (channel.input || []).length > 0);
    if (!removed) {
        toast(`当前时间附近没有「${node.name || node.id}」的关键帧。`, 3000);
        return;
    }
    pushHistory("删除关键帧");
    updateAnimationUI(true);
    renderModel(false);
    toast(`已删除「${node.name || node.id}」在 ${time.toFixed(2)}s 附近的 ${removed} 个通道关键帧。`);
}

function setSelectedAnimationInterpolation(interpolation) {
    const clip = selectedAnimationClip();
    const node = selectedNodeInfo();
    if (!clip || !node) return;
    if (isNodeLocked(node.id)) {
        toast("节点已锁定，无法修改插值。", 2600);
        return;
    }
    const channels = (clip.channels || []).filter((channel) => channel.node === node.id);
    if (!channels.length) {
        toast("选中节点在该剪辑里还没有动画通道。", 2800);
        return;
    }
    channels.forEach((channel) => convertAnimationChannelInterpolation(channel, interpolation));
    pushHistory("修改插值");
    renderModel(false);
    updateAnimationUI();
}

function createAnimationClip() {
    if (!state.model) return;
    state.model.animations = state.model.animations || [];
    const name = `动画 ${state.model.animations.length + 1}`;
    state.model.animations.push({ name, duration: 1, channels: [] });
    state.animationClipIndex = state.model.animations.length - 1;
    state.animationTime = 0;
    stopAnimationPreview(false);
    pushHistory(`新建剪辑 ${name}`);
    updateAllUI();
    renderModel(false);
    toast(`已新建空剪辑「${name}」，选中节点后用「插帧」添加通道。`);
}

function uniqueAnimationClipName(base) {
    const names = new Set((state.model && state.model.animations || []).map((clip) => clip.name));
    if (!names.has(base)) return base;
    let index = 2;
    while (names.has(`${base} ${index}`)) index += 1;
    return `${base} ${index}`;
}

function cloneAnimationClip(clip) {
    return {
        ...clip,
        channels: (clip.channels || []).map((channel) => ({
            ...channel,
            input: Array.from(channel.input || []),
            output: Array.from(channel.output || [])
        }))
    };
}

function duplicateAnimationClip() {
    const clip = selectedAnimationClip();
    if (!clip) {
        toast("当前没有可复制的动画剪辑。", 2800);
        return;
    }
    const copy = cloneAnimationClip(clip);
    copy.name = uniqueAnimationClipName(`${clip.name || "动画"} 副本`);
    state.model.animations.push(copy);
    state.animationClipIndex = state.model.animations.length - 1;
    state.animationTime = 0;
    stopAnimationPreview(false);
    pushHistory(`复制剪辑 ${copy.name}`);
    updateAllUI();
    renderModel(false);
    toast(`已复制剪辑为「${copy.name}」。`);
}

function openAnimationClipDialog() {
    const clip = selectedAnimationClip();
    const dialog = $("#animation-clip-dialog");
    const input = $("#animation-clip-name-input");
    if (!clip || !dialog || !input) return;
    input.value = clip.name || `动画 ${state.animationClipIndex + 1}`;
    dialog.hidden = false;
    input.focus();
    input.select();
}

function closeAnimationClipDialog() {
    const dialog = $("#animation-clip-dialog");
    if (dialog) dialog.hidden = true;
}

function applyAnimationClipName() {
    const clip = selectedAnimationClip();
    const input = $("#animation-clip-name-input");
    if (!clip || !input) return;
    const next = String(input.value || "").trim().slice(0, 80) || `动画 ${state.animationClipIndex + 1}`;
    if (next !== clip.name) {
        clip.name = next;
        pushHistory("重命名剪辑");
    }
    closeAnimationClipDialog();
    updateAnimationUI(true);
    renderModel(false);
    toast(`剪辑已重命名为「${clip.name}」。`);
}

function setAnimationClipDuration(value) {
    const clip = selectedAnimationClip();
    if (!clip) return;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        toast("剪辑时长必须是大于 0 的秒数。", 2800);
        updateAnimationUI(true);
        return;
    }
    const lastKey = animationKeyDuration(clip);
    const next = Math.max(0.01, Math.min(3600, parsed));
    if (next < lastKey - 0.001) {
        toast(`时长不能短于最后一个关键帧 ${lastKey.toFixed(2)}s。`, 3000);
        updateAnimationUI(true);
        return;
    }
    if (Math.abs((Number(clip.duration) || 0) - next) < 0.001 && clip.duration !== undefined) {
        updateAnimationUI(true);
        return;
    }
    clip.duration = next;
    pushHistory("修改剪辑时长");
    if (state.animationMode && state.animationTime > next) {
        state.animationTime = next;
    }
    if (state.animationMode) renderAnimationFrame();
    else renderModel(false);
    updateAnimationUI(true);
    toast(`剪辑时长已设为 ${next.toFixed(2)}s。`);
}

function deleteAnimationClip() {
    if (!state.model || !state.model.animations || !state.model.animations.length) return;
    const index = Math.max(0, Math.min(state.animationClipIndex, state.model.animations.length - 1));
    const clip = state.model.animations[index];
    state.model.animations.splice(index, 1);
    state.animationLayers = (state.animationLayers || [])
        .filter((layer) => Number(layer.clip) !== index)
        .map((layer) => ({ ...layer, clip: Number(layer.clip) > index ? Number(layer.clip) - 1 : Number(layer.clip) }));
    state.animationConstraints = state.animationConstraints || [];
    state.animationClipIndex = Math.max(0, Math.min(index, state.model.animations.length - 1));
    state.animationTime = 0;
    stopAnimationPreview(false);
    pushHistory(`删除剪辑 ${clip.name || index + 1}`);
    updateAllUI();
    renderModel(false);
    toast(`已删除剪辑「${clip.name || `动画 ${index + 1}`}」。`);
}

/* ------------------------------ keyframe & curve editor ------------------------------ */

const CURVE_PATH_LABELS = { translation: "位移", rotation: "旋转", scale: "缩放", weights: "权重" };
const CURVE_COMPONENT_LABELS = { translation: ["X", "Y", "Z"], rotation: ["X°", "Y°", "Z°"], scale: ["X", "Y", "Z"] };

function animationCurveChannels() {
    const clip = selectedAnimationClip();
    const node = selectedNodeInfo();
    if (!clip || !node) return [];
    return (clip.channels || []).filter((channel) => channel.node === node.id && (channel.input || []).length > 0);
}

function animationCurveChannel() {
    return animationCurveChannels().find((channel) => channel.path === state.curvePath) || null;
}

function animationCurveComponents(channel) {
    // 曲线按欧拉角展示旋转，四元数第 4 个分量不作为可编辑轴。
    return channel.path === "rotation" ? 3 : animationComponents(channel);
}

function animationCurveAxisLabel(path, component) {
    if (path === "weights") return `权重 ${component + 1}`;
    return `${CURVE_PATH_LABELS[path] || path} ${(CURVE_COMPONENT_LABELS[path] || [])[component] || component}`;
}

function animationKeyframeBucket(time) {
    return Math.round((Number(time) || 0) * 1000);
}

function animationNodeKeyTimes(node) {
    const rows = new Map();
    animationCurveChannels().forEach((channel) => {
        (channel.input || []).forEach((time) => {
            const bucket = animationKeyframeBucket(time);
            if (!rows.has(bucket)) rows.set(bucket, { time: Number(time), paths: new Set() });
            const row = rows.get(bucket);
            row.time = Math.min(row.time, Number(time));
            row.paths.add(channel.path);
        });
    });
    return [...rows.values()].sort((a, b) => a.time - b.time);
}

function sortAnimationChannelKeys(channel) {
    const count = (channel.input || []).length;
    const stride = animationStride(channel);
    if (!count || !stride) return;
    const output = channel.output || [];
    const entries = [];
    for (let index = 0; index < count; index += 1) {
        entries.push({
            time: Number(channel.input[index]) || 0,
            values: Array.from(output.slice(index * stride, index * stride + stride))
        });
    }
    entries.sort((a, b) => a.time - b.time);
    channel.input = entries.map((entry) => entry.time);
    channel.output = [];
    entries.forEach((entry) => channel.output.push(...entry.values));
}

function shiftAnimationKeyBundle(node, fromTime, toTime) {
    let moved = 0;
    (selectedAnimationClip().channels || []).forEach((channel) => {
        if (channel.node !== node.id) return;
        channel.input = Array.from(channel.input || []);
        channel.output = Array.from(channel.output || []);
        let touched = false;
        channel.input.forEach((time, index) => {
            if (Math.abs(Number(time) - fromTime) > 0.004) return;
            channel.input[index] = toTime;
            touched = true;
            moved += 1;
        });
        if (touched) sortAnimationChannelKeys(channel);
    });
    return moved;
}

function removeAnimationKeyBundle(node, time) {
    const clip = selectedAnimationClip();
    let removed = 0;
    (clip.channels || []).forEach((channel) => {
        if (channel.node !== node.id) return;
        const stride = animationStride(channel);
        const times = Array.from(channel.input || []);
        const output = Array.from(channel.output || []);
        const keptTimes = [];
        const keptOutput = [];
        times.forEach((inputTime, index) => {
            if (Math.abs(Number(inputTime) - time) <= 0.004) {
                removed += 1;
                return;
            }
            keptTimes.push(Number(inputTime));
            if (stride > 0) keptOutput.push(...output.slice(index * stride, index * stride + stride));
        });
        channel.input = keptTimes;
        channel.output = keptOutput;
    });
    clip.channels = (clip.channels || []).filter((channel) => (channel.input || []).length > 0);
    return removed;
}

function animationKeyframeCollision(node, time, ignoreTime) {
    return animationNodeKeyTimes(node).some((row) => (
        Math.abs(row.time - time) < 0.004 && Math.abs(row.time - ignoreTime) > 0.004
    ));
}

function moveAnimationKeyframeTime(fromTime, toTime) {
    const clip = selectedAnimationClip();
    const node = selectedNodeInfo();
    if (!clip || !node) return;
    if (isNodeLocked(node.id)) {
        toast("节点已锁定，无法移动关键帧。", 2600);
        updateAnimationCurvePanel(true);
        return;
    }
    const duration = animationClipDuration(clip);
    const next = Math.round((Number(toTime) || 0) * 100) / 100;
    if (next < 0) {
        toast("关键帧时间不能小于 0s。", 2600);
        updateAnimationCurvePanel(true);
        return;
    }
    if (next > duration + 0.001) {
        toast(`关键帧时间不能超过剪辑时长 ${duration.toFixed(2)}s。`, 3000);
        updateAnimationCurvePanel(true);
        return;
    }
    if (Math.abs(next - fromTime) < 0.004) {
        updateAnimationCurvePanel(true);
        return;
    }
    if (animationKeyframeCollision(node, next, fromTime)) {
        toast(`该节点在 ${next.toFixed(2)}s 已有另一组关键帧。`, 2800);
        updateAnimationCurvePanel(true);
        return;
    }
    const moved = shiftAnimationKeyBundle(node, fromTime, next);
    if (!moved) {
        updateAnimationCurvePanel(true);
        return;
    }
    state.animationTime = next;
    pushHistory("移动关键帧");
    seekAnimation(next);
    toast(`关键帧已移动到 ${next.toFixed(2)}s（${moved} 个通道）。`);
}

function deleteAnimationKeyframeTime(time) {
    const node = selectedNodeInfo();
    if (!node) return;
    if (isNodeLocked(node.id)) {
        toast("节点已锁定，无法删除关键帧。", 2600);
        return;
    }
    const removed = removeAnimationKeyBundle(node, time);
    if (!removed) {
        updateAnimationCurvePanel(true);
        return;
    }
    pushHistory("删除关键帧");
    updateAnimationUI(true);
    if (state.animationMode) renderAnimationFrame();
    else renderModel(false);
    toast(`已删除 ${time.toFixed(2)}s 的 ${removed} 个通道关键帧。`);
}

function animationCurveDisplayValue(channel, value, component) {
    if (channel.path === "rotation") {
        const length = Math.hypot(value[0] || 0, value[1] || 0, value[2] || 0, value[3] || 1) || 1;
        const euler = quatToEuler([value[0] / length, value[1] / length, value[2] / length, value[3] / length]);
        return (euler[component] || 0) * 180 / Math.PI;
    }
    return Number(value[component] || 0);
}

function setAnimationCurveKeyValue(channel, index, component, displayValue) {
    const cubic = channel.interpolation === "CUBICSPLINE";
    const components = animationComponents(channel);
    const stride = animationStride(channel);
    const value = animationValueAt(channel, index, cubic);
    let next = value;
    if (channel.path === "rotation") {
        const length = Math.hypot(value[0] || 0, value[1] || 0, value[2] || 0, value[3] || 1) || 1;
        const euler = quatToEuler([value[0] / length, value[1] / length, value[2] / length, value[3] / length]);
        euler[component] = (Number(displayValue) || 0) * Math.PI / 180;
        next = eulerToQuat(euler);
    } else {
        next = value.slice();
        next[component] = Number(displayValue) || 0;
    }
    const offset = index * stride + (cubic ? components : 0);
    next.forEach((componentValue, componentIndex) => {
        channel.output[offset + componentIndex] = componentValue;
    });
}

function animationCurveRange(channel, component, duration) {
    const samples = [];
    const steps = 160;
    for (let index = 0; index <= steps; index += 1) {
        const value = sampleAnimationChannel(channel, duration * index / steps);
        if (value) samples.push(animationCurveDisplayValue(channel, value, component));
    }
    (channel.input || []).forEach((time, index) => {
        const value = animationValueAt(channel, index, channel.interpolation === "CUBICSPLINE");
        samples.push(animationCurveDisplayValue(channel, value, component));
    });
    let min = Math.min(...samples);
    let max = Math.max(...samples);
    if (!samples.length) return { min: -1, max: 1 };
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: -1, max: 1 };
    if (Math.abs(max - min) < 1e-5) {
        const base = channel.path === "rotation" ? 30 : channel.path === "weights" ? 0.1 : channel.path === "scale" ? 0.25 : 0.5;
        const pad = Math.max(base, Math.abs(max) * 0.15);
        min -= pad;
        max += pad;
    } else {
        const pad = (max - min) * 0.12;
        min -= pad;
        max += pad;
    }
    return { min, max };
}

function animationCurveMetrics(canvas) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const left = 40;
    const right = 12;
    const top = 10;
    const bottom = 18;
    return {
        rect,
        width,
        height,
        left,
        right,
        top,
        bottom,
        plotWidth: Math.max(1, width - left - right),
        plotHeight: Math.max(1, height - top - bottom)
    };
}

function animationCurveX(time, duration, metrics) {
    return metrics.left + Math.max(0, Math.min(1, time / duration)) * metrics.plotWidth;
}

function animationCurveY(value, range, metrics) {
    const ratio = (value - range.min) / (range.max - range.min || 1);
    return metrics.top + (1 - Math.max(0, Math.min(1, ratio))) * metrics.plotHeight;
}

function animationCurveTheme() {
    const style = window.getComputedStyle(document.documentElement);
    const pick = (name, fallback) => (style.getPropertyValue(name) || "").trim() || fallback;
    return {
        accent: pick("--accent", "#70b7f5"),
        line: pick("--line", "#223041"),
        muted: pick("--muted", "#7f91a7")
    };
}

function formatAnimationCurveValue(value, path) {
    if (!Number.isFinite(value)) return "—";
    const digits = path === "rotation" ? 1 : 3;
    return String(Number(value.toFixed(digits)));
}

function drawAnimationCurve() {
    const panel = $("#curve-panel");
    const canvas = $("#curve-canvas");
    const empty = $("#curve-empty");
    if (!panel || !canvas || panel.hidden) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const channel = animationCurveChannel();
    const out = animationCurveChannels();
    if (empty) empty.hidden = Boolean(channel);
    if (!channel || !out.length) {
        const metrics = animationCurveMetrics(canvas);
        canvas.width = Math.max(1, Math.round(metrics.width * (window.devicePixelRatio || 1)));
        canvas.height = Math.max(1, Math.round(metrics.height * (window.devicePixelRatio || 1)));
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, canvas.width, canvas.height);
        const readout = $("#curve-value-readout");
        if (readout) readout.textContent = "—";
        return;
    }
    const clip = selectedAnimationClip();
    const duration = Math.max(0.01, animationClipDuration(clip));
    const component = Math.min(state.curveComponent, Math.max(0, animationCurveComponents(channel) - 1));
    const range = state.curveRange || animationCurveRange(channel, component, duration);
    const theme = animationCurveTheme();
    const metrics = animationCurveMetrics(canvas);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(metrics.width * dpr));
    canvas.height = Math.max(1, Math.round(metrics.height * dpr));
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, metrics.width, metrics.height);

    context.font = "9px ui-monospace, SFMono-Regular, Consolas, monospace";
    context.textBaseline = "middle";
    // 网格与坐标
    context.strokeStyle = theme.line;
    context.globalAlpha = 0.58;
    context.lineWidth = 1;
    for (let index = 0; index <= 6; index += 1) {
        const time = duration * index / 6;
        const x = animationCurveX(time, duration, metrics);
        context.beginPath();
        context.moveTo(x, metrics.top);
        context.lineTo(x, metrics.top + metrics.plotHeight);
        context.stroke();
    }
    for (let index = 0; index <= 4; index += 1) {
        const y = metrics.top + metrics.plotHeight * index / 4;
        context.beginPath();
        context.moveTo(metrics.left, y);
        context.lineTo(metrics.left + metrics.plotWidth, y);
        context.stroke();
    }
    context.globalAlpha = 1;
    context.fillStyle = theme.muted;
    for (let index = 0; index <= 6; index += 1) {
        const time = duration * index / 6;
        context.textAlign = index === 6 ? "right" : "left";
        context.fillText(`${time.toFixed(time < 10 ? 2 : 1)}s`, animationCurveX(time, duration, metrics) + (index === 6 ? -2 : 2), metrics.height - 6);
    }
    context.textAlign = "right";
    for (let index = 0; index <= 4; index += 1) {
        const value = range.max - (range.max - range.min) * index / 4;
        context.fillText(formatAnimationCurveValue(value, channel.path), metrics.left - 4, metrics.top + metrics.plotHeight * index / 4);
    }
    if (range.min <= 0 && range.max >= 0) {
        const zeroY = animationCurveY(0, range, metrics);
        context.strokeStyle = theme.line;
        context.globalAlpha = 0.9;
        context.beginPath();
        context.moveTo(metrics.left, zeroY);
        context.lineTo(metrics.left + metrics.plotWidth, zeroY);
        context.stroke();
        context.globalAlpha = 1;
    }

    // 当前时间线
    const currentTime = Math.max(0, Math.min(duration, state.animationTime || 0));
    const currentX = animationCurveX(currentTime, duration, metrics);
    context.strokeStyle = theme.accent;
    context.globalAlpha = 0.45;
    context.setLineDash([4, 4]);
    context.beginPath();
    context.moveTo(currentX, metrics.top);
    context.lineTo(currentX, metrics.top + metrics.plotHeight);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;

    // 采样曲线
    const steps = 200;
    context.strokeStyle = theme.accent;
    context.lineWidth = 1.6;
    context.beginPath();
    for (let index = 0; index <= steps; index += 1) {
        const value = sampleAnimationChannel(channel, duration * index / steps);
        if (!value) continue;
        const displayValue = animationCurveDisplayValue(channel, value, component);
        const x = animationCurveX(duration * index / steps, duration, metrics);
        const y = animationCurveY(displayValue, range, metrics);
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
    }
    context.stroke();

    // 关键点
    const times = channel.input || [];
    const nearest = animationNearestKeyIndex(channel, currentTime);
    times.forEach((time, index) => {
        const value = animationValueAt(channel, index, channel.interpolation === "CUBICSPLINE");
        const displayValue = animationCurveDisplayValue(channel, value, component);
        const x = animationCurveX(Number(time), duration, metrics);
        const y = animationCurveY(displayValue, range, metrics);
        const active = state.curveDrag ? state.curveDrag.index === index && state.curveDrag.channel === channel : (nearest === index && Math.abs(Number(time) - currentTime) < 0.05);
        context.beginPath();
        context.arc(x, y, active ? 4.6 : 3.6, 0, Math.PI * 2);
        context.fillStyle = active ? theme.accent : (document.documentElement.getAttribute("data-theme") === "light" ? "#ffffff" : "#0c1520");
        context.fill();
        context.strokeStyle = theme.accent;
        context.lineWidth = 1.3;
        context.stroke();
        if (active) {
            context.beginPath();
            context.arc(x, y, 7.2, 0, Math.PI * 2);
            context.globalAlpha = 0.22;
            context.fillStyle = theme.accent;
            context.fill();
            context.globalAlpha = 1;
        }
    });

    const sampled = sampleAnimationChannel(channel, currentTime);
    const readout = $("#curve-value-readout");
    if (readout) {
        const value = sampled ? animationCurveDisplayValue(channel, sampled, component) : 0;
        readout.textContent = `${animationCurveAxisLabel(channel.path, component)} · ${currentTime.toFixed(2)}s = ${formatAnimationCurveValue(value, channel.path)}`;
    }
}

function curveRowPathsMarkup(paths) {
    return [...paths].sort().map((path) => (
        `<span class="curve-path-chip${path === "weights" ? " is-weights" : ""}">${CURVE_PATH_LABELS[path] || path}</span>`
    )).join("");
}

function syncAnimationCurveCurrentRow() {
    const rows = $$(".curve-key-row");
    rows.forEach((row) => {
        const time = Number(row.dataset.keyTime) || 0;
        row.classList.toggle("is-current", Math.abs(time - (state.animationTime || 0)) < 0.02);
    });
}

function updateAnimationCurvePanel(force = false) {
    if (!state.curveOpen) return;
    const panel = $("#curve-panel");
    if (!panel) return;
    panel.hidden = false;
    // 拖拽期间不重建列表，避免输入框和滚动位置在每次 pointermove 时被替换。
    if (state.curveDrag && !force) {
        syncAnimationCurveCurrentRow();
        drawAnimationCurve();
        return;
    }
    const clip = selectedAnimationClip();
    const node = selectedNodeInfo();
    const channels = animationCurveChannels();
    const nodeLabel = $("#curve-node-label");
    const count = $("#curve-key-count");
    const select = $("#curve-channel-select");
    const list = $("#curve-keyframe-list");
    if (nodeLabel) nodeLabel.textContent = node ? `${node.name || node.id}${isNodeLocked(node.id) ? " · 已锁定" : ""}` : "未选中节点";
    if (count) count.textContent = `${animationNodeKeyTimes(node).length} 帧`;
    if (!clip || !node || !channels.length) {
        if (select) {
            select.innerHTML = '<option value="">无动画通道</option>';
            select.disabled = true;
            select.dataset.signature = "";
        }
        if (list) list.innerHTML = '<div class="curve-list-empty">选中节点的当前剪辑没有关键帧</div>';
        state.curvePath = "translation";
        state.curveComponent = 0;
        drawAnimationCurve();
        return;
    }

    const optionSignature = `${clip.name || ""}|${state.animationClipIndex}|${node.id}|${channels.map((channel) => `${channel.path}:${animationCurveComponents(channel)}`).join(",")}`;
    if (force || !select || select.dataset.signature !== optionSignature) {
        if (select) {
            const entries = [];
            channels.forEach((channel, channelIndex) => {
                const components = animationCurveComponents(channel);
                for (let component = 0; component < components; component += 1) {
                    entries.push({ channelIndex, component, label: animationCurveAxisLabel(channel.path, component) });
                }
            });
            select.innerHTML = entries.map((entry, index) => (
                `<option value="${index}" data-channel-index="${entry.channelIndex}" data-component="${entry.component}">${entry.label}</option>`
            )).join("");
            select.dataset.signature = optionSignature;
        }
    }
    const optionEntries = channels.flatMap((channel, channelIndex) => {
        const components = animationCurveComponents(channel);
        return Array.from({ length: components }, (_, component) => ({ channelIndex, component, path: channel.path }));
    });
    let selectedIndex = optionEntries.findIndex((entry) => entry.path === state.curvePath && entry.component === state.curveComponent);
    if (selectedIndex < 0) selectedIndex = 0;
    const selectedEntry = optionEntries[selectedIndex];
    if (!selectedEntry) {
        drawAnimationCurve();
        return;
    }
    const selectedChannel = channels[selectedEntry.channelIndex];
    if (state.curvePath !== selectedChannel.path || state.curveComponent !== selectedEntry.component) {
        state.curvePath = selectedChannel.path;
        state.curveComponent = selectedEntry.component;
        state.curveRange = null;
    }
    if (select) {
        select.disabled = false;
        select.value = String(selectedIndex);
        select.dataset.channelIndex = String(selectedEntry.channelIndex);
        select.dataset.component = String(selectedEntry.component);
    }

    const rows = animationNodeKeyTimes(node);
    const listSignature = `${clippedListSignature(clip, node, rows)}`;
    if (force || !list || list.dataset.signature !== listSignature) {
        if (list) {
            list.innerHTML = rows.map((row) => {
                const locked = isNodeLocked(node.id);
                return `<div class="curve-key-row" data-key-time="${row.time}">
                    <input class="curve-key-time" type="number" min="0" max="${animationClipDuration(clip).toFixed(2)}" step="0.01" value="${row.time.toFixed(2)}" data-key-time-input="${row.time}" aria-label="关键帧时间" ${locked ? "disabled" : ""}>
                    <div class="curve-key-paths">${curveRowPathsMarkup(row.paths)}</div>
                    <button class="curve-key-delete" type="button" data-key-delete="${row.time}" title="删除该时间的关键帧" aria-label="删除该时间的关键帧" ${locked ? "disabled" : ""}>${uiIcon("close")}</button>
                </div>`;
            }).join("");
            list.dataset.signature = listSignature;
        }
    }
    syncAnimationCurveCurrentRow();
    drawAnimationCurve();
}

function clippedListSignature(clip, node, rows) {
    const channels = animationCurveChannels();
    return `${state.animationClipIndex}|${clip.name || ""}|${animationClipDuration(clip).toFixed(3)}|${node.id}|${rows.map((row) => `${row.time.toFixed(3)}:${[...row.paths].join("+")}`).join(",")}|${channels.map((channel) => `${channel.path}${animationCurveComponents(channel)}/${(channel.input || []).length}`).join(",")}`;
}

function openAnimationCurve() {
    if (!state.model || !selectedAnimationClip()) {
        toast("当前没有动画剪辑可编辑。", 2800);
        return;
    }
    if (!state.animationMode) enterAnimationPreview(state.animationTime || 0);
    if (state.advancedOpen) closeAnimationAdvanced();
    state.curveOpen = true;
    state.curveRange = null;
    const panel = $("#curve-panel");
    if (panel) panel.hidden = false;
    updateAnimationCurvePanel(true);
    if (state.animationMode) renderAnimationFrame();
    drawAnimationCurve();
}

function closeAnimationCurve() {
    state.curveOpen = false;
    state.curveDrag = null;
    state.curveRange = null;
    const panel = $("#curve-panel");
    if (panel) panel.hidden = true;
}

function toggleAnimationCurve() {
    if (state.curveOpen) closeAnimationCurve();
    else openAnimationCurve();
}

function curvePointerMetrics(canvas) {
    return animationCurveMetrics(canvas);
}

function nearestCurvePoint(canvas, clientX, clientY) {
    const channel = animationCurveChannel();
    if (!channel) return null;
    const clip = selectedAnimationClip();
    const duration = Math.max(0.01, animationClipDuration(clip));
    const component = Math.min(state.curveComponent, Math.max(0, animationCurveComponents(channel) - 1));
    const range = state.curveRange || animationCurveRange(channel, component, duration);
    const metrics = curvePointerMetrics(canvas);
    const localX = clientX - metrics.rect.left;
    const localY = clientY - metrics.rect.top;
    let best = null;
    (channel.input || []).forEach((time, index) => {
        const value = animationValueAt(channel, index, channel.interpolation === "CUBICSPLINE");
        const displayValue = animationCurveDisplayValue(channel, value, component);
        const x = animationCurveX(Number(time), duration, metrics);
        const y = animationCurveY(displayValue, range, metrics);
        const distance = Math.hypot(localX - x, localY - y);
        if (distance <= 10 && (!best || distance < best.distance)) {
            best = { index, distance, x, y, time: Number(time), value: displayValue };
        }
    });
    return best ? { ...best, channel, range, duration, metrics, component } : null;
}

function curvePointerValue(canvas, clientX, clientY, range, duration) {
    const metrics = animationCurveMetrics(canvas);
    const x = Math.max(metrics.left, Math.min(metrics.left + metrics.plotWidth, clientX - metrics.rect.left));
    const y = Math.max(metrics.top, Math.min(metrics.top + metrics.plotHeight, clientY - metrics.rect.top));
    const time = Math.round((x - metrics.left) / metrics.plotWidth * duration * 100) / 100;
    const ratio = 1 - (y - metrics.top) / metrics.plotHeight;
    const value = range.min + ratio * (range.max - range.min);
    return { time, value, metrics };
}

function animationCurveKeyIndex(channel, time) {
    let match = -1;
    (channel.input || []).forEach((input, index) => {
        if (Math.abs(Number(input) - time) < 0.004) match = index;
    });
    return match;
}

function updateCurveDrag(clientX, clientY) {
    const drag = state.curveDrag;
    if (!drag) return;
    const node = selectedNodeInfo();
    if (!node) return;
    const pointer = curvePointerValue(drag.canvas, clientX, clientY, drag.range, drag.duration);
    const time = Math.max(0, Math.min(drag.duration, pointer.time));
    const nextTime = Math.round(time * 100) / 100;
    if (Math.abs(nextTime - drag.currentTime) > 0.004) {
        if (animationKeyframeCollision(node, nextTime, drag.currentTime)) {
            drag.blocked = true;
            drag.lastPointer = { x: clientX, y: clientY };
            drawAnimationCurve();
            return;
        }
        drag.blocked = false;
        shiftAnimationKeyBundle(node, drag.currentTime, nextTime);
        drag.currentTime = nextTime;
        drag.changed = true;
        state.animationTime = nextTime;
    }
    const channel = animationCurveChannel();
    if (!channel) return;
    const index = animationCurveKeyIndex(channel, drag.currentTime);
    if (index < 0) return;
    setAnimationCurveKeyValue(channel, index, drag.component, pointer.value);
    drag.index = index;
    drag.channel = channel;
    drag.value = pointer.value;
    drag.lastPointer = { x: clientX, y: clientY };
    drag.changed = true;
    if (state.animationMode) renderAnimationFrame();
    else renderModel(false);
    drawAnimationCurve();
}

function finishCurveDrag() {
    const drag = state.curveDrag;
    if (!drag) return;
    const time = drag.currentTime;
    state.curveDrag = null;
    state.curveRange = null;
    if (drag.changed) pushHistory("编辑关键帧");
    seekAnimation(time);
    drawAnimationCurve();
}

function initAnimationCurveControls() {
    const toggle = $("#animation-curve-toggle");
    const close = $("#curve-close");
    const panel = $("#curve-panel");
    const canvas = $("#curve-canvas");
    const select = $("#curve-channel-select");
    const list = $("#curve-keyframe-list");
    const fit = $("#curve-fit");
    if (toggle) toggle.addEventListener("click", toggleAnimationCurve);
    if (close) close.addEventListener("click", closeAnimationCurve);
    if (fit) fit.addEventListener("click", () => {
        state.curveRange = null;
        drawAnimationCurve();
    });
    if (select) {
        select.addEventListener("change", () => {
            const option = select.selectedOptions[0];
            if (!option || option.dataset.channelIndex === undefined) return;
            const channels = animationCurveChannels();
            const channel = channels[Number(option.dataset.channelIndex)];
            if (!channel) return;
            state.curvePath = channel.path;
            state.curveComponent = Number(option.dataset.component) || 0;
            state.curveRange = null;
            updateAnimationCurvePanel(true);
        });
    }
    if (list) {
        list.addEventListener("click", (event) => {
            const deleteButton = event.target.closest("[data-key-delete]");
            if (deleteButton) {
                event.preventDefault();
                event.stopPropagation();
                deleteAnimationKeyframeTime(Number(deleteButton.dataset.keyDelete));
                return;
            }
            if (event.target.closest("input")) return;
            const row = event.target.closest(".curve-key-row");
            if (!row) return;
            seekAnimation(Number(row.dataset.keyTime));
        });
        list.addEventListener("change", (event) => {
            const input = event.target.closest("[data-key-time-input]");
            if (!input) return;
            moveAnimationKeyframeTime(Number(input.dataset.keyTimeInput), Number(input.value));
        });
        list.addEventListener("keydown", (event) => {
            if (!event.target.closest("[data-key-time-input]")) return;
            if (event.key === "Enter") event.target.blur();
            if (event.key === "Escape") updateAnimationCurvePanel(true);
        });
    }
    if (canvas) {
        canvas.addEventListener("pointerdown", (event) => {
            const point = nearestCurvePoint(canvas, event.clientX, event.clientY);
            if (!point) {
                const time = curvePointerValue(canvas, event.clientX, event.clientY, {
                    min: -1,
                    max: 1
                }, Math.max(0.01, animationClipDuration(selectedAnimationClip())));
                seekAnimation(Math.max(0, Math.min(animationClipDuration(selectedAnimationClip()), time.time)));
                return;
            }
            const node = selectedNodeInfo();
            if (!node || isNodeLocked(node.id)) {
                toast("节点已锁定，无法拖动关键帧。", 2600);
                return;
            }
            state.curveRange = point.range;
            state.curveDrag = {
                canvas,
                channel: point.channel,
                index: point.index,
                component: point.component,
                duration: point.duration,
                range: point.range,
                currentTime: point.time,
                value: point.value,
                changed: false,
                blocked: false
            };
            state.animationTime = point.time;
            canvas.setPointerCapture(event.pointerId);
            canvas.style.cursor = "grabbing";
            drawAnimationCurve();
        });
        canvas.addEventListener("pointermove", (event) => {
            if (state.curveDrag) {
                updateCurveDrag(event.clientX, event.clientY);
                return;
            }
            const point = nearestCurvePoint(canvas, event.clientX, event.clientY);
            canvas.style.cursor = point ? "grab" : "crosshair";
        });
        canvas.addEventListener("pointerup", (event) => {
            if (!state.curveDrag) return;
            canvas.style.cursor = "grab";
            finishCurveDrag();
        });
        canvas.addEventListener("pointercancel", () => {
            if (!state.curveDrag) return;
            canvas.style.cursor = "crosshair";
            finishCurveDrag();
        });
        canvas.addEventListener("pointerleave", () => {
            if (!state.curveDrag) canvas.style.cursor = "crosshair";
        });
    }
    window.addEventListener("resize", () => {
        if (state.curveOpen) drawAnimationCurve();
    });
}

function nextAdvancedId(prefix) {
    let index = 1;
    const ids = new Set([
        ...(state.animationLayers || []).map((item) => item.id),
        ...(state.animationConstraints || []).map((item) => item.id)
    ]);
    while (ids.has(`${prefix}-${index}`)) index += 1;
    return `${prefix}-${index}`;
}

function animationClipLabel(index) {
    const clip = (state.model && state.model.animations || [])[index];
    return clip ? (clip.name || `动画 ${index + 1}`) : "缺失剪辑";
}

function advancedNodeLabel(nodeId) {
    const node = state.model && state.model.nodes.find((item) => item.id === nodeId);
    return node ? (node.name || node.id) : nodeId || "—";
}

function layerRow(layer, index) {
    const clip = animationLayerClip(layer);
    const weight = clamp(Number(layer.weight) || 0, 0, 1);
    return `
        <div class="advanced-row layer-row${layer.enabled === false ? " is-off" : ""}" data-layer-id="${escapeHtml(layer.id)}">
            <input type="checkbox" data-layer-enabled ${layer.enabled === false ? "" : "checked"} aria-label="启用层">
            <div>
                <div class="adv-name">${escapeHtml(clip ? (clip.name || `动画 ${index + 1}`) : "缺失剪辑")}</div>
                <div class="adv-meta">#${index + 1} · ${clip ? (clip.channels || []).length : 0} 通道</div>
            </div>
            <div class="adv-weight-wrap">
                <input type="range" min="0" max="1" step="0.01" value="${formatNumber(weight, 2)}" data-layer-weight aria-label="层权重">
                <em class="adv-weight">${Math.round(weight * 100)}%</em>
            </div>
            <input class="adv-speed" type="number" min="0.1" max="4" step="0.05" value="${formatNumber(Number(layer.speed) || 1, 2)}" data-layer-speed aria-label="播放速度">
            <button class="adv-remove" type="button" data-layer-remove title="删除层" aria-label="删除层">${uiIcon("close")}</button>
        </div>`;
}

function constraintRow(constraint) {
    const kind = constraint.type === "ik2" ? "IK" : constraint.type === "copyRotation" ? "复制" : "朝向";
    return `
        <div class="advanced-row constraint-row${constraint.enabled === false ? " is-off" : ""}" data-constraint-id="${escapeHtml(constraint.id)}">
            <input type="checkbox" data-constraint-enabled ${constraint.enabled === false ? "" : "checked"} aria-label="启用约束">
            <span class="adv-type${constraint.type === "ik2" ? " is-ik" : ""}">${kind}</span>
            <div class="adv-target"><span>${escapeHtml(advancedNodeLabel(constraint.node))}</span><i>→</i><span>${escapeHtml(advancedNodeLabel(constraint.target))}</span></div>
            <div class="adv-weight-wrap">
                <input type="range" min="0" max="1" step="0.01" value="${formatNumber(constraint.weight, 2)}" data-constraint-weight aria-label="约束权重">
                <em class="adv-weight">${Math.round(clamp(Number(constraint.weight) || 0, 0, 1) * 100)}%</em>
            </div>
            <button class="adv-remove" type="button" data-constraint-remove title="删除约束" aria-label="删除约束">${uiIcon("close")}</button>
        </div>`;
}

function updateAnimationAdvanced(force = false) {
    if (!state.advancedOpen) return;
    const panel = $("#animation-advanced-panel");
    if (!panel) return;
    const node = selectedNodeInfo();
    const label = $("#advanced-node-label");
    if (label) label.textContent = node ? (node.name || node.id) : "未选中节点";
    const clipSelect = $("#animation-layer-clip");
    const animations = state.model && state.model.animations || [];
    if (clipSelect && (force || clipSelect.options.length !== animations.length)) {
        const previous = Number(clipSelect.value);
        clipSelect.innerHTML = animations.map((clip, index) => (
            `<option value="${index}">${escapeHtml(clip.name || `动画 ${index + 1}`)}</option>`
        )).join("");
        clipSelect.value = String(Math.min(Math.max(0, previous), Math.max(0, animations.length - 1)));
        clipSelect.disabled = !animations.length;
    }
    const targetSelect = $("#animation-constraint-target");
    const nodes = state.model ? state.model.nodes.filter((item) => item.id !== state.selectedNode) : [];
    if (targetSelect && (force || targetSelect.dataset.selectedNode !== String(state.selectedNode || ""))) {
        const previous = targetSelect.value;
        targetSelect.innerHTML = nodes.map((item) => (
            `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name || item.id)}</option>`
        )).join("");
        if (nodes.some((item) => item.id === previous)) targetSelect.value = previous;
        targetSelect.disabled = !nodes.length || !node;
        targetSelect.dataset.selectedNode = String(state.selectedNode || "");
    }
    const addConstraint = $("#animation-constraint-add");
    if (addConstraint) addConstraint.disabled = !node || !nodes.length || isNodeLocked(node.id);
    const addLayer = $("#animation-layer-add");
    if (addLayer) addLayer.disabled = !animations.length;
    const count = $("#advanced-count");
    if (count) {
        const enabledLayers = state.animationLayers.filter((layer) => layer.enabled !== false).length;
        const enabledConstraints = state.animationConstraints.filter((constraint) => constraint.enabled !== false).length;
        count.textContent = `${enabledLayers} 层 · ${enabledConstraints} 约束`;
    }
    const signature = JSON.stringify({
        layers: state.animationLayers,
        constraints: state.animationConstraints,
        selected: state.selectedNode,
        clips: animations.map((clip) => clip.name)
    });
    if (!force && signature === state.advancedSignature) return;
    state.advancedSignature = signature;
    const layerList = $("#animation-layer-list");
    if (layerList) {
        layerList.innerHTML = state.animationLayers.length
            ? state.animationLayers.map(layerRow).join("")
            : '<div class="advanced-empty">未启用动画层时回退到当前剪辑。<br>添加层后，多个剪辑会按权重混合。</div>';
    }
    const constraintList = $("#animation-constraint-list");
    if (constraintList) {
        constraintList.innerHTML = state.animationConstraints.length
            ? state.animationConstraints.map(constraintRow).join("")
            : '<div class="advanced-empty">暂无约束。选中末端关节后添加“两骨 IK”，再选目标节点。</div>';
    }
}

function openAnimationAdvanced() {
    state.advancedOpen = true;
    const panel = $("#animation-advanced-panel");
    if (panel) panel.hidden = false;
    closeAnimationCurve();
    updateAnimationAdvanced(true);
}

function closeAnimationAdvanced() {
    state.advancedOpen = false;
    const panel = $("#animation-advanced-panel");
    if (panel) panel.hidden = true;
    state.advancedSignature = "";
}

function toggleAnimationAdvanced() {
    if (state.advancedOpen) closeAnimationAdvanced();
    else openAnimationAdvanced();
}

function refreshAnimationConstraintPreview(historyLabel) {
    if (historyLabel) pushHistory(historyLabel);
    const duration = animationPreviewDuration();
    if (state.animationTime > duration) state.animationTime = duration;
    updateAnimationAdvanced(true);
    updateAnimationUI();
    if (state.animationMode) renderAnimationFrame();
}

function addAnimationLayer() {
    const select = $("#animation-layer-clip");
    const clipIndex = Math.max(0, Number(select && select.value) || 0);
    if (!state.model || !state.model.animations || !state.model.animations[clipIndex]) {
        toast("没有可添加的动画剪辑。");
        return;
    }
    state.animationLayers.push({
        id: nextAdvancedId("layer"),
        clip: clipIndex,
        weight: 1,
        speed: 1,
        offset: 0,
        enabled: true
    });
    refreshAnimationConstraintPreview("添加动画层");
}

function addAnimationConstraint() {
    const node = selectedNodeInfo();
    if (!node) {
        toast("先选中要约束的节点。");
        return;
    }
    if (isNodeLocked(node.id)) {
        toast("节点已锁定，无法添加约束。");
        return;
    }
    const typeSelect = $("#animation-constraint-type");
    const targetSelect = $("#animation-constraint-target");
    const type = typeSelect ? typeSelect.value : "lookAt";
    const target = targetSelect ? targetSelect.value : "";
    if (!target || target === node.id) {
        toast("请选择另一个节点作为约束目标。");
        return;
    }
    state.animationConstraints.push({
        id: nextAdvancedId("constraint"),
        type,
        node: node.id,
        target,
        weight: 1,
        enabled: true
    });
    refreshAnimationConstraintPreview("添加约束");
}

function initAnimationAdvancedControls() {
    const toggle = $("#animation-layer-toggle");
    const close = $("#advanced-close");
    const addLayer = $("#animation-layer-add");
    const addConstraint = $("#animation-constraint-add");
    if (toggle) toggle.addEventListener("click", toggleAnimationAdvanced);
    if (close) close.addEventListener("click", closeAnimationAdvanced);
    if (addLayer) addLayer.addEventListener("click", addAnimationLayer);
    if (addConstraint) addConstraint.addEventListener("click", addAnimationConstraint);

    const layerList = $("#animation-layer-list");
    if (layerList) {
        layerList.addEventListener("input", (event) => {
            if (!event.target.matches("[data-layer-weight]")) return;
            const row = event.target.closest("[data-layer-id]");
            const layer = state.animationLayers.find((item) => item.id === row.dataset.layerId);
            if (!layer) return;
            layer.weight = clamp(Number(event.target.value) || 0, 0, 1);
            const output = row.querySelector(".adv-weight");
            if (output) output.textContent = `${Math.round(layer.weight * 100)}%`;
            if (state.animationMode) renderAnimationFrame();
        });
        layerList.addEventListener("change", (event) => {
            const row = event.target.closest("[data-layer-id]");
            const layer = row && state.animationLayers.find((item) => item.id === row.dataset.layerId);
            if (!layer) return;
            if (event.target.matches("[data-layer-enabled]")) {
                layer.enabled = event.target.checked;
                refreshAnimationConstraintPreview("切换动画层");
            } else if (event.target.matches("[data-layer-speed]")) {
                const speed = clamp(Number(event.target.value) || 1, 0.1, 4);
                layer.speed = formatNumber(speed, 2) === "1.00" ? 1 : speed;
                refreshAnimationConstraintPreview("修改动画层速度");
            } else if (event.target.matches("[data-layer-weight]")) {
                refreshAnimationConstraintPreview("调整动画层权重");
            }
        });
        layerList.addEventListener("click", (event) => {
            const button = event.target.closest("[data-layer-remove]");
            if (!button) return;
            const row = button.closest("[data-layer-id]");
            state.animationLayers = state.animationLayers.filter((item) => item.id !== row.dataset.layerId);
            refreshAnimationConstraintPreview("删除动画层");
        });
    }

    const constraintList = $("#animation-constraint-list");
    if (constraintList) {
        constraintList.addEventListener("input", (event) => {
            if (!event.target.matches("[data-constraint-weight]")) return;
            const row = event.target.closest("[data-constraint-id]");
            const constraint = state.animationConstraints.find((item) => item.id === row.dataset.constraintId);
            if (!constraint) return;
            constraint.weight = clamp(Number(event.target.value) || 0, 0, 1);
            const output = row.querySelector(".adv-weight");
            if (output) output.textContent = `${Math.round(constraint.weight * 100)}%`;
            if (state.animationMode) renderAnimationFrame();
        });
        constraintList.addEventListener("change", (event) => {
            const row = event.target.closest("[data-constraint-id]");
            const constraint = row && state.animationConstraints.find((item) => item.id === row.dataset.constraintId);
            if (!constraint) return;
            if (event.target.matches("[data-constraint-enabled]")) {
                constraint.enabled = event.target.checked;
                refreshAnimationConstraintPreview("切换约束");
            } else if (event.target.matches("[data-constraint-weight]")) {
                refreshAnimationConstraintPreview("调整约束权重");
            }
        });
        constraintList.addEventListener("click", (event) => {
            const button = event.target.closest("[data-constraint-remove]");
            if (!button) return;
            const row = button.closest("[data-constraint-id]");
            state.animationConstraints = state.animationConstraints.filter((item) => item.id !== row.dataset.constraintId);
            refreshAnimationConstraintPreview("删除约束");
        });
    }
}


function updateAnimationUI(rebuild = false) {
    const dock = $("#animation-dock");
    if (!dock) return;
    const animations = state.model && state.model.animations || [];
    dock.hidden = !state.model || !state.model.nodes.length;
    updateSkeletonButton();
    if (!animations.length) {
        state.animationPlaying = false;
        const select = $("#animation-clip");
        if (select) {
            select.innerHTML = '<option value="0">无剪辑 · 点“+”新建</option>';
            select.disabled = true;
        }
        const scrub = $("#animation-scrub");
        const toggle = $("#animation-toggle");
        const interpolation = $("#animation-interpolation");
        const insertKey = $("#animation-key");
        const weightsKey = $("#animation-weights-key");
        const deleteKey = $("#animation-key-delete");
        const duration = $("#animation-duration");
        const renameClip = $("#animation-clip-rename");
        const copyClip = $("#animation-clip-copy");
        const curveToggle = $("#animation-curve-toggle");
        const layerToggle = $("#animation-layer-toggle");
        const now = $("#animation-now");
        const total = $("#animation-total");
        if (scrub) scrub.disabled = true;
        if (toggle) toggle.disabled = true;
        if (interpolation) interpolation.disabled = true;
        if (insertKey) insertKey.disabled = true;
        if (weightsKey) weightsKey.disabled = true;
        if (deleteKey) deleteKey.disabled = true;
        if (duration) {
            duration.disabled = true;
            duration.value = "1.00";
        }
        if (renameClip) renameClip.disabled = true;
        if (copyClip) copyClip.disabled = true;
        if (curveToggle) curveToggle.disabled = true;
        if (layerToggle) layerToggle.disabled = true;
        if (state.curveOpen) closeAnimationCurve();
        if (state.advancedOpen) closeAnimationAdvanced();
        if (now) now.textContent = "0.00";
        if (total) total.textContent = " / 0.00s";
        return;
    }
    const select = $("#animation-clip");
    if (select && (rebuild || select.options.length !== animations.length)) {
        select.innerHTML = animations.map((clip, index) => (
            `<option value="${index}">${escapeHtml(clip.name || `动画 ${index + 1}`)}</option>`
        )).join("");
    }
    if (select) {
        select.disabled = false;
        select.value = String(state.animationClipIndex);
    }
    const toggleButton = $("#animation-toggle");
    if (toggleButton) toggleButton.disabled = false;

    const clip = animations[state.animationClipIndex];
    const clipDuration = animationClipDuration(clip);
    const duration = animationPreviewDuration();
    const current = state.animationTime;
    const durationInput = $("#animation-duration");
    if (durationInput) {
        durationInput.disabled = !clip;
        durationInput.max = "3600";
        if (document.activeElement !== durationInput) durationInput.value = clipDuration.toFixed(2);
    }
    const scrub = $("#animation-scrub");
    const now = $("#animation-now");
    const total = $("#animation-total");
    if (scrub) {
        scrub.max = String(Math.max(0.01, duration));
        scrub.disabled = duration <= 0;
        if (document.activeElement !== scrub) scrub.value = String(Math.min(current, Math.max(0.01, duration)));
    }
    if (now) now.textContent = current.toFixed(2);
    const keyCount = (clip && clip.channels || []).reduce((sum, channel) => sum + (channel.input || []).length, 0);
    if (total) total.textContent = ` / ${duration.toFixed(2)}s · ${keyCount} 关键帧`;
    const node = selectedNodeInfo();
    const channels = node && clip ? (clip.channels || []).filter((channel) => channel.node === node.id) : [];
    const insertKey = $("#animation-key");
    const weightsKey = $("#animation-weights-key");
    const deleteKey = $("#animation-key-delete");
    if (insertKey) insertKey.disabled = !node || !clip || isNodeLocked(node.id);
    if (weightsKey) weightsKey.disabled = !node || !clip || isNodeLocked(node.id) || nodeMorphTargetCount(node) <= 0;
    if (deleteKey) deleteKey.disabled = !node || !clip || isNodeLocked(node.id);
    const renameClip = $("#animation-clip-rename");
    const copyClip = $("#animation-clip-copy");
    if (renameClip) renameClip.disabled = !clip;
    if (copyClip) copyClip.disabled = !clip;
    const interpolation = $("#animation-interpolation");
    if (interpolation) {
        interpolation.disabled = !channels.length || (node && isNodeLocked(node.id));
        interpolation.value = channels.length ? (channels[0].interpolation || "LINEAR") : "LINEAR";
    }
    const toggle = $("#animation-toggle");
    if (toggle) {
        toggle.innerHTML = `${uiIcon(state.animationPlaying ? "pause" : "play")}<span>${state.animationPlaying ? "暂停" : "播放"}</span>`;
        toggle.classList.toggle("is-playing", state.animationPlaying);
    }
    const curveToggle = $("#animation-curve-toggle");
    if (curveToggle) curveToggle.disabled = !clip;
    const layerToggle = $("#animation-layer-toggle");
    if (layerToggle) layerToggle.disabled = !clip;
    if (state.curveOpen) updateAnimationCurvePanel(rebuild);
    if (state.advancedOpen) updateAnimationAdvanced(rebuild);
}

function stopAnimationPreview(render = true) {
    window.cancelAnimationFrame(state.animationFrame);
    state.animationFrame = 0;
    state.animationPlaying = false;
    state.animationMode = false;
    state.animationLast = 0;
    if (state.animator) {
        try { state.animator.dispose(); } catch (error) { console.error(error); }
        state.animator = null;
    }
    if (state.curveOpen) closeAnimationCurve();
    if (state.advancedOpen) closeAnimationAdvanced();
    updateAnimationUI();
    if (render) renderModel(false);
}

function animationPreviewDuration() {
    const layers = activeAnimationLayers();
    let duration = 1;
    layers.forEach((layer) => {
        const clip = animationLayerClip(layer);
        if (!clip) return;
        const speed = Math.max(0.01, Number(layer.speed) || 1);
        const offset = Math.max(0, Number(layer.offset) || 0);
        duration = Math.max(duration, (animationClipDuration(clip) - offset) / speed);
    });
    return duration;
}

function renderAnimationFrame() {
    if (!state.animationMode || !state.model) return;
    const animatedNodes = applyAnimationConstraints(state.model, animationNodesAt(state.model, state.animationTime));
    renderModel(false, { nodes: animatedNodes, keepAnimation: true });
    updateAnimationUI();
}

function enterAnimationPreview(time = state.animationTime, keepCamera = false) {
    if (!state.model || !state.model.animations || !state.model.animations.length) return null;
    if (state.animator) {
        try { state.animator.dispose(); } catch (error) { console.error(error); }
        state.animator = null;
    }
    if (!state.animationMode) {
        state.animationMode = true;
        state.animationPlaying = false;
        state.animationTime = Math.max(0, Number(time) || 0);
        if (state.bounds && !keepCamera) fitCamera(state.bounds.min, state.bounds.max);
    } else {
        state.animationTime = Math.max(0, Number(time) || 0);
    }
    updateAnimationUI();
    renderAnimationFrame();
    return state.animationMode;
}

function animationLoop(timestamp) {
    if (!state.animationMode) {
        state.animationFrame = 0;
        return;
    }
    const delta = state.animationLast ? Math.min((timestamp - state.animationLast) / 1000, 0.2) : 0;
    state.animationLast = timestamp;
    state.animationTime += delta;
    const duration = animationPreviewDuration();
    if (state.animationTime > duration) state.animationTime = 0;
    renderAnimationFrame();
    if (state.animationPlaying) state.animationFrame = window.requestAnimationFrame(animationLoop);
    else state.animationFrame = 0;
}

function playAnimation() {
    if (!enterAnimationPreview(state.animationTime)) return;
    state.animationPlaying = true;
    state.animationLast = 0;
    if (!state.animationFrame) state.animationFrame = window.requestAnimationFrame(animationLoop);
    updateAnimationUI();
}

function pauseAnimation() {
    state.animationPlaying = false;
    window.cancelAnimationFrame(state.animationFrame);
    state.animationFrame = 0;
    updateAnimationUI();
    if (state.animationMode) renderAnimationFrame();
}

function seekAnimation(time) {
    const next = Math.max(0, Number(time) || 0);
    if (!state.model || !state.model.animations || !state.model.animations.length) return;
    if (state.animator) {
        try { state.animator.dispose(); } catch (error) { console.error(error); }
        state.animator = null;
    }
    state.animationMode = true;
    state.animationPlaying = false;
    window.cancelAnimationFrame(state.animationFrame);
    state.animationFrame = 0;
    state.animationTime = next;
    updateAnimationUI();
    renderAnimationFrame();
}

function initAnimationControls() {
    const toggle = $("#animation-toggle");
    const exit = $("#animation-exit");
    const scrub = $("#animation-scrub");
    const select = $("#animation-clip");
    const insertKey = $("#animation-key");
    const weightsKey = $("#animation-weights-key");
    const deleteKey = $("#animation-key-delete");
    const interpolation = $("#animation-interpolation");
    const duration = $("#animation-duration");
    const renameClip = $("#animation-clip-rename");
    const copyClip = $("#animation-clip-copy");
    const newClip = $("#animation-clip-new");
    const deleteClip = $("#animation-clip-delete");
    if (newClip) newClip.addEventListener("click", createAnimationClip);
    if (deleteClip) deleteClip.addEventListener("click", deleteAnimationClip);
    if (renameClip) renameClip.addEventListener("click", openAnimationClipDialog);
    if (copyClip) copyClip.addEventListener("click", duplicateAnimationClip);
    if (duration) {
        duration.addEventListener("change", () => setAnimationClipDuration(duration.value));
        duration.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                duration.blur();
            }
        });
    }
    if (toggle) {
        toggle.addEventListener("click", () => {
            if (state.animationPlaying) pauseAnimation();
            else playAnimation();
        });
    }
    if (insertKey) insertKey.addEventListener("click", insertAnimationKeyframe);
    if (weightsKey) weightsKey.addEventListener("click", insertAnimationWeightsKeyframe);
    if (deleteKey) deleteKey.addEventListener("click", deleteAnimationKeyframe);
    if (interpolation) {
        interpolation.addEventListener("change", () => setSelectedAnimationInterpolation(interpolation.value));
    }
    if (exit) exit.addEventListener("click", () => stopAnimationPreview(true));
    if (scrub) {
        scrub.addEventListener("input", () => seekAnimation(Number(scrub.value)));
    }
    if (select) {
        select.addEventListener("change", () => {
            state.animationClipIndex = Math.max(0, Number(select.value) || 0);
            state.animationTime = 0;
            state.animationPlaying = false;
            window.cancelAnimationFrame(state.animationFrame);
            state.animationFrame = 0;
            updateAnimationUI();
            if (state.animationMode) renderAnimationFrame();
        });
    }
}

function initAnimationClipDialog() {
    const dialog = $("#animation-clip-dialog");
    const input = $("#animation-clip-name-input");
    if (!dialog) return;
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) closeAnimationClipDialog();
    });
    $$("[data-animation-clip-action]", dialog).forEach((button) => {
        button.addEventListener("click", (event) => {
            event.stopPropagation();
            if (button.dataset.animationClipAction === "apply") applyAnimationClipName();
            else closeAnimationClipDialog();
        });
    });
    if (input) {
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                applyAnimationClipName();
            }
        });
    }
}

/* ------------------------------ editor UI ------------------------------ */

function nodeChildren(model) {
    const ids = new Set(model.nodes.map((node) => node.id));
    const children = new Map();
    model.nodes.forEach((node) => {
        if (!node.parent || !ids.has(node.parent)) return;
        if (!children.has(node.parent)) children.set(node.parent, []);
        children.get(node.parent).push(node);
    });
    return children;
}

function nodeById(model, nodeId) {
    return model && nodeId !== null && nodeId !== undefined ? model.nodes.find((node) => node.id === nodeId) : null;
}

function nodeHasAncestorInSet(model, nodeId, set) {
    let cursor = nodeById(model, nodeId);
    while (cursor) {
        if (set.has(cursor.id)) return true;
        cursor = cursor.parent ? nodeById(model, cursor.parent) : null;
    }
    return false;
}

function isNodeHidden(nodeId) {
    return nodeHasAncestorInSet(state.model, nodeId, state.editorHidden);
}

function isNodeLocked(nodeId) {
    return nodeHasAncestorInSet(state.model, nodeId, state.editorLocked);
}

function toggleEditorSet(kind, nodeId) {
    const set = kind === "hidden" ? state.editorHidden : state.editorLocked;
    if (set.has(nodeId)) set.delete(nodeId);
    else set.add(nodeId);
    pushHistory(kind === "hidden" ? "切换节点显隐" : "切换节点锁定");
    if (state.animationMode) stopAnimationPreview(false);
    updateSceneTree();
    renderModel(false);
    renderInspector();
    state.dirty = true;
    updateHistoryUI();
    saveStateLabel();
}

function isNodeDescendant(model, nodeId, ancestorId) {
    let cursor = nodeById(model, nodeId);
    while (cursor && cursor.parent) {
        if (cursor.parent === ancestorId) return true;
        cursor = nodeById(model, cursor.parent);
    }
    return false;
}

function invertMatrix(matrix) {
    const rows = [];
    for (let row = 0; row < 4; row += 1) {
        rows.push([
            matrix[row], matrix[4 + row], matrix[8 + row], matrix[12 + row],
            row === 0 ? 1 : 0, row === 1 ? 1 : 0, row === 2 ? 1 : 0, row === 3 ? 1 : 0
        ]);
    }
    for (let col = 0; col < 4; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < 4; row += 1) {
            if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
        }
        if (Math.abs(rows[pivot][col]) < 1e-8) return null;
        [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
        const divisor = rows[col][col];
        for (let i = 0; i < 8; i += 1) rows[col][i] /= divisor;
        for (let row = 0; row < 4; row += 1) {
            if (row === col) continue;
            const factor = rows[row][col];
            for (let i = 0; i < 8; i += 1) rows[row][i] -= factor * rows[col][i];
        }
    }
    const out = new Array(16);
    for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 4; col += 1) out[col * 4 + row] = rows[row][4 + col];
    }
    return out;
}

function decomposeMatrix(matrix) {
    let sx = Math.hypot(matrix[0], matrix[1], matrix[2]) || 1;
    const sy = Math.hypot(matrix[4], matrix[5], matrix[6]) || 1;
    let sz = Math.hypot(matrix[8], matrix[9], matrix[10]) || 1;
    if (matrixDeterminant(matrix) < 0) {
        sx = -sx;
        sz = -sz;
    }
    const r00 = matrix[0] / sx, r10 = matrix[1] / sx, r20 = matrix[2] / sx;
    const r01 = matrix[4] / sy, r11 = matrix[5] / sy, r21 = matrix[6] / sy;
    const r02 = matrix[8] / sz, r12 = matrix[9] / sz, r22 = matrix[10] / sz;
    const trace = r00 + r11 + r22;
    let x, y, z, w;
    if (trace > 0) {
        const s = Math.sqrt(trace + 1) * 2;
        w = 0.25 * s;
        x = (r21 - r12) / s;
        y = (r02 - r20) / s;
        z = (r10 - r01) / s;
    } else if (r00 > r11 && r00 > r22) {
        const s = Math.sqrt(1 + r00 - r11 - r22) * 2;
        w = (r21 - r12) / s;
        x = 0.25 * s;
        y = (r01 + r10) / s;
        z = (r02 + r20) / s;
    } else if (r11 > r22) {
        const s = Math.sqrt(1 + r11 - r00 - r22) * 2;
        w = (r02 - r20) / s;
        x = (r01 + r10) / s;
        y = 0.25 * s;
        z = (r12 + r21) / s;
    } else {
        const s = Math.sqrt(1 + r22 - r00 - r11) * 2;
        w = (r10 - r01) / s;
        x = (r02 + r20) / s;
        y = (r12 + r21) / s;
        z = 0.25 * s;
    }
    const length = Math.hypot(x, y, z, w) || 1;
    return {
        translation: [matrix[12], matrix[13], matrix[14]],
        rotation: [x / length, y / length, z / length, w / length],
        scale: [sx, sy, sz]
    };
}

function reparentNode(nodeId, parentId) {
    if (!state.model) return false;
    const node = nodeById(state.model, nodeId);
    if (!node) return false;
    if (isNodeLocked(nodeId) || (parentId !== null && parentId !== undefined && isNodeLocked(parentId))) {
        toast("节点已锁定，先在层级里解锁再移动。", 2800);
        return false;
    }
    if (parentId !== null && parentId !== undefined) {
        if (parentId === nodeId) {
            toast("节点不能挂到自己下面。", 2600);
            return false;
        }
        if (isNodeDescendant(state.model, parentId, nodeId)) {
            toast("不能把父节点拖进自己的子树。", 3000);
            return false;
        }
    }
    const nextParent = parentId === undefined || parentId === null ? null : parentId;
    if ((node.parent || null) === nextParent) return false;
    const before = worldMatrices(state.model);
    const worldBefore = before.get(nodeId);
    const parentWorld = nextParent ? before.get(nextParent) : null;
    if (worldBefore) {
        const inverseParent = parentWorld ? invertMatrix(parentWorld) : null;
        const local = parentWorld && inverseParent ? multiplyMatrix(inverseParent, worldBefore) : nodeMatrix(node);
        const trs = decomposeMatrix(local);
        node.matrix = undefined;
        node.translation = trs.translation;
        node.rotation = trs.rotation;
        node.scale = trs.scale;
    }
    if (nextParent) node.parent = nextParent;
    else delete node.parent;
    state.localBounds = null;
    pushHistory(`移动层级 ${node.name || node.id}`);
    renderModel(false);
    updateAllUI();
    saveStateLabel();
    toast(`已把「${node.name || node.id}」挂到 ${nextParent ? (nodeById(state.model, nextParent).name || nextParent) : "Scene"}。`, 2600);
    return true;
}

function updateSceneTree() {
    const tree = $("#scene-tree");
    if (!tree) return;
    const model = state.model;
    tree.innerHTML = "";
    const root = document.createElement("div");
    root.className = "tree-row tree-root";
    root.dataset.dropRoot = "true";
    root.innerHTML = `<span class="tree-caret">${uiIcon("chevron-down")}</span><span class="tree-icon">${uiIcon("cube")}</span><b>Scene</b>`;
    root.addEventListener("dragover", (event) => {
        if (!state.dragNodeId) return;
        event.preventDefault();
        root.classList.add("is-drop-target");
    });
    root.addEventListener("dragleave", () => root.classList.remove("is-drop-target"));
    root.addEventListener("drop", (event) => {
        event.preventDefault();
        root.classList.remove("is-drop-target");
        if (state.dragNodeId) reparentNode(state.dragNodeId, null);
        state.dragNodeId = null;
    });
    tree.appendChild(root);

    if (!model || !model.nodes.length) {
        const empty = document.createElement("div");
        empty.className = "empty-tree";
        empty.innerHTML = `<span class="empty-tree-icon">${uiIcon("plus")}</span><b>还没有节点</b><span>新建空场景，或导入 glTF / GLB / .scene.json 后，节点会显示在这里。</span>`;
        tree.appendChild(empty);
        return;
    }

    const children = nodeChildren(model);
    const roots = model.nodes.filter((node) => !node.parent || !model.nodes.some((parent) => parent.id === node.parent));

    const queryInput = $("#scene-search");
    const query = queryInput ? queryInput.value.trim().toLowerCase() : "";
    let visibleIds = null;
    if (query) {
        visibleIds = new Set();
        const byId = new Map(model.nodes.map((node) => [node.id, node]));
        model.nodes.forEach((node) => {
            if (!`${node.name || ""} ${node.id}`.toLowerCase().includes(query)) return;
            let cursor = node;
            while (cursor && !visibleIds.has(cursor.id)) {
                visibleIds.add(cursor.id);
                cursor = cursor.parent ? byId.get(cursor.parent) : null;
            }
        });
    }

    if (query && !visibleIds.size) {
        const empty = document.createElement("div");
        empty.className = "empty-tree";
        empty.innerHTML = `<span class="empty-tree-icon">${uiIcon("search")}</span><b>没有匹配的节点</b><span>换个名称或节点 ID 再试试。</span>`;
        tree.appendChild(empty);
        return;
    }

    function addNode(node, depth) {
        if (visibleIds && !visibleIds.has(node.id)) return;
        const kids = children.get(node.id) || [];
        const row = document.createElement("div");
        row.className = "tree-row tree-node";
        row.dataset.nodeId = node.id;
        row.style.paddingLeft = `${10 + depth * 13}px`;
        const caret = document.createElement("span");
        caret.className = "tree-caret";
        if (kids.length) caret.innerHTML = uiIcon("chevron-down");
        else caret.classList.add("is-leaf");
        const icon = document.createElement("span");
        if (isHelperNode(node)) {
            const kind = node.editorHelper === "camera" ? "camera" : node.editorHelper === "light" ? "light" : "layers";
            icon.className = `tree-helper-icon is-${kind}`;
            icon.innerHTML = uiIcon(kind);
            icon.title = helperLabel(node);
        } else {
            const isMesh = node.mesh !== undefined;
            icon.className = `tree-node-icon ${isMesh ? "is-mesh" : "is-group"}`;
            icon.innerHTML = uiIcon(isMesh ? "cube" : "layers");
        }
        const name = document.createElement("b");
        name.textContent = node.name || node.id;
        const chosen = document.createElement("span");
        chosen.className = "tree-selected";
        chosen.innerHTML = "<i></i>已选";
        const visibility = document.createElement("span");
        const hidden = nodeHasAncestorInSet(model, node.id, state.editorHidden);
        visibility.className = `tree-toggle tree-eye${hidden ? " is-off" : ""}`;
        visibility.innerHTML = uiIcon(hidden ? "eye-off" : "eye");
        visibility.title = hidden ? "显示节点" : "隐藏节点";
        visibility.setAttribute("role", "button");
        visibility.tabIndex = 0;
        const lock = document.createElement("span");
        const locked = nodeHasAncestorInSet(model, node.id, state.editorLocked);
        lock.className = `tree-toggle tree-lock${locked ? " is-on" : ""}`;
        lock.innerHTML = uiIcon(locked ? "lock" : "unlock");
        lock.title = locked ? "解锁节点" : "锁定节点";
        lock.setAttribute("role", "button");
        lock.tabIndex = 0;
        const actions = document.createElement("span");
        actions.className = "tree-actions";
        actions.innerHTML = uiIcon("more");
        actions.title = "复制 / 重命名 / 删除";
        actions.setAttribute("role", "button");
        actions.tabIndex = 0;
        row.append(caret, icon, name, chosen, visibility, lock, actions);
        if (state.selectedNodes.includes(node.id) || state.selectedNode === node.id) row.classList.add("is-selected");
        if (isNodeHidden(node.id)) row.classList.add("is-hidden-node");
        if (isNodeLocked(node.id)) row.classList.add("is-locked-node");
        row.draggable = true;
        row.addEventListener("click", (event) => selectNode(node.id, event.ctrlKey || event.metaKey || event.shiftKey));
        row.addEventListener("dragstart", (event) => {
            if (event.target.closest && event.target.closest("button, input, textarea, select")) {
                event.preventDefault();
                return;
            }
            state.dragNodeId = node.id;
            if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", String(node.id));
            }
        });
        row.addEventListener("dragend", () => {
            state.dragNodeId = null;
            tree.querySelectorAll(".is-drop-target").forEach((item) => item.classList.remove("is-drop-target"));
        });
        row.addEventListener("dragover", (event) => {
            if (!state.dragNodeId || state.dragNodeId === node.id) return;
            if (isNodeDescendant(model, node.id, state.dragNodeId)) return;
            event.preventDefault();
            event.stopPropagation();
            row.classList.add("is-drop-target");
        });
        row.addEventListener("dragleave", () => row.classList.remove("is-drop-target"));
        row.addEventListener("drop", (event) => {
            event.preventDefault();
            event.stopPropagation();
            row.classList.remove("is-drop-target");
            const childId = state.dragNodeId;
            state.dragNodeId = null;
            if (childId) reparentNode(childId, node.id);
        });
        visibility.addEventListener("click", (event) => {
            event.stopPropagation();
            toggleEditorSet("hidden", node.id);
        });
        visibility.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            event.stopPropagation();
            toggleEditorSet("hidden", node.id);
        });
        lock.addEventListener("click", (event) => {
            event.stopPropagation();
            toggleEditorSet("locked", node.id);
        });
        lock.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            event.stopPropagation();
            toggleEditorSet("locked", node.id);
        });
        actions.addEventListener("click", (event) => {
            event.stopPropagation();
            openTreeMenu(node.id, event.clientX, event.clientY);
        });
        actions.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            event.stopPropagation();
            const rect = actions.getBoundingClientRect();
            openTreeMenu(node.id, rect.left, rect.bottom + 4);
        });
        row.addEventListener("contextmenu", (event) => {
            event.preventDefault();
            openTreeMenu(node.id, event.clientX, event.clientY);
        });
        row.addEventListener("dblclick", (event) => {
            event.preventDefault();
            beginRename(node.id);
        });
        tree.appendChild(row);
        kids.forEach((kid) => addNode(kid, depth + 1));
    }

    roots.forEach((node) => addNode(node, 0));
}

function updateSkeletonTree() {
    const tab = $('[data-left-tab="skeleton"]');
    const pane = $('[data-left-pane="skeleton"]');
    const tree = $("#skeleton-tree");
    const meta = $("#skeleton-meta");
    if (!tab || !pane || !tree) return;

    const model = state.model;
    const skins = model && model.skins ? model.skins : [];
    const jointIds = new Set();
    const skinOf = new Map();
    skins.forEach((skin, skinIndex) => {
        (skin.joints || []).forEach((id) => {
            jointIds.add(id);
            if (!skinOf.has(id)) skinOf.set(id, skinIndex);
        });
    });

    tab.hidden = !jointIds.size;
    if (!jointIds.size) {
        tree.innerHTML = "";
        if (meta) meta.textContent = "导入带蒙皮的模型后显示关节层级。";
        if (tab.classList.contains("is-active")) {
            const sceneTab = $('[data-left-tab="scene"]');
            const scenePane = $('[data-left-pane="scene"]');
            $$('[data-left-tab]').forEach((item) => {
                const active = item === sceneTab;
                item.classList.toggle("is-active", active);
                item.setAttribute("aria-selected", active ? "true" : "false");
            });
            $$('[data-left-pane]').forEach((item) => {
                item.hidden = item !== scenePane;
            });
        } else {
            pane.hidden = true;
        }
        return;
    }

    const byId = new Map(model.nodes.map((node) => [node.id, node]));
    const children = new Map();
    const roots = [];
    jointIds.forEach((id) => {
        const node = byId.get(id);
        if (!node) return;
        if (node.parent && jointIds.has(node.parent)) {
            if (!children.has(node.parent)) children.set(node.parent, []);
            children.get(node.parent).push(node);
        } else {
            roots.push(node);
        }
    });

    if (meta) {
        meta.textContent = `${skins.length} 个蒙皮 · ${jointIds.size} 个关节 · 选中关节后在对象页编辑 TRS`;
    }
    tree.innerHTML = "";
    const added = new Set();

    function addJoint(node, depth) {
        if (!node || added.has(node.id)) return;
        added.add(node.id);
        const kids = (children.get(node.id) || []).sort((a, b) => a.id.localeCompare(b.id));
        const row = document.createElement("div");
        row.className = "tree-row tree-node";
        row.dataset.nodeId = node.id;
        row.style.paddingLeft = `${10 + depth * 13}px`;
        const caret = document.createElement("span");
        caret.className = "tree-caret";
        if (kids.length) caret.innerHTML = uiIcon("chevron-down");
        else caret.classList.add("is-leaf");
        const icon = document.createElement("span");
        icon.className = "tree-icon";
        icon.innerHTML = uiIcon("joint");
        const name = document.createElement("b");
        name.textContent = node.name || node.id;
        const badge = document.createElement("span");
        badge.className = "joint-skin";
        badge.textContent = `S${skinOf.get(node.id) || 0}`;
        row.append(caret, icon, name, badge);
        if (state.selectedNode === node.id) row.classList.add("is-selected");
        row.addEventListener("click", () => {
            if (!state.skeleton) {
                state.skeleton = true;
                updateSkeletonButton();
            }
            selectNode(node.id);
        });
        tree.appendChild(row);
        kids.forEach((kid) => addJoint(kid, depth + 1));
    }

    roots.sort((a, b) => a.id.localeCompare(b.id)).forEach((node) => addJoint(node, 0));
    model.nodes.filter((node) => jointIds.has(node.id) && !added.has(node.id)).forEach((node) => addJoint(node, 0));
}

function updateStats() {
    const model = state.model;
    const allNodes = model ? model.nodes : [];
    const helperNodes = allNodes.filter(isHelperNode);
    const modelNodes = allNodes.filter((node) => !isHelperNode(node));
    const usedMeshes = new Set(modelNodes.map((node) => node.mesh).filter((index) => Number.isInteger(index)));
    const usedMaterials = new Set();
    usedMeshes.forEach((index) => {
        const mesh = model.meshes[index];
        (mesh && mesh.primitives ? mesh.primitives : []).forEach((primitive) => {
            if (Number.isInteger(primitive.material)) usedMaterials.add(primitive.material);
        });
    });
    const nodeCount = modelNodes.length;
    const meshCount = usedMeshes.size;
    const materialCount = usedMaterials.size;
    const textureCount = model ? model.textures.length : 0;
    const animationCount = model && model.animations ? model.animations.length : 0;
    const skinCount = model && model.skins ? model.skins.length : 0;
    const leftCount = $("#left-count");
    if (leftCount) leftCount.textContent = String(allNodes.length);

    const sceneStats = $(".scene-stats");
    if (sceneStats) {
        const spans = $$("span", sceneStats);
        if (spans[0]) spans[0].textContent = `节点 ${nodeCount} · Mesh ${meshCount}`;
        if (spans[1]) spans[1].textContent = `材质 ${materialCount} · 贴图 ${textureCount}`;
        if (spans[2]) spans[2].textContent = model && helperNodes.length
            ? `辅助 ${helperNodes.length} · 动画 ${animationCount} · 蒙皮 ${skinCount}`
            : `动画 ${animationCount} · 蒙皮 ${skinCount}`;
    }

    const statNodes = $("#stat-nodes");
    const statTextures = $("#stat-textures");
    const statTriangles = $("#stat-triangles");
    const statSize = $("#stat-size");
    if (statNodes) statNodes.textContent = helperNodes.length ? `模型 ${nodeCount} · 辅助 ${helperNodes.length}` : `节点 ${nodeCount}`;
    if (statTextures) statTextures.textContent = `贴图 ${textureCount}`;
    if (statTriangles) {
        const parts = [`三角形 ${Math.round(state.triangles).toLocaleString()}`];
        if (state.lines) parts.push(`线 ${Math.round(state.lines).toLocaleString()}`);
        if (state.points) parts.push(`点 ${Math.round(state.points).toLocaleString()}`);
        statTriangles.textContent = parts.join(" · ");
    }
    if (statSize) {
        const bytes = state.result && state.result.sourceBytes ? state.result.sourceBytes.byteLength : 0;
        statSize.textContent = bytes ? `${(bytes / 1024).toFixed(1)} KB` : "0 B";
    }
    const editorState = $("#editor-state");
    if (editorState) editorState.textContent = model ? "模型已加载" : "编辑器就绪";
}

function assignMaterialToSelected(materialIndex) {
    const info = selectedMeshInfo(selectedNodeInfo());
    if (!info || !Number.isInteger(materialIndex) || !state.model.materials[materialIndex]) {
        toast("先在场景里选中一个 Mesh 节点。", 2800);
        return;
    }
    const material = state.model.materials[materialIndex];
    const previous = info.primitive.material;
    info.primitive.material = materialIndex;
    state.selectedPrimitive = info.primitiveIndex;
    pushHistory(`指派材质 ${material.name || materialIndex}`);
    renderModel(false);
    renderInspector();
    updateSceneTree();
    renderResourcePane();
    saveStateLabel();
    toast(`已把「${material.name || `material-${materialIndex}`}」指派给当前 primitive。`);
    if (Number.isInteger(previous) && previous !== materialIndex) {
        // 不主动删除旧材质，保留在资源面板里供其他 primitive 复用。
    }
}

function assignTextureToSelected(textureIndex) {
    const info = selectedMeshInfo(selectedNodeInfo());
    if (!info || !info.material || !state.model.textures[textureIndex]) {
        toast("先选中带材质的 Mesh，再点贴图。", 2800);
        return;
    }
    const previous = info.material.baseColorTexture;
    info.material.baseColorTexture = textureIndex;
    releaseUnusedTexture(previous);
    pushHistory("指派基础贴图");
    renderModel(false);
    renderInspector();
    renderResourcePane();
    saveStateLabel();
    toast(`已把贴图「${state.model.textures[textureIndex].name || textureIndex}」设为 Base color。`);
}

function renderResourcePane() {
    const pane = $('[data-left-pane="resources"]');
    if (!pane) return;
    const model = state.model;
    if (!model) return;
    const empty = pane.querySelector(".empty-resource");
    if (empty) empty.hidden = true;
    const old = pane.querySelector(".asset-list");
    if (old) old.remove();
    const box = document.createElement("div");
    box.className = "asset-list";
    const queryInput = $("#resource-search");
    const query = queryInput ? queryInput.value.trim().toLowerCase() : "";
    const heading = (label, count) => {
        const title = document.createElement("div");
        title.className = "asset-heading";
        title.textContent = `${label} · ${count}`;
        return title;
    };
    const materials = model.materials.filter((material, index) => {
        return !query || `${material.name || ""} material-${index}`.toLowerCase().includes(query);
    });
    box.appendChild(heading("材质 · 点击指派给当前 primitive", materials.length));
    materials.forEach((material) => {
        const index = model.materials.indexOf(material);
        const row = document.createElement("div");
        row.className = "asset-row";
        const info = selectedMeshInfo(selectedNodeInfo());
        if (info && info.materialIndex === index) row.classList.add("is-active");
        row.title = "点击指派给当前选中的 primitive";
        const swatch = document.createElement("i");
        swatch.style.background = materialColor(material);
        const name = document.createElement("span");
        name.textContent = material.name || `material-${index}`;
        row.append(swatch, name);
        row.addEventListener("click", () => assignMaterialToSelected(index));
        box.appendChild(row);
    });
    const textures = model.textures.filter((texture, index) => {
        return !query || `${texture.name || ""} texture-${index}`.toLowerCase().includes(query);
    });
    box.appendChild(heading("贴图 · 点击指派为 Base color", textures.length));
    textures.forEach((texture) => {
        const index = model.textures.indexOf(texture);
        const row = document.createElement("div");
        row.className = "asset-row";
        row.title = "点击把该贴图设置为当前材质的基础贴图";
        const badge = document.createElement("b");
        badge.textContent = texture.source ? "IMG" : "—";
        const name = document.createElement("span");
        name.textContent = texture.name || `texture-${index}`;
        row.append(badge, name);
        row.addEventListener("click", () => assignTextureToSelected(index));
        box.appendChild(row);
    });
    pane.appendChild(box);
}

function selectedNodeInfo() {
    if (!state.model || !state.selectedNode) return null;
    return state.model.nodes.find((node) => node.id === state.selectedNode) || null;
}

function selectedMeshInfo(node) {
    if (!state.model || !node || node.mesh === undefined) return null;
    const mesh = state.model.meshes[node.mesh];
    if (!mesh || !mesh.primitives.length) return null;
    const primitiveIndex = Number.isInteger(state.selectedPrimitive)
        && state.selectedPrimitive >= 0
        && state.selectedPrimitive < mesh.primitives.length
        ? state.selectedPrimitive
        : 0;
    if (state.selectedPrimitive !== primitiveIndex) state.selectedPrimitive = primitiveIndex;
    const primitive = mesh.primitives[primitiveIndex];
    const materialIndex = Number.isInteger(primitive.material) ? primitive.material : -1;
    const material = state.model.materials[primitive.material] || null;
    return { mesh, primitive, primitiveIndex, material, materialIndex };
}

const TOOL_LABELS = { select: "选择", move: "移动", rotate: "旋转", scale: "缩放" };

function primitivePicker(info) {
    if (!info || info.mesh.primitives.length < 2) return "";
    const options = info.mesh.primitives.map((primitive, index) => {
        const material = state.model.materials[primitive.material];
        const name = material && material.name ? material.name : "无材质";
        return `<option value="${index}"${index === info.primitiveIndex ? " selected" : ""}>${index + 1} / ${info.mesh.primitives.length} · ${escapeHtml(name)}</option>`;
    }).join("");
    return `<div class="material-row primitive-row"><span>Primitive</span><select data-primitive-index aria-label="Primitive">${options}</select></div>`;
}

function updateTransformState() {
    const el = $("#transform-state");
    if (!el) return;
    const node = selectedNodeInfo();
    el.textContent = node
        ? `${TOOL_LABELS[state.tool] || "选择"} · ${node.name || node.id}`
        : `${TOOL_LABELS[state.tool] || "选择"} · 未选中`;
}

function updateHistoryUI() {
    const undoButton = $("[data-undo]");
    const redoButton = $("[data-redo]");
    const saveButton = $("[data-save]");
    const historyState = $("#history-state");
    const saveState = $("#save-state");
    if (undoButton) undoButton.disabled = !state.model || state.historyIndex <= 0;
    if (redoButton) redoButton.disabled = !state.model || state.historyIndex >= state.history.length - 1;
    if (saveButton) saveButton.disabled = !state.model;
    if (historyState) historyState.textContent = `历史 ${Math.max(0, state.historyIndex)} / ${Math.max(0, state.history.length - 1)} 步`;
    if (saveState) {
        saveState.textContent = !state.model ? "未加载模型" : state.dirty ? "未保存更改" : "未修改";
    }
}

function resetHistory(dirty = false) {
    state.history = [{ label: "初始", snapshot: snapshotModel(state.model) }];
    state.historyIndex = 0;
    state.dirty = dirty;
    updateHistoryUI();
}

function pushHistory(label) {
    if (!state.model) return;
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push({ label: label || "编辑", snapshot: snapshotModel(state.model) });
    while (state.history.length > state.historyLimit) state.history.shift();
    state.historyIndex = state.history.length - 1;
    state.dirty = true;
    updateHistoryUI();
}

function applyHistorySnapshot(snapshot) {
    if (!state.model || !snapshot || !snapshot.model) return;
    restoreModelSnapshot(snapshot);
    state.localBounds = null;
    renderModel(false);
    updateAllUI();
}

function undo() {
    if (!state.model || state.historyIndex <= 0) return;
    state.historyIndex -= 1;
    applyHistorySnapshot(state.history[state.historyIndex].snapshot);
    state.dirty = true;
    updateHistoryUI();
}

function redo() {
    if (!state.model || state.historyIndex >= state.history.length - 1) return;
    state.historyIndex += 1;
    applyHistorySnapshot(state.history[state.historyIndex].snapshot);
    state.dirty = true;
    updateHistoryUI();
}

function markDirty() {
    state.dirty = true;
    updateHistoryUI();
}

function pruneEditorMembership() {
    if (!state.model) return;
    const ids = new Set((state.model.nodes || []).map((node) => node.id));
    state.editorHidden = new Set([...state.editorHidden].filter((id) => ids.has(id)));
    state.editorLocked = new Set([...state.editorLocked].filter((id) => ids.has(id)));
    state.animationConstraints = (state.animationConstraints || [])
        .filter((constraint) => ids.has(constraint.node) && ids.has(constraint.target));
    if (state.mainLightId && !ids.has(state.mainLightId)) state.mainLightId = null;
    if (state.cameraView && !ids.has(state.cameraView.nodeId)) state.cameraView = null;
    state.selectedNodes = state.selectedNodes.filter((id) => ids.has(id));
    if (state.selectedNode && !ids.has(state.selectedNode)) {
        state.selectedNode = null;
        state.selectedPrimitive = 0;
    }
}

function editorDocumentState() {
    pruneEditorMembership();
    return {
        grid: state.grid,
        snap: state.snap,
        selectedNode: state.selectedNode,
        selectedNodes: state.selectedNodes.slice(),
        animationClipIndex: state.animationClipIndex,
        animationLayers: (state.animationLayers || []).map((layer) => ({ ...layer })),
        animationConstraints: (state.animationConstraints || []).map((constraint) => ({ ...constraint })),
        mainLightId: state.mainLightId,
        hidden: [...state.editorHidden],
        locked: [...state.editorLocked],
        helpers: (state.model && state.model.nodes || [])
            .filter((node) => isHelperNode(node))
            .map((node) => node.id)
    };
}

function saveProject() {
    if (!state.model) {
        toast("请先新建场景或导入模型再保存。");
        return false;
    }
    try {
        const name = fileName(state.file).replace(/\.(glb|gltf|obj|stl|ply|modelasset\.json|scene\.json|scene|json)$/i, "");
        downloadBlob(new Blob([sceneDocumentToJson(state.model, editorDocumentState())], { type: "application/json" }), `${name || "untitled"}.scene.json`);
        state.dirty = false;
        updateHistoryUI();
        saveStateLabel();
        toast("工程已保存为 .scene.json。");
        return true;
    } catch (error) {
        toast(`保存失败：${error && error.message ? error.message : "未知错误"}`);
        return false;
    }
}

function previewMaterialFactor(material) {
    const factor = materialFactor(material);
    // 视口着色器仍是单方向光 + 顶点色；这里把 metallic / roughness / emissive 折算进顶点色，
    // 让参数变化立即可见。真实 PBR / 法线 / ORM 贴图仍以文件为准，导出不受影响。
    const metallic = clamp(Number(material && material.metallicFactor) || 0, 0, 1);
    const roughness = clamp(material && material.roughnessFactor !== undefined ? Number(material.roughnessFactor) : 0.45, 0, 1);
    const emissive = material && Array.isArray(material.emissiveFactor) ? material.emissiveFactor : [0, 0, 0];
    const base = [factor[0], factor[1], factor[2]];
    const neutral = [0.72, 0.78, 0.86];
    let color = base.map((component, index) => (
        component * (1 - metallic * 0.28) + neutral[index] * metallic * 0.28
    ));
    color = color.map((component) => component * (1 - roughness * 0.16));
    color = color.map((component, index) => clamp(component + (Number(emissive[index]) || 0) * 0.75, 0, 1));
    return [color[0], color[1], color[2], factor[3]];
}

function factorToCssHex(factor) {
    return `#${[factor[0], factor[1], factor[2]].map((value) => Math.round(clamp(Number(value) || 0, 0, 1) * 255).toString(16).padStart(2, "0")).join("")}`;
}

function materialFactor(material) {
    const factor = material && material.baseColorFactor && material.baseColorFactor.length >= 3
        ? material.baseColorFactor
        : [1, 1, 1, 1];
    return [
        clamp(Number(factor[0]) || 0, 0, 1),
        clamp(Number(factor[1]) || 0, 0, 1),
        clamp(Number(factor[2]) || 0, 0, 1),
        factor[3] === undefined ? 1 : clamp(Number(factor[3]), 0, 1)
    ];
}

function factorToHex(factor) {
    return `#${[factor[0], factor[1], factor[2]].map((value) => Math.round(clamp(Number(value) || 0, 0, 1) * 255).toString(16).padStart(2, "0")).join("")}`;
}

function parseHexColor(text) {
    const match = String(text || "").trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!match) return null;
    let hex = match[1];
    if (hex.length === 3) hex = hex.split("").map((char) => char + char).join("");
    return [
        parseInt(hex.slice(0, 2), 16) / 255,
        parseInt(hex.slice(2, 4), 16) / 255,
        parseInt(hex.slice(4, 6), 16) / 255
    ];
}

function ensureSelectedMaterial() {
    const info = selectedMeshInfo(selectedNodeInfo());
    if (!info) return null;
    if (info.material && info.materialIndex >= 0) return info;
    const name = `${selectedNodeInfo().name || "Material"} Material`;
    state.model.materials.push({
        name,
        baseColorFactor: [0.72, 0.74, 0.78, 1],
        metallicFactor: 0,
        roughnessFactor: 0.45,
        alphaMode: "OPAQUE"
    });
    info.primitive.material = state.model.materials.length - 1;
    info.materialIndex = info.primitive.material;
    info.material = state.model.materials[info.materialIndex];
    return info;
}

function materialTexture(material, key = "baseColorTexture") {
    if (!material || material[key] === undefined) return null;
    const index = material[key];
    return state.model.textures && state.model.textures[index] ? state.model.textures[index] : null;
}

const MATERIAL_TEXTURE_KEYS = ["baseColorTexture", "metallicRoughnessTexture", "normalTexture", "emissiveTexture", "occlusionTexture"];
const TEXTURE_SLOT_LABELS = {
    baseColorTexture: "Base color",
    metallicRoughnessTexture: "Metallic / Roughness",
    normalTexture: "Normal",
    emissiveTexture: "Emissive",
    occlusionTexture: "Occlusion"
};

function materialTextureRow(material, key, hasUV) {
    const texture = materialTexture(material, key);
    const preview = texturePreviewUrl(texture);
    return `<div class="material-row">
        <span>${TEXTURE_SLOT_LABELS[key]}</span>
        <div class="texture-control">
            <span class="texture-thumb">${preview ? `<img src="${preview}" alt="">` : "无"}</span>
            <div class="texture-actions">
                <button type="button" data-material-action="texture" data-texture-slot="${key}" ${hasUV ? "" : "disabled"}>${texture ? "更换" : "选择"}</button>
                ${texture ? `<button type="button" data-material-action="clear-texture" data-texture-slot="${key}">清除</button>` : ""}
            </div>
        </div>
    </div>`;
}

function texturePreviewUrl(texture) {
    if (!texture) return null;
    if (texture.source && texture.source.src) return texture.source.src;
    if (texture.__previewUrl) return texture.__previewUrl;
    if (texture.bytes && window.URL && window.Blob) {
        try {
            texture.__previewUrl = URL.createObjectURL(new Blob([texture.bytes], { type: texture.mimeType || "image/png" }));
            return texture.__previewUrl;
        } catch (error) {
            return null;
        }
    }
    return null;
}

function helperEditor(node) {
    if (node.editorHelper === "camera") {
        const camera = node.camera || {};
        const projection = camera.type === "orthographic" ? "orthographic" : "perspective";
        const fov = Number(camera.fov) || 45;
        const near = Number(camera.near) || 0.1;
        const far = Number(camera.far) || 100;
        const ortho = Number(camera.orthoSize) || 3;
        const active = state.cameraView && state.cameraView.nodeId === node.id;
        return `
            <div class="helper-block helper-block-camera">
                <div class="helper-head"><span>相机</span><em>Camera</em></div>
                <label class="helper-row">投影
                    <select data-camera-field="type">
                        <option value="perspective"${projection === "perspective" ? " selected" : ""}>透视</option>
                        <option value="orthographic"${projection === "orthographic" ? " selected" : ""}>正交</option>
                    </select>
                </label>
                <label class="helper-row"${projection === "perspective" ? "" : " hidden"}>视场
                    <input type="number" min="1" max="120" step="1" value="${formatNumber(fov, 1)}" data-camera-field="fov" title="FOV，单位度">
                </label>
                <label class="helper-row"${projection === "orthographic" ? "" : " hidden"}>正交尺寸
                    <input type="number" min="0.1" max="100" step="0.1" value="${formatNumber(ortho, 2)}" data-camera-field="orthoSize">
                </label>
                <div class="helper-grid">
                    <label class="helper-row">近裁<input type="number" min="0.001" max="100" step="0.01" value="${formatNumber(near, 2)}" data-camera-field="near"></label>
                    <label class="helper-row">远裁<input type="number" min="0.1" max="10000" step="1" value="${formatNumber(far, 2)}" data-camera-field="far"></label>
                </div>
                <button class="helper-action${active ? " is-active" : ""}" type="button" data-camera-action="${active ? "exit" : "enter"}">${active ? "退出机位视图" : "从机位查看"}</button>
                <div class="helper-note">相机朝向沿节点本地 -Z；视场角单位为度。投影与裁剪参数会实时应用到视口。</div>
            </div>`;
    }
    if (node.editorHelper === "light") {
        const light = node.light || {};
        const intensity = light.intensity === undefined ? 1 : Number(light.intensity);
        const ambient = light.ambient === undefined ? 0.55 : Number(light.ambient);
        const color = Array.isArray(light.color) ? light.color : [1, 1, 1];
        const main = state.mainLightId === node.id;
        return `
            <div class="helper-block">
                <div class="helper-head"><span>主光</span><em>Light</em></div>
                <label class="helper-row">颜色<input type="color" value="${factorToHex(color)}" data-light-field="color"></label>
                <div class="helper-grid">
                    <label class="helper-row">强度<input type="number" min="0" max="5" step="0.05" value="${formatNumber(intensity, 2)}" data-light-field="intensity"></label>
                    <label class="helper-row">环境<input type="number" min="0" max="1" step="0.01" value="${formatNumber(ambient, 2)}" data-light-field="ambient"></label>
                </div>
                <button class="helper-action${main ? " is-active" : ""}" type="button" data-light-action="main">${main ? "当前主光" : "设为主光"}</button>
                <div class="helper-note">方向取灯光世界位置（从场景原点指向灯光），灯在原点时回退默认方向；多个灯光时只应用主光。</div>
            </div>`;
    }
    return "";
}

function animationOrStaticRender() {
    if (state.animationMode) renderAnimationFrame();
    else renderModel(false);
}

function applyCameraNodeView(node) {
    if (!node || !state.model || !state.renderer) return;
    const matrices = worldMatrices(state.model, state.model.nodes);
    const matrix = matrices.get(node.id);
    if (!matrix) return;
    const eye = [matrix[12], matrix[13], matrix[14]];
    const forward = normalize3([-matrix[8], -matrix[9], -matrix[10]]);
    const center = state.bounds
        ? [(state.bounds.min[0] + state.bounds.max[0]) / 2, (state.bounds.min[1] + state.bounds.max[1]) / 2, (state.bounds.min[2] + state.bounds.max[2]) / 2]
        : [0, 0.5, 0];
    let focusDistance = (center[0] - eye[0]) * forward[0] + (center[1] - eye[1]) * forward[1] + (center[2] - eye[2]) * forward[2];
    if (focusDistance < 1) focusDistance = 5;
    const target = [eye[0] + forward[0] * focusDistance, eye[1] + forward[1] * focusDistance, eye[2] + forward[2] * focusDistance];
    const offset = [eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]];
    const distance = Math.max(0.001, Math.hypot(...offset));
    const camera = state.renderer.camera;
    const snapshot = {
        center: camera.center.slice ? camera.center.slice() : [...camera.center],
        distance: camera.distance,
        alpha: camera.alpha,
        beta: camera.beta,
        fov: camera.fov,
        projection: camera.projection,
        orthoSize: camera.orthoSize,
        near: camera.near,
        far: camera.far
    };
    if (!state.cameraView || state.cameraView.nodeId !== node.id) {
        state.cameraView = { nodeId: node.id, snapshot, fitDistance: state.fitDistance };
    }
    camera.center = target;
    camera.distance = distance;
    camera.alpha = Math.asin(clamp(offset[1] / distance, -1, 1)) / DEG;
    camera.beta = Math.atan2(offset[0], offset[2]) / DEG;
    if (node.camera) {
        if (node.camera.type === "orthographic") camera.projection = "orthographic";
        else camera.projection = "perspective";
        camera.fov = Number(node.camera.fov) || camera.fov;
        camera.near = Number(node.camera.near) || camera.near;
        camera.far = Number(node.camera.far) || camera.far;
        camera.orthoSize = Number(node.camera.orthoSize) || camera.orthoSize;
    }
    state.fitDistance = distance;
    camera.update();
}

function enterCameraNodeView(node) {
    if (!node) return;
    if (!node.camera) node.camera = { type: "perspective", fov: 45, near: 0.1, far: 100, orthoSize: 3 };
    applyCameraNodeView(node);
    animationOrStaticRender();
    renderInspector();
    toast(`已切换到相机「${node.name || node.id}」机位。`, 2600);
}

function exitCameraNodeView() {
    const view = state.cameraView;
    if (view && view.snapshot && state.renderer) {
        Object.assign(state.renderer.camera, view.snapshot);
        state.renderer.camera.update();
        state.fitDistance = view.fitDistance;
    }
    state.cameraView = null;
    animationOrStaticRender();
    renderInspector();
}

function renderInspector() {
    const node = selectedNodeInfo();
    const objectPane = $('[data-right-pane="object"]');
    const materialPane = $('[data-right-pane="material"]');
    const dataPane = $('[data-right-pane="data"]');

    if (objectPane) {
        if (!node) {
            objectPane.innerHTML = `<div class="inspector-empty"><span class="inspector-icon">${uiIcon("cube")}</span><b>没有选中对象</b><p>在场景树或视口里选择一个节点，这里会显示变换与材质。</p></div>`;
        } else {
            const info = selectedMeshInfo(node);
            const trs = trsFromNode(node);
            const euler = eulerDegrees(trs.rotation);
            const morphCount = info && info.mesh && info.mesh.primitives
                ? Math.max(0, ...info.mesh.primitives.map((primitive) => (primitive.targets || []).length))
                : 0;
            const morphWeights = (node.weights || (info && info.mesh && info.mesh.weights) || []);
            const morphRows = Array.from({ length: morphCount }, (_, index) => {
                const value = Number(morphWeights[index]) || 0;
                return `<div class="morph-row"><span>T${index}</span><input type="range" min="0" max="1" step="0.01" value="${formatNumber(value, 2)}" data-morph-weight="${index}" aria-label="Morph 权重 ${index}"><output>${formatNumber(value, 2)}</output></div>`;
            }).join("");
            const locked = isNodeLocked(node.id);
            const axis = (kind, index, label, value, step, unit) => `
                <label class="axis-field axis-${label.toLowerCase()}">
                    <span class="axis-tag" data-axis-drag="${kind}:${index}" ${locked ? 'aria-disabled="true"' : ""} title="横向拖动调值，Shift 为 10 倍步进">${label}</span>
                    <input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-transform="${kind}" data-axis="${index}" data-step="${step}" value="${formatNumber(value, 3)}" aria-label="${label} 轴" ${locked ? "disabled" : ""}>
                    <span class="axis-unit">${unit}</span>
                </label>`;
            objectPane.innerHTML = `
                <div class="inspector-form">
                    <div class="inspector-title"><span>${escapeHtml(node.name || node.id)}</span><i>${escapeHtml(isHelperNode(node) ? helperLabel(node) : node.mesh !== undefined ? "Mesh" : "Group")}</i></div>
                    ${isNodeLocked(node.id) ? '<div class="material-note is-warning">节点已锁定：Gizmo 和数值变换已禁用。</div>' : ""}
                    ${isNodeHidden(node.id) ? '<div class="material-note is-warning">节点已隐藏：视口中不渲染，但数据仍保留。</div>' : ""}
                    <label>节点 ID</label><div class="read-value">${escapeHtml(node.id)}</div>
                    <label>父节点</label><div class="read-value">${escapeHtml(node.parent || "Scene")}</div>
                    <div class="transform-stack">
                        <div class="transform-block">
                            <div class="transform-head"><span>位置</span><em>Location</em></div>
                            ${axis("translation", 0, "X", trs.translation[0], "0.1", "m")}
                            ${axis("translation", 1, "Y", trs.translation[1], "0.1", "m")}
                            ${axis("translation", 2, "Z", trs.translation[2], "0.1", "m")}
                        </div>
                        <div class="transform-block">
                            <div class="transform-head"><span>旋转</span><em>Rotation</em></div>
                            ${axis("rotation", 0, "X", euler[0], "5", "°")}
                            ${axis("rotation", 1, "Y", euler[1], "5", "°")}
                            ${axis("rotation", 2, "Z", euler[2], "5", "°")}
                        </div>
                        <div class="transform-block">
                            <div class="transform-head"><span>缩放</span><em>Scale</em></div>
                            ${axis("scale", 0, "X", trs.scale[0], "0.05", "×")}
                            ${axis("scale", 1, "Y", trs.scale[1], "0.05", "×")}
                            ${axis("scale", 2, "Z", trs.scale[2], "0.05", "×")}
                        </div>
                    </div>
                    ${helperEditor(node)}
                    <label>Mesh</label><div class="read-value">${info ? escapeHtml(info.mesh.name || `mesh-${node.mesh}`) : isHelperNode(node) ? "场景辅助对象" : "—"}</div>
                    ${morphCount ? `<div class="morph-block"><div class="morph-head"><span>Morph 权重</span><i>${morphCount} target</i></div>${morphRows}</div>` : ""}
                </div>`;
        }
    }

    if (materialPane) {
        const info = selectedMeshInfo(node);
        if (!info) {
            materialPane.innerHTML = `<div class="inspector-empty"><span class="inspector-icon">${uiIcon("sphere")}</span><b>没有材质</b><p>选择带 Mesh 的节点后，可以编辑颜色、金属度、粗糙度、Alpha 和本地贴图。</p></div>`;
        } else if (!info.material) {
            materialPane.innerHTML = `
                <div class="inspector-form">
                    ${primitivePicker(info)}
                    <div class="inspector-empty">
                        <span class="inspector-icon">${uiIcon("sphere")}</span>
                        <b>这个 Mesh 还没有材质</b>
                        <p>新建一个默认 PBR 材质后就可以改颜色和贴图。</p>
                        <button class="empty-secondary" type="button" data-material-action="create">新建默认材质</button>
                    </div>
                </div>`;
        } else {
            const material = info.material;
            const factor = materialFactor(material);
            const hex = factorToHex(factor);
            const metallic = material.metallicFactor === undefined ? 0 : material.metallicFactor;
            const roughness = material.roughnessFactor === undefined ? 0.45 : material.roughnessFactor;
            const alphaMode = material.alphaMode || "OPAQUE";
            const alphaCutoff = material.alphaCutoff === undefined ? 0.5 : material.alphaCutoff;
            const hasUV = Boolean(info.primitive.attributes && info.primitive.attributes.TEXCOORD_0 && info.primitive.attributes.TEXCOORD_0.length);
            const textureRows = MATERIAL_TEXTURE_KEYS.map((key) => materialTextureRow(material, key, hasUV)).join("");
            const emissiveFactor = Array.isArray(material.emissiveFactor) ? material.emissiveFactor : [0, 0, 0];
            const emissiveHex = factorToHex([emissiveFactor[0] || 0, emissiveFactor[1] || 0, emissiveFactor[2] || 0]);
            const normalScale = material.normalTextureScale === undefined ? 1 : material.normalTextureScale;
            const occlusionStrength = material.occlusionTextureStrength === undefined ? 1 : material.occlusionTextureStrength;
            materialPane.innerHTML = `
                <div class="inspector-form">
                    <div class="inspector-title"><span>${escapeHtml(material.name || "默认材质")}</span><i>PBR</i></div>
                    ${primitivePicker(info)}
                    <div class="material-form">
                        <div class="material-section">
                            <div class="material-section-head"><span>Base</span><em>颜色与透明度</em></div>
                            <div class="material-row">
                                <span>Base color</span>
                                <div class="color-control">
                                    <input type="color" data-material-color value="${hex}" aria-label="基础色">
                                    <input class="color-hex" type="text" data-material-hex value="${hex}" spellcheck="false" autocomplete="off" aria-label="基础色 HEX">
                                    <input class="spin-text alpha-text" type="text" inputmode="decimal" data-material-number="alpha" data-step="0.01" value="${formatNumber(factor[3], 2)}" aria-label="透明度">
                                </div>
                            </div>
                            <div class="material-row">
                                <span>Metallic</span>
                                <div class="slider-line">
                                    <input type="range" min="0" max="1" step="0.01" value="${formatNumber(metallic, 2)}" data-material-range="metallic" aria-label="金属度">
                                    <input class="spin-text" type="text" inputmode="decimal" data-material-number="metallic" data-step="0.01" value="${formatNumber(metallic, 2)}" aria-label="金属度">
                                </div>
                            </div>
                            <div class="material-row">
                                <span>Roughness</span>
                                <div class="slider-line">
                                    <input type="range" min="0" max="1" step="0.01" value="${formatNumber(roughness, 2)}" data-material-range="roughness" aria-label="粗糙度">
                                    <input class="spin-text" type="text" inputmode="decimal" data-material-number="roughness" data-step="0.01" value="${formatNumber(roughness, 2)}" aria-label="粗糙度">
                                </div>
                            </div>
                            <div class="material-row">
                                <span>Emissive</span>
                                <div class="color-control">
                                    <input type="color" data-material-emissive-color value="${emissiveHex}" aria-label="自发光颜色">
                                    <input class="spin-text" type="text" inputmode="decimal" data-material-number="emissive" data-step="0.01" value="${formatNumber(emissiveFactor[0] || 0, 2)}" aria-label="自发光强度">
                                </div>
                            </div>
                        </div>
                        <div class="material-section" style="margin-top:8px">
                            <div class="material-section-head"><span>Alpha</span><em>透明模式</em></div>
                            <div class="material-row">
                                <span>Alpha mode</span>
                                <select data-material-alpha-mode aria-label="Alpha 模式">
                                    <option value="OPAQUE"${alphaMode === "OPAQUE" ? " selected" : ""}>OPAQUE</option>
                                    <option value="MASK"${alphaMode === "MASK" ? " selected" : ""}>MASK</option>
                                    <option value="BLEND"${alphaMode === "BLEND" ? " selected" : ""}>BLEND</option>
                                </select>
                            </div>
                            ${alphaMode === "MASK" ? `<div class="material-row"><span>Cutoff</span><input class="spin-text" type="text" inputmode="decimal" data-material-number="alphaCutoff" data-step="0.01" value="${formatNumber(alphaCutoff, 2)}" aria-label="Alpha cutoff"></div>` : ""}
                        </div>
                        <div class="material-section" style="margin-top:8px">
                            <div class="material-section-head"><span>Texture</span><em>PBR 五槽贴图</em></div>
                            ${textureRows}
                            <div class="material-row"><span>Normal scale</span><input class="spin-text" type="text" inputmode="decimal" data-material-number="normalTextureScale" data-step="0.01" value="${formatNumber(normalScale, 2)}" aria-label="法线强度"></div>
                            <div class="material-row"><span>Occlusion</span><input class="spin-text" type="text" inputmode="decimal" data-material-number="occlusionTextureStrength" data-step="0.01" value="${formatNumber(occlusionStrength, 2)}" aria-label="环境光遮蔽强度"></div>
                            ${hasUV ? "" : '<div class="material-row"><span></span><span class="material-note is-warning">该 Mesh 没有 TEXCOORD_0，无法应用贴图。</span></div>'}
                            <div class="material-row"><span></span><span class="material-note">五槽贴图与 PBR 参数会写入 .scene.json / GLB。视口实时折算 Base color、Metallic、Roughness、Emissive；Normal / ORM 按文件保存，不参与当前视口着色。</span></div>
                        </div>
                    </div>
                </div>`;
        }
    }

    if (dataPane) {
        if (!node) {
            dataPane.innerHTML = `<div class="inspector-empty"><span class="inspector-icon">${uiIcon("grid")}</span><b>没有业务数据</b><p>节点 <code>extras</code> 会显示在这里；服务端转换器可用它回写设备字段。</p></div>`;
        } else {
            dataPane.innerHTML = `
                <div class="inspector-form">
                    <div class="inspector-title"><span>extras</span><i>业务字段</i></div>
                    <pre class="data-json">${escapeHtml(JSON.stringify(node.extras || {}, null, 2))}</pre>
                </div>`;
        }
    }
}

function selectNode(nodeId, additive = false) {
    const nextNode = nodeId || null;
    if (!nextNode) {
        state.selectedNode = null;
        state.selectedNodes = [];
        state.selectedPrimitive = 0;
    } else if (additive) {
        if (state.selectedNodes.includes(nextNode)) {
            state.selectedNodes = state.selectedNodes.filter((id) => id !== nextNode);
            state.selectedNode = state.selectedNodes.length ? state.selectedNodes[state.selectedNodes.length - 1] : null;
        } else {
            state.selectedNodes = [...state.selectedNodes, nextNode];
            state.selectedNode = nextNode;
            state.selectedPrimitive = 0;
        }
    } else {
        if (state.selectedNode !== nextNode) state.selectedPrimitive = 0;
        state.selectedNode = nextNode;
        state.selectedNodes = [nextNode];
    }
    $$(".tree-node").forEach((row) => row.classList.toggle("is-selected", state.selectedNodes.includes(row.dataset.nodeId)));
    renderInspector();
    updateTransformState();
    if (state.model) {
        if (state.animationMode) renderAnimationFrame();
        else renderModel(false);
    } else {
        updateSelectionLabel();
    }
    if (state.curveOpen) updateAnimationCurvePanel(true);
}

function updateAllUI() {
    updateSceneTree();
    updateSkeletonTree();
    updateStats();
    renderResourcePane();
    renderInspector();
    updateTransformState();
    updateHistoryUI();
    updateAnimationUI(true);
}

/* --------------------------- scene object editing --------------------------- */

const PRIMITIVE_LABELS = { cube: "立方体", plane: "平面", sphere: "球体", cylinder: "圆柱体" };

function closeAddMenu() {
    const menu = $("#add-menu");
    const button = $("#add-menu-button");
    if (menu) menu.hidden = true;
    if (button) button.setAttribute("aria-expanded", "false");
    state.addMenuOpen = false;
}

function toggleAddMenu(force) {
    const menu = $("#add-menu");
    const button = $("#add-menu-button");
    if (!menu || !button) return;
    const open = force === undefined ? menu.hidden : force;
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    state.addMenuOpen = open;
}

function closeFileMenu() {
    const menu = $("#file-menu");
    const chip = $("#file-chip");
    if (menu) menu.hidden = true;
    if (chip) chip.setAttribute("aria-expanded", "false");
    state.fileMenuOpen = false;
}

function toggleFileMenu(force) {
    const menu = $("#file-menu");
    const chip = $("#file-chip");
    if (!menu || !chip) return;
    const open = force === undefined ? menu.hidden : force;
    menu.hidden = !open;
    chip.setAttribute("aria-expanded", String(open));
    state.fileMenuOpen = open;
}

function startNewScene() {
    closeAddMenu();
    closeTextureDialog();
    closeAnimationClipDialog();
    closeTreeMenu();
    stopAnimationPreview(false);
    state.file = null;
    state.result = {
        model: createDefaultScene(),
        sourceFormat: "scene",
        sourceBytes: null,
        fileName: "untitled.scene"
    };
    state.model = state.result.model;
    state.selectedNode = null;
    state.selectedNodes = [];
    state.editorHidden = new Set();
    state.editorLocked = new Set();
    state.selectedPrimitive = 0;
    state.animationClipIndex = 0;
    state.animationTime = 0;
    state.animationPlaying = false;
    state.animationLayers = [];
    state.animationConstraints = [];
    state.cameraView = null;
    state.mainLightId = null;
    state.localBounds = null;
    resetHistory();
    hideEmptyState();
    ensureRenderer();
    renderModel(true);
    updateAllUI();
    closeFileMenu();
    setChip(null, "新建场景 · 未修改");
    saveStateLabel();
    toast("已新建空场景：相机 / 灯光 / 地面已就位，按 Shift+A 添加对象。", 3600);
}

function saveStateLabel() {
    const el = $("#save-state");
    if (!el) return;
    el.textContent = !state.model ? "未加载模型" : state.dirty ? "未保存更改" : "未修改";
}

function requestNewScene() {
    closeFileMenu();
    if (state.model && state.dirty) {
        const dialog = $("#new-scene-dialog");
        if (dialog) {
            dialog.hidden = false;
            return;
        }
    }
    startNewScene();
}

function choosePrimitiveSlot(model, target) {
    const objects = model.nodes.filter((item) => !isHelperNode(item));
    const defaults = [[0, 0], [1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]];
    if (objects.length < defaults.length) return defaults[objects.length];
    const spacing = 1.8;
    const occupied = objects.map((item) => {
        const translation = item.translation || [0, 0, 0];
        return [Number(translation[0]) || 0, Number(translation[2]) || 0];
    });
    for (let ring = 2; ring <= 12; ring += 1) {
        const perimeter = [];
        for (let dx = -ring; dx <= ring; dx += 1) {
            perimeter.push([dx, -ring]);
            perimeter.push([dx, ring]);
        }
        for (let dz = -ring + 1; dz <= ring - 1; dz += 1) {
            perimeter.push([ring, dz]);
            perimeter.push([-ring, dz]);
        }
        for (const [dx, dz] of perimeter) {
            const x = target[0] + dx * spacing;
            const z = target[2] + dz * spacing;
            const free = occupied.every(([ox, oz]) => Math.hypot(ox - x, oz - z) > spacing * 0.9);
            if (free) return [x - target[0], z - target[2]];
        }
    }
    return [0, 0];
}

function frameAddedNode(node) {
    const renderer = state.renderer;
    if (!renderer || !node) return;
    const matrices = worldMatrices(state.model, state.model.nodes);
    const bounds = selectedWorldBounds(state.model, node.id, matrices);
    if (!bounds) return;
    const margin = 22;
    const points = boxCorners(bounds).map(([x, y, z]) => renderer.camera.project(x, y, z));
    const visible = points.every(([x, y, depth]) => depth >= -1 && depth <= 1
        && x >= margin && x <= renderer.width - margin
        && y >= margin && y <= renderer.height - margin);
    if (visible) return;
    if (state.bounds) {
        fitCamera(state.bounds.min, state.bounds.max, true);
        renderModel(false);
    }
}

function addScenePrimitive(kind) {
    if (!PRIMITIVE_LABELS[kind]) return;
    if (!state.model) startNewScene();
    closeAddMenu();
    const renderer = ensureRenderer();
    const target = renderer.camera.center || [0, 0, 0];
    const slot = choosePrimitiveSlot(state.model, target);
    const node = addPrimitive(state.model, kind, {
        position: [target[0] + slot[0], kind === "plane" ? 0 : 0.5, target[2] + slot[1]]
    });
    state.result = state.result ? { ...state.result, model: state.model } : { model: state.model };
    state.selectedNode = node.id;
    state.selectedNodes = [node.id];
    state.selectedPrimitive = 0;
    state.localBounds = null;
    pushHistory(`添加${PRIMITIVE_LABELS[kind]}`);
    hideEmptyState();
    renderModel(false);
    frameAddedNode(node);
    updateAllUI();
    selectNode(node.id);
    setChip(state.file, `已添加 · ${PRIMITIVE_LABELS[kind]} · 未保存`);
    saveStateLabel();
    toast(`已添加${PRIMITIVE_LABELS[kind]}：${node.name}。`);
}

function selectedRootIds() {
    const ids = state.selectedNodes.length ? state.selectedNodes.slice() : (state.selectedNode ? [state.selectedNode] : []);
    return ids.filter((id) => !ids.some((other) => other !== id && isNodeDescendant(state.model, id, other)));
}

function deleteSelectedNode() {
    if (!state.model) return;
    const ids = selectedRootIds().filter((id) => !isNodeLocked(id));
    if (!ids.length) {
        toast("请先选中一个未锁定的节点。");
        return;
    }
    const names = ids.map((id) => {
        const node = nodeById(state.model, id);
        return node ? node.name || node.id : id;
    });
    ids.forEach((id) => removeSubtree(state.model, id));
    state.selectedNode = null;
    state.selectedNodes = [];
    state.selectedPrimitive = 0;
    state.localBounds = null;
    pruneEditorMembership();
    pushHistory(ids.length > 1 ? `删除 ${ids.length} 个节点` : `删除 ${names[0]}`);
    renderModel(false);
    updateAllUI();
    saveStateLabel();
    toast(ids.length > 1 ? `已删除 ${ids.length} 个节点。` : `已删除 ${names[0]}。`);
}

function duplicateSelectedNode() {
    if (!state.model) return;
    const ids = selectedRootIds();
    if (!ids.length) {
        toast("请先选中一个节点。");
        return;
    }
    const roots = [];
    ids.forEach((id) => {
        const node = nodeById(state.model, id);
        if (!node) return;
        ensureNodeTrs(node);
        const result = cloneSubtree(state.model, id);
        if (result && result.rootId) roots.push(result.rootId);
    });
    if (!roots.length) return;
    state.selectedNode = roots[roots.length - 1];
    state.selectedNodes = roots;
    state.selectedPrimitive = 0;
    state.localBounds = null;
    pushHistory(roots.length > 1 ? `复制 ${roots.length} 个节点` : "复制节点");
    renderModel(false);
    updateAllUI();
    saveStateLabel();
    toast(roots.length > 1 ? `已复制 ${roots.length} 个节点。` : `已复制为 ${nodeById(state.model, roots[0]).name}。`);
}

function beginRename(nodeId) {
    const model = state.model;
    const node = model && model.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    const tree = $("#scene-tree");
    const row = tree && [...tree.querySelectorAll(".tree-row[data-node-id]")].find((item) => item.dataset.nodeId === nodeId);
    const name = row && row.querySelector("b");
    if (!row || !name) return;
    const input = document.createElement("input");
    input.className = "tree-rename-input";
    input.value = node.name || node.id;
    input.setAttribute("aria-label", "节点名称");
    name.replaceWith(input);
    let settled = false;
    const finish = (commit) => {
        if (settled) return;
        settled = true;
        if (commit) {
            renameNode(model, nodeId, input.value);
            pushHistory("重命名");
        }
        updateSceneTree();
        renderInspector();
        saveStateLabel();
    };
    input.addEventListener("click", (event) => event.stopPropagation());
    input.addEventListener("dblclick", (event) => event.stopPropagation());
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            finish(true);
        } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            finish(false);
        }
    });
    input.addEventListener("blur", () => finish(true));
    input.focus();
    input.select();
}

function openTreeMenu(nodeId, x, y) {
    if (!state.model) return;
    state.treeMenuNode = nodeId;
    let menu = $("#tree-menu");
    if (!menu) {
        menu = document.createElement("div");
        menu.id = "tree-menu";
        menu.className = "tree-menu";
        document.body.appendChild(menu);
    }
    menu.innerHTML = `
        <button type="button" data-tree-action="duplicate">复制 <small>⌘D</small></button>
        <button type="button" data-tree-action="rename">重命名 <small>F2</small></button>
        <button type="button" data-tree-action="delete" class="is-danger">删除 <small>⌫</small></button>`;
    menu.hidden = false;
    menu.style.left = `${Math.min(window.innerWidth - 155, Math.max(8, x))}px`;
    menu.style.top = `${Math.min(window.innerHeight - 120, Math.max(8, y))}px`;
    $$("[data-tree-action]", menu).forEach((button) => {
        button.addEventListener("click", (event) => {
            event.stopPropagation();
            const action = button.dataset.treeAction;
            const target = state.treeMenuNode;
            menu.hidden = true;
            if (!target) return;
            if (action === "duplicate") {
                if (state.selectedNode !== target) selectNode(target);
                duplicateSelectedNode();
            } else if (action === "rename") beginRename(target);
            else if (action === "delete") {
                if (state.selectedNode !== target) selectNode(target);
                deleteSelectedNode();
            }
        });
    });
    state.treeMenuNode = nodeId;
}

function closeTreeMenu() {
    const menu = $("#tree-menu");
    if (menu) menu.hidden = true;
    state.treeMenuNode = null;
}


/* ------------------------------ model loading ------------------------------ */

async function handleFiles(files) {
    const list = Array.from(files || []);
    if (!list.length || state.loading) return;
    const primary = list.find((file) => {
        const name = file.name.toLowerCase();
        return [".glb", ".gltf", ".obj", ".stl", ".ply", ".json"].some((suffix) => name.endsWith(suffix));
    });
    if (!primary) {
        toast("请选择 .glb / .gltf / .obj / .stl / .ply 或编辑器保存的 .scene.json 文件。");
        return;
    }
    if (state.model && state.dirty
        && !window.confirm("当前工程有未保存更改，继续导入会替换当前场景。仍要继续吗？")) {
        return;
    }
    state.loading = true;
    const previousFile = state.file;
    setChip(primary, "解析中…");
    if (!state.model) showEmptyState("正在解析模型…", "读取几何与贴图，完成后会显示在视口中。");
    try {
        const result = await loadModelFiles(list, (stage, index, total) => {
            setChip(primary, `${stage} ${index}/${total}`);
        });
        stopAnimationPreview(false);
        state.result = result;
        state.model = result.model;
        state.file = primary;
        state.animationClipIndex = 0;
        state.animationTime = 0;
        state.animationLayers = [];
        state.animationConstraints = [];
        state.cameraView = null;
        state.mainLightId = null;
        state.selectedNode = null;
        state.selectedNodes = [];
        state.editorHidden = new Set();
        state.editorLocked = new Set();
        state.selectedPrimitive = 0;
        if (result.editor) {
            if (typeof result.editor.grid === "boolean") state.grid = result.editor.grid;
            if (typeof result.editor.snap === "boolean") state.snap = result.editor.snap;
            if (result.editor.selectedNode !== null && result.editor.selectedNode !== undefined
                && state.model.nodes.some((node) => node.id === result.editor.selectedNode)) {
                state.selectedNode = result.editor.selectedNode;
                state.selectedNodes = [result.editor.selectedNode];
            }
            if (Array.isArray(result.editor.selectedNodes)) {
                const selected = result.editor.selectedNodes.filter((id) => state.model.nodes.some((node) => node.id === id));
                if (selected.length) {
                    state.selectedNodes = selected;
                    state.selectedNode = selected[selected.length - 1];
                }
            }
            if (Array.isArray(result.editor.hidden)) {
                state.editorHidden = new Set(result.editor.hidden.filter((id) => state.model.nodes.some((node) => node.id === id)));
            }
            if (Array.isArray(result.editor.locked)) {
                state.editorLocked = new Set(result.editor.locked.filter((id) => state.model.nodes.some((node) => node.id === id)));
            }
            if (typeof result.editor.animationClipIndex === "number") {
                state.animationClipIndex = clamp(Math.round(result.editor.animationClipIndex), 0, Math.max(0, (state.model.animations || []).length - 1));
            }
            if (Array.isArray(result.editor.animationLayers)) {
                state.animationLayers = result.editor.animationLayers
                    .filter((layer) => layer && Number.isInteger(Number(layer.clip)))
                    .map((layer) => ({
                        ...layer,
                        clip: clamp(Math.round(Number(layer.clip)), 0, Math.max(0, (state.model.animations || []).length - 1)),
                        weight: clamp(Number(layer.weight) || 0, 0, 1),
                        speed: clamp(Number(layer.speed) || 1, 0.1, 4),
                        offset: Math.max(0, Number(layer.offset) || 0),
                        enabled: layer.enabled !== false
                    }));
            }
            if (Array.isArray(result.editor.animationConstraints)) {
                const nodeIds = new Set(state.model.nodes.map((node) => node.id));
                state.animationConstraints = result.editor.animationConstraints
                    .filter((constraint) => constraint && nodeIds.has(constraint.node) && nodeIds.has(constraint.target))
                    .map((constraint) => ({
                        ...constraint,
                        type: ["lookAt", "copyRotation", "ik2"].includes(constraint.type) ? constraint.type : "lookAt",
                        weight: clamp(Number(constraint.weight) || 0, 0, 1),
                        enabled: constraint.enabled !== false
                    }));
            }
            if (result.editor.mainLightId && state.model.nodes.some((node) => node.id === result.editor.mainLightId && node.editorHelper === "light")) {
                state.mainLightId = result.editor.mainLightId;
            }
        }
        pruneEditorMembership();
        resetHistory(true);
        hideEmptyState();
        ensureRenderer();
        renderModel(true);
        updateAllUI();
        setChip(primary, `已加载 · ${state.model.nodes.length} 节点`);
        const counts = [`${state.model.nodes.length} 节点`, `${state.model.meshes.length} mesh`];
        if (state.model.animations && state.model.animations.length) counts.push(`${state.model.animations.length} 动画`);
        if (state.model.skins && state.model.skins.length) counts.push(`${state.model.skins.length} 蒙皮`);
        if (result.lineCount) counts.push(`${result.lineCount} 线段`);
        if (result.pointCount) counts.push(`${result.pointCount} 点`);
        toast(`已加载 ${primary.name}：${counts.join(" / ")}。`);
    } catch (error) {
        const message = error && error.message ? error.message : "未知解析错误";
        const hint = /外部文件|缺少 buffer|\.bin/i.test(message) ? "外链 glTF 请同时选择 .bin 和贴图。" : "";
        if (state.model) {
            state.file = previousFile;
            setChip(previousFile, previousFile
                ? `已加载 · ${state.model.nodes.length} 节点${state.dirty ? " · 未保存" : ""}`
                : `新建场景 · ${state.dirty ? "未保存更改" : "未修改"}`);
            toast(`导入失败：${message}${hint ? `。${hint}` : ""}`, 4200);
        } else {
            setChip(primary, "加载失败");
            showEmptyState("导入失败", hint ? `${message}。${hint}` : message);
            toast(`导入失败：${message}${hint ? `。${hint}` : ""}`, 4200);
        }
        console.error(error);
    } finally {
        state.loading = false;
    }
}

/* ------------------------------ interactions ------------------------------ */

function initTabs() {
    $$("[data-left-tab]").forEach((button) => {
        button.addEventListener("click", () => {
            const target = button.dataset.leftTab;
            $$("[data-left-tab]").forEach((item) => {
                const active = item === button;
                item.classList.toggle("is-active", active);
                item.setAttribute("aria-selected", active ? "true" : "false");
            });
            $$("[data-left-pane]").forEach((pane) => {
                pane.hidden = pane.dataset.leftPane !== target;
            });
        });
    });

    $$("[data-right-tab]").forEach((button) => {
        button.addEventListener("click", () => {
            const target = button.dataset.rightTab;
            $$("[data-right-tab]").forEach((item) => {
                const active = item === button;
                item.classList.toggle("is-active", active);
                item.setAttribute("aria-selected", active ? "true" : "false");
            });
            $$("[data-right-pane]").forEach((pane) => {
                pane.hidden = pane.dataset.rightPane !== target;
            });
        });
    });
}

function initSearch() {
    const sceneInput = $("#scene-search");
    if (sceneInput) {
        sceneInput.addEventListener("input", updateSceneTree);
        sceneInput.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                sceneInput.value = "";
                updateSceneTree();
                sceneInput.blur();
            }
        });
    }

    const resourceInput = $("#resource-search");
    if (resourceInput) resourceInput.addEventListener("input", renderResourcePane);

    document.addEventListener("keydown", (event) => {
        if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
        if (!sceneInput || sceneInput.offsetParent === null) return;
        event.preventDefault();
        sceneInput.focus();
        sceneInput.select();
    });
}

function initToolbar() {
    $$("[data-tool]").forEach((button) => {
        button.addEventListener("click", () => {
            const tool = button.dataset.tool;
            if (tool === "skeleton") {
                state.skeleton = !state.skeleton;
                button.classList.toggle("is-active", state.skeleton);
                if (state.animationMode) renderAnimationFrame();
                else renderModel(false);
                return;
            }
            if (tool === "grid") {
                state.grid = !state.grid;
                button.classList.toggle("is-active", state.grid);
                if (state.model && !state.animationMode) renderModel();
                return;
            }
            if (tool === "snap") {
                state.snap = !state.snap;
                button.classList.toggle("is-active", state.snap);
                toast(state.snap ? "吸附已开启：位置 0.1 / 旋转 5° / 缩放 0.05" : "吸附已关闭");
                return;
            }
            state.tool = tool;
            $$("[data-tool]").forEach((item) => {
                if (["select", "move", "rotate", "scale"].includes(item.dataset.tool)) {
                    item.classList.toggle("is-active", item === button);
                }
            });
            const host = $("#viewport-3d");
            if (host) {
                host.classList.remove("tool-move", "tool-rotate", "tool-scale");
                if (tool !== "select") host.classList.add(`tool-${tool}`);
            }
            updateTransformState();
            updateSelectionLabel();
        });
    });
}

function transformValueFor(node, kind, axis) {
    const trs = trsFromNode(node);
    if (kind === "translation") return trs.translation[axis];
    if (kind === "scale") return trs.scale[axis];
    return eulerDegrees(trs.rotation)[axis];
}

function setTransformAxialValue(node, kind, axis, value, snap = state.snap) {
    if (!node || !["translation", "rotation", "scale"].includes(kind)) return false;
    if (!Number.isFinite(value)) return false;
    ensureNodeTrs(node);
    if (kind === "translation") {
        node.translation[axis] = snap ? Math.round(value / 0.1) * 0.1 : value;
    } else if (kind === "scale") {
        let next = value;
        if (snap) next = Math.round(next / 0.05) * 0.05;
        if (Math.abs(next) < 0.001) next = 0.001;
        node.scale[axis] = next;
    } else {
        const euler = eulerDegrees(node.rotation);
        euler[axis] = snap ? Math.round(value / 5) * 5 : value;
        node.rotation = eulerToQuat(euler.map((item) => item * DEG));
    }
    delete node.matrix;
    state.localBounds = null;
    return true;
}

function materialNumberValue(material, key) {
    if (!material) return 0;
    if (key === "alpha") return materialFactor(material)[3];
    if (key === "metallic") return material.metallicFactor === undefined ? 0 : material.metallicFactor;
    if (key === "roughness") return material.roughnessFactor === undefined ? 0.45 : material.roughnessFactor;
    if (key === "alphaCutoff") return material.alphaCutoff === undefined ? 0.5 : material.alphaCutoff;
    if (key === "normalTextureScale") return material.normalTextureScale === undefined ? 1 : material.normalTextureScale;
    if (key === "occlusionTextureStrength") return material.occlusionTextureStrength === undefined ? 1 : material.occlusionTextureStrength;
    if (key === "emissive") {
        const factor = Array.isArray(material.emissiveFactor) ? material.emissiveFactor : [0, 0, 0];
        return Math.max(Number(factor[0]) || 0, Number(factor[1]) || 0, Number(factor[2]) || 0);
    }
    return 0;
}

function emissiveColorFactor(material) {
    const factor = material && Array.isArray(material.emissiveFactor) ? material.emissiveFactor : [0, 0, 0];
    const strength = Math.max(Number(factor[0]) || 0, Number(factor[1]) || 0, Number(factor[2]) || 0);
    if (!strength) return [0, 0, 0];
    return [0, 1, 2].map((index) => (Number(factor[index]) || 0) / strength);
}

function setMaterialNumberValue(material, key, value) {
    if (!material || !Number.isFinite(value)) return false;
    const clamped = clamp(value, 0, key === "normalTextureScale" || key === "occlusionTextureStrength" ? 10 : 1);
    if (key === "alpha") {
        const factor = materialFactor(material);
        factor[3] = clamped;
        material.baseColorFactor = factor;
    } else if (key === "metallic") material.metallicFactor = clamped;
    else if (key === "roughness") material.roughnessFactor = clamped;
    else if (key === "alphaCutoff") material.alphaCutoff = clamped;
    else if (key === "normalTextureScale") material.normalTextureScale = clamped;
    else if (key === "occlusionTextureStrength") material.occlusionTextureStrength = clamped;
    else if (key === "emissive") {
        const base = emissiveColorFactor(material);
        const color = Math.max(...base) > 0 ? base : [1, 1, 1];
        material.emissiveFactor = color.map((component) => component * clamped);
    } else return false;
    return true;
}

function refreshTransformFields(pane, node) {
    if (!pane || !node) return;
    const trs = trsFromNode(node);
    const euler = eulerDegrees(trs.rotation);
    $$("input[data-transform]", pane).forEach((input) => {
        const kind = input.dataset.transform;
        const axis = Number(input.dataset.axis);
        const value = kind === "translation" ? trs.translation[axis] : kind === "scale" ? trs.scale[axis] : euler[axis];
        if (document.activeElement !== input) input.value = formatNumber(value, 3);
    });
}

function refreshMaterialFields(pane, material) {
    if (!pane || !material) return;
    const factor = materialFactor(material);
    const hex = factorToHex(factor);
    const color = $("input[data-material-color]", pane);
    const hexInput = $("input[data-material-hex]", pane);
    if (color) color.value = hex;
    if (hexInput && document.activeElement !== hexInput) hexInput.value = hex;
    const values = {
        alpha: factor[3],
        metallic: material.metallicFactor === undefined ? 0 : material.metallicFactor,
        roughness: material.roughnessFactor === undefined ? 0.45 : material.roughnessFactor,
        alphaCutoff: material.alphaCutoff === undefined ? 0.5 : material.alphaCutoff,
        normalTextureScale: material.normalTextureScale === undefined ? 1 : material.normalTextureScale,
        occlusionTextureStrength: material.occlusionTextureStrength === undefined ? 1 : material.occlusionTextureStrength,
        emissive: materialNumberValue(material, "emissive")
    };
    const emissive = $("input[data-material-emissive-color]", pane);
    if (emissive) emissive.value = factorToHex(emissiveColorFactor(material));
    Object.keys(values).forEach((key) => {
        const number = $(`input[data-material-number="${key}"]`, pane);
        const range = $(`input[data-material-range="${key}"]`, pane);
        if (number && document.activeElement !== number) number.value = formatNumber(values[key], 2);
        if (range) range.value = formatNumber(values[key], 2);
    });
}

function inspectNumericInput(input) {
    if (!input) return null;
    const node = selectedNodeInfo();
    if (input.dataset.transform) {
        if (!node) return null;
        if (isNodeLocked(node.id)) return null;
        return {
            kind: "transform",
            node,
            transform: input.dataset.transform,
            axis: Number(input.dataset.axis),
            step: Number(input.dataset.step) || 0.1,
            precision: 3,
            current: transformValueFor(node, input.dataset.transform, Number(input.dataset.axis)),
            label: input.dataset.transform === "translation" ? "位置" : input.dataset.transform === "rotation" ? "旋转" : "缩放"
        };
    }
    if (input.dataset.materialNumber) {
        const info = selectedMeshInfo(node);
        if (!info || !info.material) return null;
        const key = input.dataset.materialNumber;
        return {
            kind: "material",
            node,
            material: info.material,
            key,
            step: Number(input.dataset.step) || 0.01,
            precision: 2,
            current: materialNumberValue(info.material, key),
            label: key === "metallic" ? "金属度" : key === "roughness" ? "粗糙度" : key === "alpha" ? "透明度" : key === "alphaCutoff" ? "Alpha cutoff" : key === "normalTextureScale" ? "法线强度" : key === "occlusionTextureStrength" ? "环境光遮蔽" : "自发光强度"
        };
    }
    return null;
}

function applyNumericInputValue(input, value) {
    const info = inspectNumericInput(input);
    if (!info) return false;
    if (info.kind === "transform") {
        if (!setTransformAxialValue(info.node, info.transform, info.axis, value)) return false;
        renderModel(false);
        refreshTransformFields($('[data-right-pane="object"]'), info.node);
        return true;
    }
    if (!setMaterialNumberValue(info.material, info.key, value)) return false;
    renderModel(false);
    refreshMaterialFields($('[data-right-pane="material"]'), info.material);
    return true;
}

function commitNumericInput(input, options = {}) {
    const info = inspectNumericInput(input);
    if (!info) return false;
    const text = String(input.value || "").trim();
    const value = Number(text);
    if (!text || !Number.isFinite(value)) {
        input.classList.add("is-invalid");
        if (options.toast !== false) toast("请输入有效数字。");
        if (options.restore) input.value = formatNumber(info.current, info.precision);
        return false;
    }
    input.classList.remove("is-invalid");
    let next = value;
    if (info.kind === "material") {
        next = clamp(next, 0, info.key === "normalTextureScale" || info.key === "occlusionTextureStrength" ? 10 : 1);
    }
    if (Math.abs(info.current - next) < 1e-6) {
        input.value = formatNumber(info.current, info.precision);
        return false;
    }
    if (!applyNumericInputValue(input, next)) return false;
    pushHistory(`修改${info.label}`);
    input.value = formatNumber(info.kind === "transform" ? transformValueFor(info.node, info.transform, info.axis) : materialNumberValue(info.material, info.key), info.precision);
    return true;
}

function openTextureDialog(materialIndex, textureSlot = "baseColorTexture") {
    if (!state.model || !Number.isInteger(materialIndex)) return;
    const material = state.model.materials[materialIndex];
    if (!material) return;
    const slot = MATERIAL_TEXTURE_KEYS.includes(textureSlot) ? textureSlot : "baseColorTexture";
    state.textureMaterialIndex = materialIndex;
    state.textureSlot = slot;
    state.textureDialogOpen = true;
    const dialog = $("#texture-dialog");
    const preview = $("#texture-preview");
    const subtitle = $("#texture-subtitle");
    const texture = materialTexture(material, slot);
    const url = texturePreviewUrl(texture);
    if (subtitle) subtitle.textContent = `${material.name || "材质"} · ${TEXTURE_SLOT_LABELS[slot]} · 只从本地上传图片`;
    if (preview) {
        preview.innerHTML = url ? `<img src="${url}" alt="">` : "<span>无贴图</span>";
    }
    if (dialog) dialog.hidden = false;
}

function closeTextureDialog() {
    const dialog = $("#texture-dialog");
    if (dialog) dialog.hidden = true;
    state.textureDialogOpen = false;
    state.textureMaterialIndex = null;
    state.textureSlot = "baseColorTexture";
}

function releaseUnusedTexture(textureIndex) {
    if (!state.model || !Array.isArray(state.model.textures) || !Number.isInteger(textureIndex)) return;
    const used = state.model.materials.some((item) => MATERIAL_TEXTURE_KEYS.some((key) => Number.isInteger(item[key]) && item[key] === textureIndex));
    if (used || textureIndex < 0 || textureIndex >= state.model.textures.length) return;
    state.model.textures.splice(textureIndex, 1);
    state.model.materials.forEach((item) => {
        MATERIAL_TEXTURE_KEYS.forEach((key) => {
            if (Number.isInteger(item[key]) && item[key] > textureIndex) item[key] -= 1;
        });
    });
}

function clearTextureFromDialog() {
    const material = state.model && Number.isInteger(state.textureMaterialIndex)
        ? state.model.materials[state.textureMaterialIndex]
        : null;
    if (!material) return;
    const slot = state.textureSlot || "baseColorTexture";
    const textureIndex = material[slot];
    delete material[slot];
    releaseUnusedTexture(textureIndex);
    renderModel(false);
    renderInspector();
    updateStats();
    renderResourcePane();
    pushHistory("清除贴图");
    closeTextureDialog();
}

async function applyLocalTexture(file) {
    if (!file || !state.model || !Number.isInteger(state.textureMaterialIndex)) return;
    const material = state.model.materials[state.textureMaterialIndex];
    if (!material) return;
    const slot = state.textureSlot || "baseColorTexture";
    try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const url = URL.createObjectURL(new Blob([bytes], { type: file.type || "image/png" }));
        const image = new Image();
        await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = reject;
            image.src = url;
        });
        const texture = {
            id: `texture-local-${Date.now()}`,
            name: file.name,
            mimeType: file.type || "image/png",
            bytes,
            source: image,
            __previewUrl: url
        };
        const previousTexture = material[slot];
        state.model.textures.push(texture);
        material[slot] = state.model.textures.length - 1;
        releaseUnusedTexture(previousTexture);
        renderModel(false);
        renderInspector();
        updateStats();
        renderResourcePane();
        pushHistory("上传贴图");
        closeTextureDialog();
        toast(`已将 ${file.name} 应用到 ${TEXTURE_SLOT_LABELS[slot]}。`);
    } catch (error) {
        toast(`贴图读取失败：${error && error.message ? error.message : "请换一张图片"}`, 3800);
        console.error(error);
    }
}

function initTextureDialog() {
    const dialog = $("#texture-dialog");
    const input = $("#texture-input");
    if (dialog) {
        dialog.addEventListener("click", (event) => {
            if (event.target === dialog) closeTextureDialog();
        });
        $$("[data-texture-action]", dialog).forEach((button) => {
            button.addEventListener("click", (event) => {
                event.stopPropagation();
                const action = button.dataset.textureAction;
                if (action === "choose" && input) {
                    input.value = "";
                    input.click();
                } else if (action === "clear") clearTextureFromDialog();
                else closeTextureDialog();
            });
        });
    }
    if (input) input.addEventListener("change", () => {
        if (input.files && input.files[0]) applyLocalTexture(input.files[0]);
    });
}

function initNewSceneDialog() {
    const dialog = $("#new-scene-dialog");
    if (!dialog) return;
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.hidden = true;
    });
    $$("[data-new-action]", dialog).forEach((button) => {
        button.addEventListener("click", (event) => {
            event.stopPropagation();
            const action = button.dataset.newAction;
            dialog.hidden = true;
            if (action === "cancel") return;
            if (action === "save" && !saveProject()) return;
            startNewScene();
        });
    });
}

function initSceneActions() {
    $$("[data-new-scene]").forEach((button) => button.addEventListener("click", (event) => {
        event.stopPropagation();
        requestNewScene();
    }));
    const chip = $("#file-chip");
    if (chip) {
        chip.addEventListener("click", (event) => {
            if (event.target.closest && event.target.closest(".file-menu")) return;
            event.stopPropagation();
            toggleFileMenu();
        });
        chip.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            toggleFileMenu();
        });
    }
    const addButton = $("#add-menu-button");
    if (addButton) {
        addButton.addEventListener("click", (event) => {
            event.stopPropagation();
            toggleAddMenu();
        });
    }
    $$("[data-add-primitive]").forEach((button) => button.addEventListener("click", (event) => {
        event.stopPropagation();
        addScenePrimitive(button.dataset.addPrimitive);
    }));
    document.addEventListener("click", (event) => {
        if (state.addMenuOpen && !event.target.closest("#add-menu, #add-menu-button")) closeAddMenu();
        if (state.fileMenuOpen && !event.target.closest("#file-chip")) closeFileMenu();
        if (state.treeMenuNode && !event.target.closest("#tree-menu")) closeTreeMenu();
    });
}

function quatMultiply(a, b) {
    return [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
    ];
}

function axisAngleQuat(axis, angle) {
    const half = angle / 2;
    const sin = Math.sin(half);
    return [axis[0] * sin, axis[1] * sin, axis[2] * sin, Math.cos(half)];
}

function localAxes(matrix) {
    const axes = [
        normalize3([matrix[0], matrix[1], matrix[2]]),
        normalize3([matrix[4], matrix[5], matrix[6]]),
        normalize3([matrix[8], matrix[9], matrix[10]])
    ];
    return axes;
}

/** 把世界空间方向换回父节点局部空间，处理父级旋转与非均匀缩放。 */
function worldVectorToLocal(matrix, vector) {
    if (!matrix) return vector.slice();
    const c0 = [matrix[0], matrix[1], matrix[2]];
    const c1 = [matrix[4], matrix[5], matrix[6]];
    const c2 = [matrix[8], matrix[9], matrix[10]];
    const cross1 = cross3(c1, c2);
    const determinant = c0[0] * cross1[0] + c0[1] * cross1[1] + c0[2] * cross1[2];
    if (Math.abs(determinant) < 1e-9) return vector.slice();
    const row0 = cross1.map((value) => value / determinant);
    const row1 = cross3(c2, c0).map((value) => value / determinant);
    const row2 = cross3(c0, c1).map((value) => value / determinant);
    return [
        row0[0] * vector[0] + row0[1] * vector[1] + row0[2] * vector[2],
        row1[0] * vector[0] + row1[1] * vector[1] + row1[2] * vector[2],
        row2[0] * vector[0] + row2[1] * vector[1] + row2[2] * vector[2]
    ];
}

function projectViewportPoint(point) {
    const renderer = state.renderer;
    if (!renderer || !point) return null;
    const projected = renderer.camera.project(point[0], point[1], point[2]);
    if (!projected || projected[2] < -1 || projected[2] > 1) return null;
    if (projected[0] < -40 || projected[0] > renderer.width + 40 || projected[1] < -40 || projected[1] > renderer.height + 40) return null;
    return { x: projected[0], y: projected[1], z: projected[2] };
}

function pointSegmentDistance(point, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    let t = length > 1e-6 ? ((point.x - a.x) * dx + (point.y - a.y) * dy) / length : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

function updateTransformGizmo() {
    const svg = $("#transform-gizmo");
    if (!svg) return;
    const renderer = state.renderer;
    const node = selectedNodeInfo();
    const setHidden = (hidden) => hidden ? svg.setAttribute("hidden", "") : svg.removeAttribute("hidden");
    state.gizmoHandles = null;
    if (!renderer || !node || state.tool === "select" || !state.selectionPivotPoint || isNodeLocked(node.id)) {
        setHidden(true);
        return;
    }
    const width = Math.max(1, renderer.width);
    const height = Math.max(1, renderer.height);
    const pivot = projectViewportPoint(state.selectionPivotPoint);
    if (!pivot) {
        setHidden(true);
        return;
    }
    const matrices = worldMatrices(state.model);
    const matrix = matrices.get(node.id);
    if (!matrix) {
        setHidden(true);
        return;
    }
    const axes = localAxes(matrix);
    const worldLength = Math.max(0.18, Math.min(1.0, renderer.camera.distance * 0.16));
    const palette = viewportTheme();
    const colors = [palette.axisX, palette.axisY, palette.axisZ];
    const handles = { pivot, axes, screenAxes: [], rings: [], center: pivot };
    const parts = [];
    parts.push(`<circle class="gizmo-center" cx="${pivot.x}" cy="${pivot.y}" r="${state.tool === "rotate" ? 4 : 5.5}"></circle>`);
    axes.forEach((axis, index) => {
        const end = projectViewportPoint([
            state.selectionPivotPoint[0] + axis[0] * worldLength,
            state.selectionPivotPoint[1] + axis[1] * worldLength,
            state.selectionPivotPoint[2] + axis[2] * worldLength
        ]);
        if (!end) {
            handles.screenAxes.push(null);
            return;
        }
        handles.screenAxes.push(end);
        const color = colors[index];
        if (state.tool === "rotate") {
            const u = axes[(index + 1) % 3];
            const v = axes[(index + 2) % 3];
            const radius = worldLength * 0.86;
            const ring = [];
            for (let step = 0; step <= 48; step += 1) {
                const angle = step / 48 * Math.PI * 2;
                const point = projectViewportPoint([
                    state.selectionPivotPoint[0] + (u[0] * Math.cos(angle) + v[0] * Math.sin(angle)) * radius,
                    state.selectionPivotPoint[1] + (u[1] * Math.cos(angle) + v[1] * Math.sin(angle)) * radius,
                    state.selectionPivotPoint[2] + (u[2] * Math.cos(angle) + v[2] * Math.sin(angle)) * radius
                ]);
                if (point) ring.push(point);
            }
            if (ring.length > 2) {
                handles.rings.push(ring);
                const points = ring.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
                parts.push(`<polyline class="gizmo-ring" points="${points}" stroke="${color}" opacity="0.86"></polyline>`);
            }
            return;
        }
        parts.push(`<line class="gizmo-line" x1="${pivot.x}" y1="${pivot.y}" x2="${end.x}" y2="${end.y}" stroke="${color}"></line>`);
        if (state.tool === "scale") {
            parts.push(`<rect x="${end.x - 4}" y="${end.y - 4}" width="8" height="8" fill="${color}" transform="rotate(45 ${end.x} ${end.y})"></rect>`);
        } else {
            const angle = Math.atan2(end.y - pivot.y, end.x - pivot.x);
            const tip = `${end.x},${end.y}`;
            const left = `${end.x - Math.cos(angle - 0.46) * 13},${end.y - Math.sin(angle - 0.46) * 13}`;
            const right = `${end.x - Math.cos(angle + 0.46) * 13},${end.y - Math.sin(angle + 0.46) * 13}`;
            parts.push(`<polygon points="${tip} ${left} ${right}" fill="${color}"></polygon>`);
        }
    });
    if (state.tool === "scale") {
        parts.push(`<rect class="gizmo-plane" x="${pivot.x - 7}" y="${pivot.y - 7}" width="14" height="14"></rect>`);
    }
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.innerHTML = parts.join("");
    setHidden(false);
    state.gizmoHandles = handles;
}

function hitTransformGizmo(x, y) {
    const handles = state.gizmoHandles;
    if (!handles || state.tool === "select") return null;
    const tolerance = window.matchMedia && window.matchMedia("(pointer: coarse)").matches ? 16 : 10;
    if (state.tool !== "rotate" && Math.hypot(x - handles.center.x, y - handles.center.y) <= tolerance) {
        return { part: "center", axis: -1 };
    }
    if (state.tool === "rotate") {
        let best = null;
        handles.rings.forEach((ring, axis) => {
            for (let i = 0; i + 1 < ring.length; i += 1) {
                const distance = pointSegmentDistance({ x, y }, ring[i], ring[i + 1]);
                if (distance <= tolerance && (!best || distance < best.distance)) best = { part: "axis", axis, distance };
            }
        });
        return best;
    }
    let best = null;
    handles.screenAxes.forEach((end, axis) => {
        if (!end) return;
        const distance = pointSegmentDistance({ x, y }, handles.pivot, end);
        if (distance <= tolerance && (!best || distance < best.distance)) best = { part: "axis", axis, distance };
    });
    return best;
}

function selectedWorldAxes() {
    const node = selectedNodeInfo();
    if (!state.model || !node) return null;
    const matrices = worldMatrices(state.model);
    const matrix = matrices.get(node.id);
    if (!matrix) return null;
    const parentMatrix = node.parent ? matrices.get(node.parent) : null;
    return {
        node,
        matrix,
        parentMatrix,
        axes: localAxes(matrix),
        pivot: transformPoint(matrix, [0, 0, 0])
    };
}

function beginGizmoDrag(event, hit) {
    const data = selectedWorldAxes();
    if (!data) return false;
    if (isNodeLocked(data.node.id)) {
        toast("节点已锁定，先在层级里解锁再操作。", 2600);
        return false;
    }
    const startMatrix = data.node.matrix && data.node.matrix.length === 16 ? data.node.matrix.slice() : null;
    ensureNodeTrs(data.node);
    const start = trsFromNode(data.node);
    const pointer = projectViewportPoint(data.pivot);
    state.gizmoDrag = {
        nodeId: data.node.id,
        node: data.node,
        tool: state.tool,
        hit,
        axes: data.axes,
        parentMatrix: data.parentMatrix,
        pivot: data.pivot,
        start,
        startMatrix,
        startX: event.clientX,
        startY: event.clientY,
        startPointer: pointer,
        startAngle: pointer ? Math.atan2(event.clientY - pointer.y, event.clientX - pointer.x) : 0,
        changed: false,
        cancelled: false
    };
    return true;
}

function cancelGizmoDrag() {
    const drag = state.gizmoDrag;
    if (!drag) return;
    drag.cancelled = true;
    if (drag.startMatrix) {
        drag.node.matrix = drag.startMatrix.slice();
        delete drag.node.translation;
        delete drag.node.rotation;
        delete drag.node.scale;
    } else {
        drag.node.translation = drag.start.translation.slice();
        drag.node.rotation = drag.start.rotation.slice();
        drag.node.scale = drag.start.scale.slice();
    }
    state.gizmoDrag = null;
    renderModel(false);
    renderInspector();
}

function applyGizmoDrag(drag, event) {
    if (!drag || drag.cancelled) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const node = drag.node;
    let changed = false;
    if (drag.tool === "move") {
        if (drag.hit.part === "center" || drag.hit.axis < 0) {
            const renderer = state.renderer;
            const eye = renderer.camera.eye();
            const forward = normalize3([renderer.camera.center[0] - eye[0], renderer.camera.center[1] - eye[1], renderer.camera.center[2] - eye[2]]);
            const right = normalize3(cross3(forward, [0, 1, 0]));
            const up = normalize3(cross3(right, forward));
            const pixelScale = 2 * renderer.camera.distance * Math.tan((renderer.camera.fov || 50) * DEG / 2) / Math.max(1, $("#viewport-3d").clientHeight);
            const wx = dx * pixelScale;
            const wy = -dy * pixelScale;
            const worldDelta = [
                right[0] * wx + up[0] * wy,
                right[1] * wx + up[1] * wy,
                right[2] * wx + up[2] * wy
            ];
            const localDelta = worldVectorToLocal(drag.parentMatrix, worldDelta);
            node.translation = drag.start.translation.map((value, index) => {
                let next = value + localDelta[index];
                if (state.snap) next = Math.round(next / 0.1) * 0.1;
                return next;
            });
            changed = true;
        } else {
            const endScreen = drag.startPointer ? projectViewportPoint([
                drag.pivot[0] + drag.axes[drag.hit.axis][0] * 1,
                drag.pivot[1] + drag.axes[drag.hit.axis][1] * 1,
                drag.pivot[2] + drag.axes[drag.hit.axis][2] * 1
            ]) : null;
            if (endScreen && drag.startPointer) {
                const sx = endScreen.x - drag.startPointer.x;
                const sy = endScreen.y - drag.startPointer.y;
                const screenLength = Math.hypot(sx, sy) || 1;
                const amount = (dx * sx + dy * sy) / screenLength;
                const worldAmount = amount / screenLength;
                const axis = drag.axes[drag.hit.axis];
                const localDelta = worldVectorToLocal(drag.parentMatrix, [
                    axis[0] * worldAmount,
                    axis[1] * worldAmount,
                    axis[2] * worldAmount
                ]);
                node.translation = drag.start.translation.map((value, index) => {
                    let next = value + localDelta[index];
                    if (state.snap) next = Math.round(next / 0.1) * 0.1;
                    return next;
                });
                changed = true;
            }
        }
    } else if (drag.tool === "rotate") {
        if (drag.startPointer) {
            let angle = Math.atan2(event.clientY - drag.startPointer.y, event.clientX - drag.startPointer.x) - drag.startAngle;
            if (state.snap) angle = Math.round(angle / (5 * DEG)) * (5 * DEG);
            const worldAxis = drag.axes[drag.hit.axis] || [0, 1, 0];
            const localAxis = normalize3(worldVectorToLocal(drag.parentMatrix, worldAxis));
            node.rotation = quatMultiply(drag.start.rotation, axisAngleQuat(localAxis, angle));
            changed = true;
        }
    } else if (drag.tool === "scale") {
        const screenAxis = drag.hit.axis >= 0 && drag.startPointer ? projectViewportPoint([
            drag.pivot[0] + drag.axes[drag.hit.axis][0] * 1,
            drag.pivot[1] + drag.axes[drag.hit.axis][1] * 1,
            drag.pivot[2] + drag.axes[drag.hit.axis][2] * 1
        ]) : null;
        let amount = dx - dy;
        if (screenAxis && drag.startPointer) {
            const sx = screenAxis.x - drag.startPointer.x;
            const sy = screenAxis.y - drag.startPointer.y;
            amount = (dx * sx + dy * sy) / (Math.hypot(sx, sy) || 1);
        }
        let factor = Math.max(0.02, 1 + amount / 110);
        if (state.snap) factor = Math.max(0.05, Math.round(factor / 0.05) * 0.05);
        node.scale = drag.start.scale.map((value) => {
            if (drag.hit.axis >= 0 && drag.start.scale.indexOf(value) !== drag.hit.axis) {
                // 轴手柄只改一个轴；中心方块等比缩放。
            }
            const next = value * factor;
            return Math.abs(next) < 0.001 ? 0.001 : next;
        });
        if (drag.hit.axis >= 0) {
            node.scale = drag.start.scale.map((value, index) => {
                if (index !== drag.hit.axis) return value;
                const next = value * factor;
                return Math.abs(next) < 0.001 ? 0.001 : next;
            });
        }
        changed = true;
    }
    delete node.matrix;
    drag.changed = drag.changed || changed;
    if (changed) renderModel(false);
}

function finishGizmoDrag() {
    const drag = state.gizmoDrag;
    if (!drag) return;
    state.gizmoDrag = null;
    if (drag.changed && !drag.cancelled) {
        pushHistory(`${TOOL_LABELS[drag.tool] || "变换"}手柄`);
        renderInspector();
        saveStateLabel();
    }
}

function initInspectorEditing() {
    const pane = $('[data-right-pane="object"]');
    const materialPane = $('[data-right-pane="material"]');
    if (!pane && !materialPane) return;

    const focusIn = (event) => {
        if (event.target.matches && event.target.matches("input[data-transform], input[data-material-number], input[data-material-hex]")) {
            event.target.classList.remove("is-invalid");
            event.target.select();
        }
    };
    const keydown = (event) => {
        const input = event.target.closest
            ? event.target.closest("input[data-transform], input[data-material-number], input[data-material-hex]")
            : null;
        if (!input) return;
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            if (!input.dataset.transform && !input.dataset.materialNumber) return;
            event.preventDefault();
            event.stopPropagation();
            const info = inspectNumericInput(input);
            if (!info) return;
            const direction = event.key === "ArrowUp" ? 1 : -1;
            const step = info.step * (event.shiftKey ? 10 : 1);
            const next = info.current + direction * step;
            if (!applyNumericInputValue(input, next)) return;
            input.value = formatNumber(
                info.kind === "transform" ? transformValueFor(info.node, info.transform, info.axis) : materialNumberValue(info.material, info.key),
                info.precision
            );
            pushHistory(`微调${info.label}`);
            return;
        }
        if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            if (input.hasAttribute("data-material-hex")) {
                commitHexInput(input);
                return;
            }
            commitNumericInput(input, { toast: true, restore: false });
            return;
        }
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            const info = inspectNumericInput(input);
            if (info) input.value = formatNumber(info.current, info.precision);
            input.classList.remove("is-invalid");
            input.blur();
            return;
        }
        if (event.key === "Tab") {
            if (input.hasAttribute("data-material-hex")) commitHexInput(input);
            else commitNumericInput(input, { toast: false, restore: false });
        }
    };
    const focusOut = (event) => {
        const input = event.target;
        if (!input.matches || !input.matches("input[data-transform], input[data-material-number], input[data-material-hex]")) return;
        if (input.hasAttribute("data-material-hex")) {
            commitHexInput(input);
            return;
        }
        commitNumericInput(input, { toast: false, restore: true });
    };

    const commitHexInput = (input) => {
        const info = selectedMeshInfo(selectedNodeInfo());
        if (!info || !info.material) return false;
        const rgb = parseHexColor(input.value);
        if (!rgb) {
            input.classList.add("is-invalid");
            toast("请输入 #RRGGBB 或 #RGB。");
            input.value = factorToHex(materialFactor(info.material));
            return false;
        }
        const factor = materialFactor(info.material);
        if (Math.abs(factor[0] - rgb[0]) + Math.abs(factor[1] - rgb[1]) + Math.abs(factor[2] - rgb[2]) < 1e-6) return false;
        info.material.baseColorFactor = [rgb[0], rgb[1], rgb[2], factor[3]];
        renderModel(false);
        refreshMaterialFields(materialPane, info.material);
        pushHistory("修改基础色");
        return true;
    };

    if (pane) {
        pane.addEventListener("focusin", focusIn);
        pane.addEventListener("keydown", keydown);
        pane.addEventListener("focusout", focusOut);
        pane.addEventListener("pointerdown", (event) => {
            const tag = event.target.closest ? event.target.closest("[data-axis-drag]") : null;
            if (!tag || event.button !== 0) return;
            const node = selectedNodeInfo();
            if (!node || isNodeLocked(node.id)) return;
            const [kind, axisText] = tag.dataset.axisDrag.split(":");
            const axis = Number(axisText);
            const input = tag.parentElement && tag.parentElement.querySelector("input[data-transform]");
            if (!input) return;
            event.preventDefault();
            event.stopPropagation();
            const startX = event.clientX;
            const startValue = transformValueFor(node, kind, axis);
            const drag = {
                pointerId: event.pointerId,
                input,
                node,
                kind,
                axis,
                startX,
                startValue,
                moved: false,
                changed: false
            };
            state.numericSession = drag;
            if (tag.setPointerCapture) tag.setPointerCapture(event.pointerId);
        });
        pane.addEventListener("change", (event) => {
            const node = selectedNodeInfo();
            if (!node) return;
            const target = event.target;
            if (target.matches("[data-camera-field]")) {
                node.camera = node.camera || { type: "perspective", fov: 45, near: 0.1, far: 100, orthoSize: 3 };
                const field = target.dataset.cameraField;
                if (field === "type") node.camera.type = target.value === "orthographic" ? "orthographic" : "perspective";
                else if (field === "fov") node.camera.fov = clamp(Number(target.value) || 45, 1, 120);
                else if (field === "near") node.camera.near = clamp(Number(target.value) || 0.1, 0.001, 100);
                else if (field === "far") node.camera.far = Math.max(node.camera.near + 0.1, Number(target.value) || 100);
                else if (field === "orthoSize") node.camera.orthoSize = clamp(Number(target.value) || 3, 0.1, 100);
                pushHistory("修改相机参数");
                if (state.cameraView && state.cameraView.nodeId === node.id) applyCameraNodeView(node);
                animationOrStaticRender();
                renderInspector();
                saveStateLabel();
                return;
            }
            if (target.matches("[data-light-field]")) {
                node.light = node.light || { intensity: 1, color: [1, 1, 1], ambient: 0.55 };
                const field = target.dataset.lightField;
                if (field === "color") {
                    const rgb = parseHexColor(target.value);
                    if (rgb) node.light.color = rgb;
                } else if (field === "intensity") {
                    node.light.intensity = clamp(Number(target.value) || 0, 0, 5);
                } else if (field === "ambient") {
                    node.light.ambient = clamp(Number(target.value) || 0, 0, 1);
                }
                pushHistory("修改灯光参数");
                animationOrStaticRender();
                renderInspector();
                saveStateLabel();
            }
        });
        pane.addEventListener("click", (event) => {
            const cameraButton = event.target.closest("[data-camera-action]");
            if (cameraButton) {
                const node = selectedNodeInfo();
                if (!node) return;
                if (cameraButton.dataset.cameraAction === "enter") enterCameraNodeView(node);
                else exitCameraNodeView();
                return;
            }
            const lightButton = event.target.closest("[data-light-action]");
            if (lightButton) {
                const node = selectedNodeInfo();
                if (!node || node.editorHelper !== "light") return;
                state.mainLightId = node.id;
                pushHistory("切换主光");
                animationOrStaticRender();
                renderInspector();
                saveStateLabel();
                toast(`已将「${node.name || node.id}」设为主光。`, 2400);
            }
        });
    }
    if (materialPane) {
        materialPane.addEventListener("focusin", focusIn);
        materialPane.addEventListener("keydown", keydown);
        materialPane.addEventListener("focusout", focusOut);
        materialPane.addEventListener("input", (event) => {
            const target = event.target;
            const info = selectedMeshInfo(selectedNodeInfo());
            if (!info || !info.material) return;
            if (target.matches("input[data-material-color]")) {
                const rgb = parseHexColor(target.value);
                if (!rgb) return;
                const factor = materialFactor(info.material);
                info.material.baseColorFactor = [rgb[0], rgb[1], rgb[2], factor[3]];
                renderModel(false);
                refreshMaterialFields(materialPane, info.material);
                return;
            }
            if (target.matches("input[data-material-emissive-color]")) {
                const rgb = parseHexColor(target.value);
                if (!rgb) return;
                const strength = materialNumberValue(info.material, "emissive");
                const scale = strength > 0 ? strength : 1;
                info.material.emissiveFactor = rgb.map((component) => component * scale);
                renderModel(false);
                refreshMaterialFields(materialPane, info.material);
                return;
            }
            if (target.matches("input[data-material-range]")) {
                setMaterialNumberValue(info.material, target.dataset.materialRange, Number(target.value));
                renderModel(false);
                refreshMaterialFields(materialPane, info.material);
            }
        });
        materialPane.addEventListener("change", (event) => {
            const target = event.target;
            if (target.matches("select[data-primitive-index]")) {
                const node = selectedNodeInfo();
                const mesh = node && node.mesh !== undefined ? state.model.meshes[node.mesh] : null;
                const index = Number(target.value);
                if (mesh && Number.isInteger(index) && index >= 0 && index < mesh.primitives.length) {
                    state.selectedPrimitive = index;
                    renderInspector();
                }
                return;
            }
            const info = selectedMeshInfo(selectedNodeInfo());
            if (!info || !info.material) return;
            if (target.matches("input[data-material-color], input[data-material-emissive-color], input[data-material-range]")) {
                pushHistory(target.matches("input[data-material-range]") ? "修改材质参数" : "修改材质颜色");
                saveStateLabel();
                return;
            }
            if (target.matches("select[data-material-alpha-mode]")) {
                info.material.alphaMode = target.value;
                renderModel(false);
                renderInspector();
                pushHistory("修改 Alpha 模式");
            }
        });
        materialPane.addEventListener("click", (event) => {
            const button = event.target.closest ? event.target.closest("[data-material-action]") : null;
            if (!button) return;
            const action = button.dataset.materialAction;
            const info = selectedMeshInfo(selectedNodeInfo());
            if (action === "create") {
                ensureSelectedMaterial();
                renderModel(false);
                renderInspector();
                updateSceneTree();
                pushHistory("新建材质");
                toast("已创建默认材质。");
                return;
            }
            if (action === "clear-texture") {
                if (!info || !info.material) return;
                const slot = button.dataset.textureSlot || "baseColorTexture";
                const textureIndex = info.material[slot];
                delete info.material[slot];
                releaseUnusedTexture(textureIndex);
                renderModel(false);
                renderInspector();
                updateStats();
                renderResourcePane();
                pushHistory("清除贴图");
                return;
            }
            if (action === "texture") {
                if (!info || !info.material) return;
                openTextureDialog(info.materialIndex, button.dataset.textureSlot || "baseColorTexture");
            }
        });
    }

    // morph 权重与之前行为一致。
    pane.addEventListener("input", (event) => {
        const input = event.target.closest ? event.target.closest("input[data-morph-weight]") : null;
        if (!input) return;
        const node = selectedNodeInfo();
        const info = selectedMeshInfo(node);
        if (!node || !info || !info.mesh) return;
        const index = Number(input.dataset.morphWeight);
        const count = Math.max(0, ...info.mesh.primitives.map((primitive) => (primitive.targets || []).length));
        if (!Number.isInteger(index) || index < 0 || index >= count) return;
        const weights = Array.isArray(node.weights)
            ? node.weights.slice()
            : ((info.mesh.weights || []).slice());
        while (weights.length < count) weights.push(0);
        weights[index] = Math.max(0, Math.min(1, Number(input.value) || 0));
        node.weights = weights;
        renderModel(false);
        const output = input.parentElement && input.parentElement.querySelector("output");
        if (output) output.textContent = formatNumber(weights[index], 2);
    });

    pane.addEventListener("change", (event) => {
        const input = event.target.closest ? event.target.closest("input[data-morph-weight]") : null;
        if (!input) return;
        pushHistory("修改 morph 权重");
    });

    window.addEventListener("pointermove", (event) => {
        const drag = state.numericSession;
        if (!drag) return;
        const dx = event.clientX - drag.startX;
        if (!drag.moved && Math.abs(dx) < 3) return;
        drag.moved = true;
        const perPixel = drag.kind === "translation" ? 0.01 : drag.kind === "rotation" ? 0.5 : 0.005;
        const value = drag.startValue + dx * perPixel * (event.shiftKey ? 10 : 1);
        setTransformAxialValue(drag.node, drag.kind, drag.axis, value);
        renderModel(false);
        refreshTransformFields($('[data-right-pane="object"]'), drag.node);
        drag.input.value = formatNumber(transformValueFor(drag.node, drag.kind, drag.axis), 3);
        drag.changed = true;
        document.body.classList.add("is-axis-dragging");
    }, true);

    const finishNumericDrag = () => {
        const drag = state.numericSession;
        state.numericSession = null;
        document.body.classList.remove("is-axis-dragging");
        if (drag && drag.changed) {
            const label = drag.kind === "translation" ? "位置" : drag.kind === "rotation" ? "旋转" : "缩放";
            pushHistory(`拖拽${label}`);
        }
    };
    window.addEventListener("pointerup", finishNumericDrag, true);
    window.addEventListener("pointercancel", finishNumericDrag, true);
}

function initHistoryControls() {
    $$("[data-undo]").forEach((button) => button.addEventListener("click", undo));
    $$("[data-redo]").forEach((button) => button.addEventListener("click", redo));
    $$("[data-save]").forEach((button) => button.addEventListener("click", saveProject));
    updateHistoryUI();
}

function applyViewportTransform(drag, dx, dy) {
    const node = drag.transform && state.model.nodes.find((item) => item.id === drag.transform.nodeId);
    if (!node) return;
    if (!drag.transform.changed) {
        ensureNodeTrs(node);
        drag.transform.changed = true;
    }
    const start = drag.transform.start;
    if (drag.transform.tool === "move") {
        const renderer = state.renderer;
        const eye = renderer.camera.eye();
        const center = renderer.camera.center;
        const forward = normalize3([center[0] - eye[0], center[1] - eye[1], center[2] - eye[2]]);
        const right = normalize3(cross3(forward, [0, 1, 0]));
        const up = normalize3(cross3(right, forward));
        const pixelScale = 2 * renderer.camera.distance * Math.tan((renderer.camera.fov || 50) * DEG / 2) / Math.max(1, $("#viewport-3d").clientHeight);
        const wx = dx * pixelScale;
        const wy = -dy * pixelScale;
        const delta = [
            right[0] * wx + up[0] * wy,
            right[1] * wx + up[1] * wy,
            right[2] * wx + up[2] * wy
        ];
        node.translation = start.translation.map((value, index) => {
            const next = value + delta[index];
            return state.snap ? Math.round(next / 0.1) * 0.1 : next;
        });
    } else if (drag.transform.tool === "rotate") {
        const euler = eulerDegrees(start.rotation);
        euler[0] += dy * 0.55;
        euler[1] += dx * 0.55;
        node.rotation = eulerToQuat(euler.map((value) => (state.snap ? Math.round(value / 5) * 5 : value) * DEG));
    } else if (drag.transform.tool === "scale") {
        const factor = Math.max(0.02, 1 + (dx - dy) * 0.012);
        const snapped = state.snap ? Math.max(0.05, Math.round(factor / 0.05) * 0.05) : factor;
        node.scale = start.scale.map((value) => {
            const next = value * snapped;
            return Math.abs(next) < 0.001 ? 0.001 : next;
        });
    }
    delete node.matrix;
    markDirty();
    renderModel(false);
}

function initViewportInteractions() {
    const host = $("#viewport-3d");
    const wrap = $("#drop-zone");
    if (!host || !wrap) return;
    const drag = {
        active: false,
        moved: false,
        x: 0,
        y: 0,
        gizmo: false
    };

    host.addEventListener("pointerdown", (event) => {
        if (!state.renderer || !state.model) return;
        if (state.renderer.clearHover) state.renderer.clearHover();
        state.hoverPointer = null;
        drag.active = true;
        drag.moved = false;
        drag.x = event.clientX;
        drag.y = event.clientY;
        drag.gizmo = false;
        const node = selectedNodeInfo();
        if (state.tool !== "select" && node) {
            const rect = host.getBoundingClientRect();
            const hit = hitTransformGizmo(event.clientX - rect.left, event.clientY - rect.top);
            if (hit && beginGizmoDrag(event, hit)) {
                drag.gizmo = true;
                host.classList.add("is-dragging", "is-gizmo-dragging");
                if (host.setPointerCapture) host.setPointerCapture(event.pointerId);
                event.preventDefault();
                return;
            }
        }
        host.classList.add("is-dragging");
        if (host.setPointerCapture) host.setPointerCapture(event.pointerId);
        event.preventDefault();
    });

    window.addEventListener("pointermove", (event) => {
        if (!drag.active || !state.renderer) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        drag.x = event.clientX;
        drag.y = event.clientY;
        if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
        if (state.gizmoDrag) {
            if (drag.moved) applyGizmoDrag(state.gizmoDrag, event);
            return;
        }
        // 球面角换算交给相机自己（camera.rotate 内部就是 vislite/orbit 的那套 theta/phi），
        // 编辑器只决定「拖多少像素换多少度」和俯仰的软限位
        const DEG = Math.PI / 180;
        state.renderer.camera.rotate(-dx * 0.34 * DEG, -dy * 0.2 * DEG);
        state.renderer.camera.alpha = Math.max(-82, Math.min(82, state.renderer.camera.alpha));
        state.renderer.render();
        updateSelectionLabel();
    });

    function finish() {
        const wasGizmo = drag.gizmo || Boolean(state.gizmoDrag);
        const moved = drag.moved;
        drag.active = false;
        drag.gizmo = false;
        host.classList.remove("is-dragging", "is-gizmo-dragging");
        if (state.gizmoDrag) finishGizmoDrag();
        return { moved, wasGizmo };
    }

    window.addEventListener("pointerup", (event) => {
        if (!drag.active) return;
        const result = finish();
        if (!state.renderer || result.moved || result.wasGizmo) return;
        const rect = host.getBoundingClientRect();
        const hit = state.renderer.hitTest(event.clientX - rect.left, event.clientY - rect.top);
        if (hit && hit.userData && hit.userData.nodeId) {
            if (isNodeHidden(hit.userData.nodeId)) return;
            selectNode(hit.userData.nodeId, event.ctrlKey || event.metaKey || event.shiftKey);
        } else if (hit && hit.userData && hit.userData.editorOverlay) {
            // 选择框 / 控制点只是视觉覆盖层，点中时保持当前选择，不把空 id 当成“点空白取消选择”。
            return;
        } else {
            selectNode(null);
        }
    });

    window.addEventListener("pointercancel", finish);

    // 悬停预览：只对场景节点生效，选择框 / 控制点这类覆盖层不参与
    let hoverFrame = 0;
    let hoverX = 0;
    let hoverY = 0;

    host.addEventListener("pointerleave", () => {
        hoverFrame = 0;
        state.hoverPointer = null;
        if (state.renderer && state.renderer.getHover && state.renderer.getHover()) state.renderer.clearHover();
    });

    host.addEventListener("pointermove", (event) => {
        if (!state.renderer || !state.model || drag.active) return;
        const rect = host.getBoundingClientRect();
        hoverX = event.clientX - rect.left;
        hoverY = event.clientY - rect.top;
        if (hoverFrame) return;
        hoverFrame = requestAnimationFrame(() => {
            hoverFrame = 0;
            if (!state.renderer || drag.active) return;
            const renderer = state.renderer;
            const hit = renderer.hitTest(hoverX, hoverY);
            const nodeId = hit && hit.userData ? hit.userData.nodeId : null;
            if (nodeId && !isNodeHidden(nodeId)) {
                state.hoverPointer = [hoverX, hoverY];
                renderer.hover(hoverX, hoverY);
            } else {
                state.hoverPointer = null;
                if (renderer.getHover && renderer.getHover()) renderer.clearHover();
            }
        });
    });

    host.addEventListener("wheel", (event) => {
        if (!state.renderer) return;
        event.preventDefault();
        const base = state.fitDistance || 6;
        const current = state.renderer.camera.distance;
        state.renderer.camera.distance = Math.max(base * 0.28, Math.min(base * 3.4, current + event.deltaY * 0.0018 * base));
        state.renderer.render();
        updateSelectionLabel();
    }, { passive: false });

    host.addEventListener("dblclick", () => {
        if (!state.renderer || !state.bounds) return;
        fitCamera(state.bounds.min, state.bounds.max);
        state.renderer.render();
        updateSelectionLabel();
    });

    wrap.addEventListener("resize", () => {});
}

function initFiles() {
    $$("[data-import]").forEach((button) => button.addEventListener("click", openFilePicker));

    const input = $("#file-input");
    if (input) {
        input.addEventListener("change", () => {
            if (input.files && input.files.length) handleFiles(input.files);
        });
    }

    const zone = $("#drop-zone");
    if (zone) {
        ["dragenter", "dragover"].forEach((type) => {
            zone.addEventListener(type, (event) => {
                event.preventDefault();
                zone.classList.add("is-dragover");
            });
        });
        ["dragleave", "drop"].forEach((type) => {
            zone.addEventListener(type, (event) => {
                event.preventDefault();
                zone.classList.remove("is-dragover");
            });
        });
        zone.addEventListener("drop", (event) => {
            if (event.dataTransfer && event.dataTransfer.files.length) handleFiles(event.dataTransfer.files);
        });
    }

    const exportButton = $("[data-export]");
    const exportMenu = $("#export-menu");
    if (exportButton && exportMenu) {
        const hideMenu = () => {
            exportMenu.hidden = true;
            exportButton.setAttribute("aria-expanded", "false");
        };
        exportButton.addEventListener("click", (event) => {
            event.stopPropagation();
            exportMenu.hidden = !exportMenu.hidden;
            exportButton.setAttribute("aria-expanded", String(!exportMenu.hidden));
        });
        $$("[data-export-option]").forEach((item) => {
            item.addEventListener("click", (event) => {
                event.stopPropagation();
                hideMenu();
                exportModel(item.getAttribute("data-export-option"));
            });
        });
        document.addEventListener("click", () => hideMenu());
    }
}

function initUnsavedGuard() {
    window.addEventListener("beforeunload", (event) => {
        if (!state.model || !state.dirty) return;
        event.preventDefault();
        event.returnValue = "";
    });
}

function exportModel(option) {
    if (!state.model) {
        toast("请先新建场景或导入模型。");
        return;
    }
    const name = fileName(state.file).replace(/\.(glb|gltf|obj|stl|ply|modelasset\.json|scene\.json|scene|json)$/i, "") || "model";
    const exportable = modelForGlbExport(state.model);
    if (!exportable.nodes.length) {
        toast("场景里没有可导出的模型对象，请先添加或导入模型。");
        return;
    }
    try {
        if (option === "glb") {
            const bytes = modelToGlb(exportable);
            downloadBlob(new Blob([bytes], { type: "model/gltf-binary" }), `${name}.glb`);
            toast(`已导出 ${name}.glb（${(bytes.byteLength / 1024).toFixed(1)} KB，辅助对象已排除）`);
        } else {
            const json = modelToJson(exportable);
            downloadBlob(new Blob([json], { type: "application/json" }), `${name}.modelasset.json`);
            toast(`已导出 ${name}.modelasset.json`);
        }
    } catch (error) {
        toast(`导出失败：${error.message}`, 4200);
        console.error(error);
    }
}

function initKeyboard() {
    document.addEventListener("keydown", (event) => {
        const key = event.key.toLowerCase();
        const target = event.target;
        const editing = Boolean(target && (
            target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable
        ));

        if ((event.metaKey || event.ctrlKey) && key === "s") {
            event.preventDefault();
            saveProject();
            return;
        }
        if (!editing && (event.metaKey || event.ctrlKey) && key === "z") {
            event.preventDefault();
            if (event.shiftKey) redo();
            else undo();
            return;
        }
        if (!editing && (event.metaKey || event.ctrlKey) && key === "y") {
            event.preventDefault();
            redo();
            return;
        }
        if (!editing && (event.metaKey || event.ctrlKey) && key === "d") {
            event.preventDefault();
            duplicateSelectedNode();
            return;
        }
        if (event.metaKey || event.ctrlKey || event.altKey) return;

        if (event.key === "F2" && !editing && state.selectedNode) {
            event.preventDefault();
            beginRename(state.selectedNode);
            return;
        }
        if ((key === "delete" || key === "backspace") && !editing && state.selectedNode) {
            event.preventDefault();
            deleteSelectedNode();
            return;
        }
        if (event.key === "Escape") {
            if (state.gizmoDrag) {
                event.preventDefault();
                cancelGizmoDrag();
                return;
            }
            if (state.addMenuOpen) closeAddMenu();
            if (state.treeMenuNode) closeTreeMenu();
            if (state.textureDialogOpen) closeTextureDialog();
            const clipDialog = $("#animation-clip-dialog");
            if (clipDialog && !clipDialog.hidden) {
                closeAnimationClipDialog();
                return;
            }
            const dialog = $("#new-scene-dialog");
            if (dialog && !dialog.hidden) {
                dialog.hidden = true;
                return;
            }
            if (document.activeElement && document.activeElement.matches && document.activeElement.matches("input[data-transform], input[data-material-number], input[data-material-hex]")) {
                return;
            }
            if (!editing) selectNode(null);
            return;
        }
        if (editing) return;

        if (event.shiftKey && key === "a") {
            event.preventDefault();
            toggleAddMenu(true);
            return;
        }
        const map = { w: "move", e: "rotate", r: "scale", q: "select" };
        const tool = map[key];
        if (!tool) return;
        const button = $(`[data-tool="${tool}"]`);
        if (button) button.click();
    });
}

/* -------------------------------- PWA ---------------------------------- */

function initWebGL() {
    const el = $("#webgl-state");
    if (!el) return;
    try {
        const canvas = document.createElement("canvas");
        const gl2 = canvas.getContext("webgl2");
        const gl = gl2 || canvas.getContext("webgl");
        el.textContent = gl ? (gl2 ? "WebGL2 可用" : "WebGL1 可用") : "WebGL 不可用";
    } catch (error) {
        el.textContent = "WebGL 不可用";
    }
}

function initPWA() {
    const status = $("#pwa-status");
    const install = $("[data-install]");

    if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
        navigator.serviceWorker.register("./sw.js").then(() => {
            if (status) status.textContent = "离线缓存已启用";
        }).catch(() => {
            if (status) status.textContent = "离线缓存注册失败";
        });
    } else if (status) {
        status.textContent = "离线缓存需要 HTTP 环境";
    }

    window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        state.deferredInstall = event;
        if (install) install.hidden = false;
    });

    if (install) {
        install.addEventListener("click", async () => {
            if (!state.deferredInstall) {
                toast("浏览器没有提供安装提示，请使用地址栏的“安装”入口。");
                return;
            }
            state.deferredInstall.prompt();
            await state.deferredInstall.userChoice;
            state.deferredInstall = null;
            install.hidden = true;
        });
    }

    window.addEventListener("appinstalled", () => {
        if (install) install.hidden = true;
        toast("已安装到桌面。");
    });
}

/* ------------------------------- mobile ui ------------------------------ */

function initMobilePanels() {
    const workspace = $(".workspace");
    const backdrop = $("#panel-backdrop");
    const leftButton = $("#panel-toggle");
    const rightButton = $("#inspector-toggle");
    if (!workspace || !backdrop) return;

    const close = () => {
        workspace.classList.remove("panel-open-left", "panel-open-right");
        backdrop.hidden = true;
        if (leftButton) leftButton.setAttribute("aria-expanded", "false");
        if (rightButton) rightButton.setAttribute("aria-expanded", "false");
    };
    const open = (side) => {
        const left = side === "left";
        workspace.classList.toggle("panel-open-left", left);
        workspace.classList.toggle("panel-open-right", !left);
        backdrop.hidden = false;
        if (leftButton) leftButton.setAttribute("aria-expanded", left ? "true" : "false");
        if (rightButton) rightButton.setAttribute("aria-expanded", left ? "false" : "true");
    };

    if (leftButton) {
        leftButton.addEventListener("click", () => {
            if (workspace.classList.contains("panel-open-left")) close();
            else open("left");
        });
    }
    if (rightButton) {
        rightButton.addEventListener("click", () => {
            if (workspace.classList.contains("panel-open-right")) close();
            else open("right");
        });
    }
    backdrop.addEventListener("click", close);
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") close();
    });
    window.addEventListener("resize", () => {
        if (window.innerWidth > 900) close();
    });
}

/* -------------------------------- boot --------------------------------- */

initEditorTheme();
initTabs();
initSearch();
initToolbar();
initFiles();
initUnsavedGuard();
initAnimationControls();
initAnimationClipDialog();
initAnimationCurveControls();
initAnimationAdvancedControls();
initInspectorEditing();
initHistoryControls();
initViewportInteractions();
initAxisWidget();
initKeyboard();
initTextureDialog();
initNewSceneDialog();
initSceneActions();
initWebGL();
initPWA();
initMobilePanels();
updateAllUI();

let resizeTimer = 0;
window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
        resizeRenderer();
    }, 80);
});
