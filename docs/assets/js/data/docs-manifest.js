/* 文档唯一导航清单：左栏、顶栏、移动菜单与搜索都从这里取数据。 */

export const DOC_GROUPS = [
    {
        label: "教程",
        items: [
            {
                id: "tutorials",
                title: "零基础教程",
                src: "./tutorials/index.html",
                route: "tutorials",
                summary: "从 3D 是什么、坐标与相机开始，一步步做出第一个可交互场景。",
                keywords: "教程 零基础 入门 第一个场景 坐标 相机 图元 贴图 模型 gltf glb obj stl ply 加载 拾取 编辑器 响应式"
            }
        ]
    },
    {
        label: "指南",
        items: [
            {
                id: "overview",
                title: "快速开始",
                src: "./apis/renderer3d/overview.html",
                route: "guide",
                summary: "插件定位、安装、首个场景与交互示例。",
                keywords: "renderer3d 3d 渲染器 插件 概览 安装 npm 快速开始 demo 交互 webgl 正交 透明 surface line"
            },
            {
                id: "concepts",
                title: "核心概念",
                src: "./apis/renderer3d/concepts.html",
                route: "guide",
                summary: "场景、相机、光照与图元。",
                keywords: "scene camera light primitive 场景 帧 相机 投影 光照 透明 图元 addBox addPoint addLine addMesh addSurface addModel ModelAsset"
            },
            {
                id: "appearance",
                title: "相机、光照与贴图",
                src: "./apis/renderer3d/appearance.html",
                route: "guide",
                summary: "相机取景、光照公式、贴图加载与运行时换图。",
                keywords: "camera 相机 alpha beta distance center fov orthoSize 正交 透视 取景 fit light ambient intensity direction color 方向 颜色 光照 贴图 texture uv uvs 图片 加载 跨域 CORS 2的幂 REPEAT 换图 draw call"
            },
            {
                id: "rendering",
                title: "渲染、投影与透明",
                src: "./apis/renderer3d/rendering.html",
                route: "guide",
                summary: "WebGL 批次、正交投影、透明混合与 DPR。",
                keywords: "webgl buffer shader 批次 顶点 正交 orthographic alpha 透明 opacity dpr viewport resize 贴图 texture"
            },
            {
                id: "interaction",
                title: "交互",
                src: "./apis/renderer3d/interaction.html",
                route: "guide",
                summary: "投影与拾取。",
                keywords: "project hitTest 投影 拾取 凸包 命中 正交 addModel"
            }
        ]
    },
    {
        label: "数据格式",
        items: [
            {
                id: "data-format",
                title: "ModelAsset 规范",
                src: "./data-format/index.html",
                route: "data-format",
                summary: "统一模型契约、适配器协议与服务端转换输出要求。",
                keywords: "ModelAsset 数据格式 gltf glb obj stl ply 适配器 adapter 服务端 转换 模型 节点 材质 贴图 顶点颜色 schema 版本"
            }
        ]
    },
    {
        label: "API",
        items: [
            {
                id: "api",
                title: "总览",
                src: "./apis/renderer3d/api.html",
                route: "api",
                summary: "构造参数、相机与实例方法索引。",
                keywords: "api options methods 构造参数 实例方法 begin addBox addPoint addLine addMesh addSurface addModel addAxes axes 坐标轴 overview"
            },
            {
                id: "primitives",
                title: "图元方法",
                src: "./apis/renderer3d/primitives.html",
                route: "api",
                summary: "addBox / addPoint / addLine / addMesh / addSurface 的用途与参数。",
                keywords: "图元 addBox 柱体 addPoint 散点 addLine 折线 addMesh 三角网格 addSurface 参数曲面 顶点 颜色 贴图 uv wireframe opacity"
            },
            {
                id: "editing",
                title: "更新、删除与场景管理",
                src: "./apis/renderer3d/editing.html",
                route: "api",
                summary: "lastPrimitive、update、remove 与整场景重建。",
                keywords: "update remove lastPrimitive getPrimitive 修改 删除 更新 图元 场景 begin 重建 scene.primitives 句柄 动画 换贴图"
            },
            {
                id: "models",
                title: "模型与动画",
                src: "./apis/renderer3d/models.html",
                route: "api",
                summary: "addModel、addAnimatedModel 与动画控制器。",
                keywords: "addModel addAnimatedModel ModelAsset 模型 节点 动画 animation controller play pause seek update selectClip 蒙皮 skin"
            },
            {
                id: "loaders",
                title: "模型加载器",
                src: "./apis/renderer3d/loaders.html",
                route: "api",
                summary: "gltf.load 与 obj / stl / ply 适配器。",
                keywords: "gltf glb obj stl ply loader loadGLTF loadFiles loadOBJ loadSTL loadPLY 模型加载 外链 bin 贴图 进度"
            },
            {
                id: "axes",
                title: "坐标轴",
                src: "./apis/renderer3d/axes.html",
                route: "api",
                summary: "addAxes 的轴范围、刻度、网格与标签。",
                keywords: "addAxes axes 坐标轴 刻度 tick 网格 grid label formatter 轴名 y-up"
            }
        ]
    },
    {
        label: "帮助",
        items: [
            {
                id: "help",
                title: "常见问题",
                src: "./help.html",
                route: "help",
                summary: "安装、WebGL、贴图、模型加载与版本问题。",
                keywords: "帮助 faq 常见问题 报错 webgl 贴图 模型 加载 版本 兼容"
            }
        ]
    }
];

export const DOC_PAGES = DOC_GROUPS.flatMap((group) =>
    group.items.map((item) => Object.assign({}, item, { group: group.label }))
);

export const SHOWCASE_PAGES = {
    examples: {
        id: "examples",
        title: "示例库",
        route: "examples",
        src: "./examples/gallery.html?v=20261127webp1",
        summary: "20 个示例的静态 WebP 缩略图，点击进入 playground 运行。",
        keywords: "examples gallery 示例 画廊 案例 柱体 散点 曲面 折线 拾取 dataset 球面 堆叠 透明 金属 坐标轴 机房"
    },
    playground: {
        id: "playground",
        title: "Playground",
        route: "examples",
        src: "./examples/playground.html",
        summary: "编辑场景代码并实时预览。",
        keywords: "playground 代码 编辑 预览 运行 bars tower groups points pick surface line"
    }
};

export const TOP_LINKS = [
    { label: "首页", href: "./home.html", route: "home" },
    { label: "教程", href: "./index.html?doc=tutorials", route: "tutorials" },
    { label: "指南", href: "./index.html?doc=overview", route: "guide" },
    { label: "API", href: "./index.html?doc=api", route: "api" },
    { label: "示例", href: "./index.html?doc=examples", route: "examples" },
    { label: "数据格式", href: "./index.html?doc=data-format", route: "data-format" },
    { label: "模型编辑器", href: "./editor/index.html", route: "editor" },
    { label: "帮助", href: "./index.html?doc=help", route: "help" }
];

export function findDoc(id) {
    return DOC_PAGES.find((item) => item.id === id) || null;
}

export function findShowcase(id) {
    return SHOWCASE_PAGES[id] || null;
}

export function allSearchPages() {
    return DOC_PAGES.concat([SHOWCASE_PAGES.examples, SHOWCASE_PAGES.playground]);
}
