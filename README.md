[English](./README-en.md) · **中文** · [📖 在线文档](https://oi-contrib.github.io/vislite-plugin-renderer3d)

<div align="center">

<img src="docs/assets/readme/overview-banner.webp" alt="VISLite Renderer3D：像写 2D 图表一样，写 3D 数据场景" width="100%">

<h1>@vislite/renderer3d</h1>

<p>
<b>基于 VISLite 的 WebGL 3D 渲染器插件</b><br>
柱体、散点、折线、网格、曲面、纹理贴图、透视 / 正交相机、批次渲染、透明混色与拾取，共用一套图元 API。
</p>

<p>
<a href="https://www.npmjs.com/package/@vislite/renderer3d"><img src="https://img.shields.io/npm/v/@vislite/renderer3d.svg?style=flat-square" alt="npm version"></a>
<a href="https://www.npmjs.com/package/@vislite/renderer3d"><img src="https://img.shields.io/npm/dm/@vislite/renderer3d.svg?style=flat-square" alt="npm downloads"></a>
<a href="./LICENSE"><img src="https://img.shields.io/npm/l/@vislite/renderer3d.svg?style=flat-square" alt="license"></a>
<a href="./types/index.d.ts"><img src="https://img.shields.io/npm/types/@vislite/renderer3d.svg?style=flat-square" alt="types"></a>
<img src="https://img.shields.io/badge/WebGL-1.0-990000?style=flat-square" alt="WebGL 1.0">
</p>

<p>
<a href="#快速开始"><b>快速开始</b></a> &nbsp;·&nbsp;
<a href="https://oi-contrib.github.io/vislite-plugin-renderer3d/home.html">文档</a> &nbsp;·&nbsp;
<a href="https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=examples">示例库</a> &nbsp;·&nbsp;
<a href="https://oi-contrib.github.io/vislite-plugin-renderer3d/editor/index.html">模型编辑器</a> &nbsp;·&nbsp;
<a href="https://www.npmjs.com/package/@vislite/renderer3d">npm</a> &nbsp;·&nbsp;
<a href="https://github.com/oi-contrib/vislite-plugin-renderer3d">GitHub</a> &nbsp;·&nbsp;
<a href="https://github.com/oi-contrib/vislite-plugin-renderer3d/issues">问题反馈</a>
</p>

</div>

---

## 目录

- [特性](#特性)
- [效果](#效果)
- [安装](#安装)
- [快速开始](#快速开始)
- [初始化选项](#初始化选项)
- [图元 API](#图元-api)
- [相机与交互](#相机与交互)
- [模型加载](#模型加载)
- [结构与渲染流程](#结构与渲染流程)
- [兼容性与边界](#兼容性与边界)
- [开发与测试](#开发与测试)
- [文档与示例](#文档与示例)
- [版本状态](#版本状态)
- [相关项目](#相关项目)
- [参与贡献](#参与贡献)
- [License](#license)

## 特性

- **与 2D 共用一套底座**：矩阵、着色器、缓冲、纹理直接复用 `vislite`；核心库以 `peerDependency` 引入，不会被重复打包。
- **批次渲染**：三角、线、点写入同一份交错缓冲；无贴图场景一帧固定 3 次 `drawArrays`，16 根柱体加顶部散点也一样。
- **交互内建**：`hitTest()` 做屏幕空间三角求交，`raycast()` 把指针反投影成世界射线做精确求交；网格命中返回 `vertexIndex`，实例命中带 `instanceIndex` 与 `instanceUserData`；被柱体挡住的刻度文字自动隐藏。
- **模型开箱即用**：glTF（含动画、morph 与 8 权重蒙皮）和 OBJ / STL / PLY 各有独立入口，按需引入。
- **体积可控**：UMD 单文件约 92 KB（min）/ 28 KB（gzip），ESM 约 69 KB（min）/ 22 KB（gzip），都不含 `vislite` 主包；加载器只在 import 时进入产物。
- **类型完整**：内置 TypeScript 声明，图元字段、相机选项与拾取结果都有类型。
- **0.2.0 起分层清晰**：相机就是 `vislite/camera`，几何来自 `vislite/geometry`，拾取来自 `vislite/pick`，颜色来自 `vislite/color`；这一层只负责「3D 场景怎么画」，基础能力都在 `vislite` 里。
- **0.2.0 新能力**：`addGeometry` / `addInstances` / `addGroup` / 图元 `transform` / `attachControls` / `fitView` / `toDataURL` / 半透明排序 / 宽线 / 平面阴影 / 雾 / `raycast` / 文字标签 / 视锥剔除。
- **高亮可配置**：`setHighlight()` 分开配 hover 与 select——改色、朝白提亮、改透明度、放大、加粗，或者 `false` 干脆什么都不改；命中逻辑走 `hover()` / `select()`，样式由库在打包顶点时覆盖，不动场景数据。

```javascript
import { Renderer3D } from "@vislite/renderer3d"
import geometry from "vislite/geometry"

const renderer = new Renderer3D(el, { camera: { center: [0, 1, 0] }, controls: true })

renderer.begin()
renderer.addGeometry(geometry.cone(0.42, 0.36, 24), { position: [0, 1.4, 0], color: "#e2ac58" })
renderer.addInstances(geometry.box(1, 1, 1), [
    { position: [-1.1, 0.5, 0], scale: [0.6, 1, 0.6], color: "#4a90d9" },
    { position: [1.1, 0.9, 0], scale: [0.6, 1.8, 0.6], color: "#91cc75" }
])
renderer.setShadow({ plane: 0, opacity: 0.2 })
renderer.setFog({ color: "#0f1420", near: 6, far: 14 })
renderer.fitView()
renderer.render()
```

## 效果

| 暖光小窝 | 伙伴机器人 |
| :---: | :---: |
| ![暖光小窝](docs/assets/examples/thumbs/cozyLoft.webp) | ![伙伴机器人](docs/assets/examples/thumbs/companionBot.webp) |
| **暖光小窝**：室内陈设、材质与柔和阴影 | **伙伴机器人**：程序化关节结构与分层材质 |
| ![体素小岛](docs/assets/examples/thumbs/voxelQuest.webp) | ![深水游鱼](docs/assets/examples/thumbs/driftingFish.webp) |
| **体素小岛**：体素地形与角色，可拾取方块 | **深水游鱼**：摆尾游动与顶点动画 |
| ![柱体与散点](docs/assets/examples/thumbs/bars.webp) | ![球面航线](docs/assets/examples/thumbs/globeRoutes.webp) |
| **柱体阵列**：16 根柱体 + 顶部散点，一次 `begin()` 提交 | **球面航线**：球体网格 + 轨迹 + 光点 |

更多示例在[示例库](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=examples)，每个示例都带可编辑的场景代码。

## 安装

```bash
npm install @vislite/renderer3d vislite@^2.1.0-alpha.0
```

> 当前 npm 上的 `latest` 仍是 `@vislite/renderer3d@0.1.0` / `vislite@2.0.0`；上面的 0.2.0 / 2.1.0 是仓库开发版本，正式发布后再按这条命令安装。

| 项目 | 说明 |
| --- | --- |
| 运行环境 | 支持 WebGL 1.0 的现代浏览器；不可用时初始化阶段抛出明确错误，不回退 Canvas |
| 核心依赖 | `vislite ^2.1.0-alpha.0`，以 `peerDependency` 声明，需业务侧自行安装 |
| 模块格式 | ESM 与 UMD（`dist/renderer3d.min.js`） |
| 类型声明 | 内置 `types/index.d.ts`，无需额外安装 |
| 包体 | UMD 约 92 KB（min）/ 28 KB（gzip），ESM 约 69 KB（min）/ 22 KB（gzip），均不含 `vislite` |

UMD 版本挂载为全局 `VISLiteRenderer3D`，需要在它之前引入全局 `VISLite`。

## 快速开始

先准备一个定位容器，`Renderer3D` 会在里面创建绝对定位的 canvas：

```html
<div id="root" style="position: relative; width: 640px; height: 420px"></div>
```

```js
import { Renderer3D } from "@vislite/renderer3d"

const el = document.getElementById("root")

const renderer = new Renderer3D(el, {
    width: 640,
    height: 420,
    dpr: window.devicePixelRatio || 1,
    camera: { projection: "perspective", alpha: 30, beta: 45 }
})

renderer.begin()
    .addBox({ x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, color: "#4a90d9" })
    .addPoint({ x: 2, y: 0, z: 0, color: "#ffffff", size: 8 })
    .addLine({ points: [[-1, 0, 0], [1, 0.5, 1]], color: "#22d3ee" })
    .render()
```

`size` 是散点的逻辑像素直径，渲染时按 `dpr` 放大后交给 `gl_PointSize`。创建后读 `renderer.lastPrimitive` 保存图元句柄，后续可以原地更新或删除：

```js
renderer.begin()
renderer.addBox({ x: 0, y: 0, z: 0, width: 1, height: 2, depth: 1 })
const bar = renderer.lastPrimitive

renderer.update(bar, { height: 3, color: "#f59e0b" })
renderer.remove(bar)          // 也可以 remove(0) 按下标
renderer.render()
```

`update()` 只合并字段并清空拾取缓存，不会立即绘制；下一次 `render()` 才会按新字段重建批次。整批数据切换时用 `begin()` 重建，逐条变化不要反复 `begin + add`。完整字段、动画与删除边界见文档「更新、删除与场景管理」。

## 初始化选项

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `width` / `height` | 容器的 `clientWidth` / `clientHeight` | 渲染的逻辑尺寸，单位 CSS 像素 |
| `dpr` / `pixelRatio` | `1` | 设备像素比；画布按此放大，散点尺寸同步放大 |
| `camera` | 见下表 | 相机配置，初始化后也可以直接调整 `renderer.camera` |
| `light` | 环境光 `0.55`、主光 `0.65` | 光照配置，等价于构造后调用 `setLight()` |
| `prepend` | `true` | 画布是否插入容器最前面 |
| `zIndex` | `0` | 画布的层叠顺序 |
| `cull` <sup>0.2.0</sup> | `false` | 视锥剔除：按包围球跳过视锥外的图元，建筑群与林海这类大场景打开后明显省时间 |
| `context` | `alpha` / `antialias` 开启，`premultipliedAlpha` 关闭 | 透传给 `getWebGLContext` 的上下文属性 |

相机字段：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `projection` | `"perspective"` | `"perspective"` 透视投影 / `"orthographic"` 正交投影 |
| `fov` | `50` | 透视视角，单位度 |
| `near` / `far` | `0.1` / `100` | 近、远裁剪面 |
| `orthoSize` | `2.5` | 正交视图的半高范围 |
| `center` | `[0, 0, 0]` | 观察中心 |
| `distance` | `4.2` | 相机到观察中心的距离 |
| `alpha` / `beta` | `30` / `45` | 仰角 / 水平旋转角，单位度 |

## 图元 API

| 方法 | 画出来的是什么 | 关键字段 | 适合表达 |
| --- | --- | --- | --- |
| `addBox` | 立方体，六个面展开成 12 个三角形 | `x y z width height depth color texture opacity` | 柱状图、堆叠柱、体素 |
| `addPoint` | `gl.POINTS` 圆点 | `x y z size color` | 散点、光点、顶点标记 |
| `addLine` | 折线，支持逐顶点颜色 | `points colors` | 轨迹、航线、网格边 |
| `addMesh` | 自定义三角网格，可线框、可贴图 | `vertices normals uvs texture wireframe` | 手工几何、贴图面片 |
| `addGeometry` <sup>0.2.0</sup> | 直接吃 `vislite/geometry` 生成的几何对象 | `source` + `position rotation scale color texture opacity wireframe` | 家具、零件、任何库算得出来的形状 |
| `addInstances` <sup>0.2.0</sup> | 同一份几何批量实例化，一次提交 | `source` + `instances[]`（各自的 `position rotation scale color userData`）；整体 `rotation/scale` 会叠加到每个实例 | 林海、塔群、护栏、路沿石 |
| `addGroup` <sup>0.2.0</sup> | 以 `position` 为枢轴的分组，组内零件绕关节变换，可嵌套 | `position rotation scale`；返回 `Group3D`，用 `addGeometry / addInstances / addGroup` 添加子项 | 机械臂、机器人头部、舱门、车轮 |
| `addSurface` | x / z 网格 + `values` 高度曲面 | `x z values color colors wireframe` | 双峰地形、函数曲面 |
| `addAxes` | 三轴、地面网格、刻度与轴名 | `x y z origin color gridColor fontSize` | 数据坐标参照 |
| `addLabel` <sup>0.2.0</sup> | billboard 文字标签，始终朝向相机 | `x y z color fontSize background padding` | 地名、设备编号、轴标题 |
| `addModel` | glTF / OBJ / STL / PLY 模型 | `asset textures` | 设备、建筑、扫描件 |

`addGeometry` 的 `source` 就是 `geometry.box(...)` 这类返回值（`{ position, normal, uv, index }`），省掉手算坐标：

```js
import geometry from "vislite/geometry"

renderer.begin()
    .addGeometry(geometry.box(1.6, 0.08, 0.8), { position: [0, 0.66, 0], color: "#8f9bb3" })   // 台面
    .addInstances(geometry.box(0.06, 0.64, 0.06), [                                                // 四条腿
        { position: [-0.72, 0.32, -0.34] },
        { position: [0.72, 0.32, -0.34] },
        { position: [-0.72, 0.32, 0.34] },
        { position: [0.72, 0.32, 0.34] }
    ])
    .render()
```

图元都有 `transform`（`position` / `rotation`（角度）/ `scale`），拼装模型不必再手算世界坐标。需要绕某个关节转时，用 `renderer.addGroup({ position: [肩, 肘, 舱门] })` 建一个枢轴，组内零件写相对枢轴的本地坐标，再改 `group.setRotation()`；分组可嵌套，`clear()` / `destroy()` 负责回收。

数据图元（`addBox / addPoint / addLine / addMesh / addGeometry / addInstances / addSurface`）共享 `seriesIndex / dataIndex / userData`（拾取时原样返回）与 `opacity` 字段；`addMesh` 传了 `texture` 就必须同时传等长的 `uvs`。

渲染器方法一览：

| 成员 | 作用 |
| --- | --- |
| `begin()` | 清空场景，开始一次整批添加 |
| `add*()` | 添加图元，返回渲染器以支持链式调用 |
| `addGroup(options)` <sup>0.2.0</sup> | 建一个以 `position` 为枢轴的分组，组内图元用本地坐标，可嵌套；返回 `Group3D` |
| `lastPrimitive` / `getPrimitive(i)` | 取回刚添加或指定下标的图元句柄 |
| `update(primitive, patch)` | 合并字段并清空拾取缓存，`render()` 时生效 |
| `remove(primitive)` / `remove(index)` | 按引用或下标删除图元 |
| `render()` | 计算 MVP 与光照、展开几何、提交批次并绘制 |
| `setLight(options)` | 合并更新环境光与主光 |
| `fitView(padding?)` <sup>0.2.0</sup> | 按当前场景包围盒自动取景 |
| `attachControls(options)` / `detachControls()` <sup>0.2.0</sup> | 接 `vislite/orbit` 的轨道交互，默认不接管 |
| `setFog(fog)` / `setShadow(shadow)` <sup>0.2.0</sup> | 视空间雾、沿光线压到地面的平面阴影，传 `null` 关闭 |
| `toDataURL(type?, quality?)` <sup>0.2.0</sup> | 导出画布为图片 |
| `hitTest(x, y)` | 按容器的 CSS 像素返回命中的图元 |
| `raycast(x, y)` <sup>0.2.0</sup> | 拾取命中（三角面走射线，折线 / 散点走屏幕空间），返回 `vertexIndex / instanceIndex / instanceUserData` |
| `getHoverHit()` / `getSelectHit()` | 读取最近一次 hover / select 的完整命中结果，不重新拾取 |
| `setHighlight({ hover, select })` | 配置悬停 / 选中的反馈样式，`false` 表示不改 |
| `hover(x, y)` / `clearHover()` | 悬停命中并自动套用 hover 样式 |
| `select(x, y)` / `clearSelect()` | 点选命中，点空白处自动取消选中 |
| `project(x, y, z)` | 把世界坐标投影成屏幕坐标 |
| `resize(w?, h?)` | 跟随容器尺寸重设画布与视口 |
| `dispose()` | 释放缓冲、着色器、纹理与画布 |

曲面按 `values[zIndex][xIndex]` 映射为 Y 轴高度：

```js
renderer.begin().addSurface({
    x: [-1.5, -0.5, 0.5, 1.5],
    z: [-1.5, -0.5, 0.5, 1.5],
    values: [[0, 0.4, 0.7, 0.5], [0.3, 0.9, 1.2, 0.8], [0.2, 0.7, 1.0, 0.6], [0, 0.3, 0.5, 0.2]],
    color: (x, y) => y > 0.8 ? "#f97316" : "#38bdf8",
    opacity: 0.9
}).render()
```

坐标轴与地面网格：

```js
renderer.begin().addAxes({
    x: { min: -2, max: 2, ticks: 5, label: "X" },
    y: { min: 0, max: 3, ticks: 4, label: "Y" },
    z: { min: -2, max: 2, ticks: 5, label: "Z" }
}).render()
```

三条主轴默认在 `(0, 0, 0)` 相交，网格铺在原点所在的 X / Z 平面；需要旧版“地面左下角”的起点时传 `origin: "min"`。

正交投影：

```js
const renderer = new Renderer3D(el, {
    camera: { projection: "orthographic", orthoSize: 3, alpha: 30, beta: 45 }
})
```

## 相机与交互

`alpha` 是仰角，`beta` 是水平旋转角，`distance` 控制相机到 `center` 的距离，三者共同决定球面取景。`alpha` 接近 ±90° 时 `lookAt` 的 up 向量会退化，交互里一般夹在 -85～85。

手势不用自己写：`attachControls()` 把 `vislite/orbit` 接到容器上，拖拽旋转、滚轮缩放、右键平移、触摸手势一次到位，惯性阻尼默认关闭：

```js
renderer.attachControls({ minDistance: 2, maxDistance: 20, damping: 0.08 })

// 不需要时解绑，并还原容器样式
renderer.detachControls()
```

`alpha / beta / distance` 仍随时可读可写，`attachControls` 只是替你改了它们，没有另起一套相机状态。

光照只有环境光与主光，片元按顶点法线做双面漫反射，线和点跳过光照、直接输出顶点色：

```js
renderer.setLight({
    ambient: 0.35,
    intensity: 0.9,
    direction: [0.3, 0.9, 0.4],
    color: [1, 1, 1]
})
```

`hitTest(x, y)` 接收相对挂载容器的 CSS 像素，命中结果包含 `seriesIndex / dataIndex / userData`、命中点世界坐标与 `kind`；折线还会返回 `segmentIndex`：

```js
el.addEventListener("pointermove", (event) => {
    const rect = el.getBoundingClientRect()
    const hit = renderer.hitTest(event.clientX - rect.left, event.clientY - rect.top)

    tooltip.hidden = !hit
    if (hit) {
        tooltip.textContent = `${hit.kind} · ${hit.dataIndex}`
    }
})
```

拾取分两档。`hitTest()` 对柱体、网格做屏幕空间三角求交，折线按屏幕距离、散点按屏幕圆判断；快，适合悬停与常规点击。`raycast()` 把指针反投影成世界射线，三角面按真实射线求交，适合斜视角、大三角形和需要精确交点的场景。两者都会返回网格命中的 `vertexIndex`；`addInstances()` 烘焙出的实例还会带 `instanceIndex` 与实例的 `userData`（`instanceUserData`）。折线与散点在两档里都按屏幕距离判断，散点命中半径为 `size / 2 + 2` 逻辑像素。坐标轴自身的线不参与拾取。命中信息缓存在每次 `render()` 之后，图元变化后需要重新渲染再拾取。容器尺寸变化时调用 `resize()`，画布、视口与相机矩阵会一起更新。

## 悬停与选中

命中之后「怎么变」交给 `setHighlight()`：图表提亮、示意模型放大、写实模型不改色、剖切场景半透明让出，都只是换一组配置。**不调用 `setHighlight()` 时，`hover()` / `select()` 只记录命中的是谁，不会自动改颜色或尺寸**，视觉反馈完全由业务决定。

```js
renderer.setHighlight({
    hover: { amount: 0.3 },                      // 朝白混 30%
    select: { color: "#ffd166", grow: 0.02 }     // 换强调色并略放大
})

// 写实模型：只放大，不动颜色
renderer.setHighlight({ hover: { grow: 0.03 }, select: { grow: 0.06 } })

// 只要 tooltip，不要任何视觉变化
renderer.setHighlight({ hover: false, select: false })

el.addEventListener("pointermove", (event) => {
    const rect = el.getBoundingClientRect()
    const hit = renderer.hover(event.clientX - rect.left, event.clientY - rect.top)
    tooltip.hidden = !hit
})
```

样式字段：`color`（直接改色）、`amount` + `toward`（朝白 / 朝黑混色）、`opacity`（改透明度）、`grow`（按包围球中心放大）、`size`（散点半径 / 线宽增量）。`select` 优先于 `hover`，`select(x, y)` 点空白处自动取消。高亮只在打包顶点时覆盖样式，不改写场景数据，`begin()` 重建后自动清空。

glTF / 贴图模型走同一套配置，只是改成乘系数：`amount` 表现为整体提亮（`1 + amount`），`color` 当颜色滤镜乘到纹理上，`opacity`、`grow` 照常生效。

## 模型加载

glTF / GLB 解析器单独放在 `@vislite/renderer3d/gltf`，不加载模型时不会进入核心包：

```js
import { Renderer3D } from "@vislite/renderer3d"
import { gltf } from "@vislite/renderer3d/gltf"

const asset = await gltf.load("./machineRoom.glb")

const renderer = new Renderer3D(el, {
    camera: { alpha: 24, beta: -38, distance: 17, center: [0, 3, 0] }
})

renderer.begin()
    .addAxes({ x: { min: -8, max: 8 }, y: { min: 0, max: 8 }, z: { min: -8, max: 8 } })
    .addModel(asset)
    .render()
```

模型自带节点动画时，用 `addAnimatedModel()` 取回控制器。控制器只替换自己加入的图元，业务自己画的坐标轴和图形不会被清掉：

```js
const controller = renderer.addAnimatedModel(asset)
controller.play()

let last = performance.now()
function frame(now) {
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now
    controller.update(delta)
    renderer.render()
    requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
```

控制器提供 `play / pause / seek / selectClip / update / dispose`，并暴露 `clips`、`duration`、`currentTime` 与 `playing`，可直接对接播放进度条。

`gltf.load()` 也接受 `ArrayBuffer`、`File`、`Blob`，或用 `gltf.loadFiles(fileList)` 处理浏览器多文件选择。外链 `.gltf` 的 `.bin` 与贴图按文件名从同目录或 `files` 中查找；跨域资源需要服务端允许 CORS。

动画与蒙皮的支持范围：

- glTF 节点 `translation / rotation / scale / weights` 动画，含 `CUBICSPLINE` 切线插值。
- `JOINTS_0 / WEIGHTS_0` + `JOINTS_1 / WEIGHTS_1` 的 8 权重 CPU 蒙皮，随关节动画一起变形。
- morph target 的 `POSITION / NORMAL` 增量、mesh / node weights 与 weights 动画。
- `KHR_animation_pointer` 的 `/nodes/{i}/translation|rotation|scale|weights` 指针会映射到节点通道。
- 材质 / 贴图指针、Draco 压缩和 FBX 仍不加载。
- `animation.duration` 可选，允许声明比最后关键帧更长的剪辑时长，尾部空段保持末帧姿态。

OBJ、STL、PLY 也各有独立入口，返回同一份 `ModelAsset`：

| 格式 | 入口 | 材质与贴图 | 动画 | 说明 |
| --- | --- | --- | --- | --- |
| glTF / GLB | `@vislite/renderer3d/gltf` | PBR 基色 + 贴图 | TRS、morph、8 权重蒙皮 | 推荐入口 |
| OBJ | `@vislite/renderer3d/obj` | 自动读取同目录 MTL / `map_Kd` | — | 无金属粗糙度 |
| STL | `@vislite/renderer3d/stl` | 仅几何 | — | 二进制 / ASCII 自动识别，无 UV |
| PLY | `@vislite/renderer3d/ply` | 顶点色 | — | ASCII / binary LE / BE |

```js
import { obj } from "@vislite/renderer3d/obj"
import { stl } from "@vislite/renderer3d/stl"
import { ply } from "@vislite/renderer3d/ply"

const chair = await obj.load("./chair.obj")       // 自动读取同目录 MTL / map_Kd
const bracket = await stl.load("./bracket.stl")   // 二进制 / ASCII 自动识别
const cloud = await ply.load("./cloud.ply")       // ASCII / binary LE / BE，含顶点色

renderer.addModel(chair)
renderer.addModel(bracket)
renderer.addModel(cloud)
```

OBJ 没有 PBR 金属粗糙度，STL 没有材质和 UV，PLY 的字段语义取决于导出器；缺失信息不会伪造，会保留在 `metadata.warnings` 或使用默认材质。

## 结构与渲染流程

插件只使用 `vislite` 的公开能力：`Matrix4.perspective / lookAt / multiply`、`Shader` 的 uniform setter、`Buffer` 的 `write / divide / dispose`，以及 `getWebGLContext` 的 `pixelRatio / prepend / zIndex / context` 选项；不引用核心私有路径。

![插件与核心的分层结构](docs/assets/readme/architecture.webp)

`gltf / obj / stl / ply` 四个加载器放在 `exports` 子路径里，不 import 就不会带进产物。

一次 `render()` 的流程：

![渲染流程](docs/assets/readme/render-pipeline.webp)

1. `begin()` 清空场景，`add*()` 只把字段写进图元列表。
2. `render()` 计算 MVP 与光照，展开几何，写入同一份交错缓冲。
3. 按三角 / 线 / 点三段提交，无贴图场景固定 3 次 `drawArrays`。

- 三角：柱体 6 面展开成 12 个三角形，曲面每格 2 个，网格与模型按顶点列表提交。
- 线：折线、轨迹、坐标轴与地面网格，每相邻两点一个线段。
- 点：散点用 `gl.POINTS`，`size` 按 `dpr` 放大。

透明图元同样合批，`opacity` 写进顶点 alpha。带贴图的柱体与网格走独立的纹理批次：一次 draw call 只能绑定一张纹理，因此每个贴图图元单独绘制一次，不贴图的图元仍走合并批次。

坐标轴刻度文字不生成纹理，而是投影后由 DOM overlay 定位；被其它图元遮挡时会自动隐藏。

## 兼容性与边界

- **仅 WebGL 1.0**：不支持时初始化直接抛出错误，不回退 Canvas。
- **绘制次数**：无贴图场景一帧 3 次 `drawArrays`；每个贴图图元额外 1 次。
- **拾取分两档**：`hitTest()` 是屏幕空间三角求交，快，适合悬停与常规点击；`raycast()` 把指针反投影成世界射线，三角面按真实射线求交，适合斜视角、大三角形和需要精确交点的场景。两者都会返回网格命中的 `vertexIndex`；`addInstances()` 烘焙出的实例还会带 `instanceIndex` 与实例的 `userData`（`instanceUserData`）。折线与散点在两档里都按屏幕距离判断，散点命中半径为 `size / 2 + 2` 逻辑像素。
- **CPU 蒙皮**：每帧在 CPU 重建模型图元并计算蒙皮矩阵，适合文档与中、小模型；超大骨骼场景应改用 GPU 蒙皮。
- **纹理**：非 2 的幂图片会先缩放到最近的 2 的幂尺寸以启用 `REPEAT` 平铺，非等比图片会被拉伸；不生成 mipmap，尺寸受 GPU `MAX_TEXTURE_SIZE` 限制。盒体五个可见面共用同一张图。
- **光照**：只有环境光与主光，没有点光与高光；`ambient` 与 `intensity` 超过 1 会过曝。需要落影时单独 `setShadow()` 打开平面投影阴影（0.2.0，按包围盒沿主光压到地面，不是阴影贴图）。
- **坐标轴文字与标签**：刻度与 `addLabel` 的文字都是 DOM overlay，与 WebGL 画面分层，`toDataURL()` 导出的图片里不会包含它们。
- **动画模型**：每帧由控制器更新自己加入的图元，不接管业务添加的其它图元。

## 开发与测试

```bash
npm install
npm run typecheck
npm test
npm run build
```

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动构建监听并打开文档站 `docs/home.html` |
| `npm run typecheck` | `tsc --noEmit` 类型检查 |
| `npm test` | 把浏览器用例打包到 `tests/dist/tests.js` |
| `npm run test:serve` | 打包并起一个静态服务，直接打开用例页跑一遍（推荐） |
| `npm run test:watch` | 监听用例改动，刷新页面即可看到新结果 |
| `npm run docs:vendor` | 同步文档站依赖，并按已安装版本生成 `docs/assets/js/versions.js` |
| `npm run build` | 生成 UMD / ESM 产物并压缩 |

用例统一放在 `tests/*.spec.ts`，由 `@oipage/testjs` 在浏览器里执行：`npm test` 打包后直接打开 `tests/index.spec.html`，页面右上角面板会实时显示每条用例的结果。WebGL 相关用例使用 mock 的 canvas / WebGL 上下文，不依赖真实显卡。

> `npm test` 只负责打包，不判定通过与否——改完源码务必真的打开那个页面看一眼「失败 0 个」。新增 GL 调用（例如 `depthMask`、`blendFuncSeparate`）时，要同步补到 `tests/renderer3d.spec.ts` 的 mock 上下文里，否则渲染路径上的用例会静默全红。

## 文档与示例

文档站随仓库一起维护，源码在 `docs/`。完整文档站建议通过本地服务打开：

```bash
npm run dev
```

| 页面 | 内容 |
| --- | --- |
| [文档首页](https://oi-contrib.github.io/vislite-plugin-renderer3d/home.html) | 功能概览与导航 |
| [教程](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=tutorials) | 从第一个场景到模型、交互、骨骼动画与上线流程 |
| [基础能力与渲染器的分工](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=layering) | 相机、几何、拾取、颜色为什么交给 vislite |
| [示例库](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=examples) | 柱体、曲面、球面、航线等可运行示例 |
| [API 参考](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=api) | 图元、相机、光照、编辑与加载器 |
| [模型编辑器](https://oi-contrib.github.io/vislite-plugin-renderer3d/editor/index.html) | 拖拽取景、拾取与场景导入导出 |
| [数据格式](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=data-format) | 场景 JSON 结构说明 |

示例运行器按访问来源选择资源：

- `file://`、`localhost` 或 `127.0.0.1` 访问时，`@vislite/renderer3d` 读取仓库内的 `dist/renderer3d.min.js`，`vislite` 先读 `node_modules` 再退 `docs/assets/vendor`；首次本地调试前需要先执行 `npm run build` 与 `npm run docs:vendor`。
- 其他地址（例如 GitHub Pages 等线上 HTTP/HTTPS 环境）不请求仓库相对路径下的 `dist`，`vislite` 与 `@vislite/renderer3d` 均从 jsDelivr CDN 加载已发布版本。
- 版本号只有一个来源：`docs/assets/js/versions.js`（首页首屏与示例页共用），由 `npm run docs:vendor` 从当前安装的 `vislite` 与 `@vislite/renderer3d` 版本生成，不手写。每个包给出「新版 → 旧版」的候选链，线上先试新版，404 自动退回旧版。

每个示例都带可编辑的场景代码；改完源码或文档片段，刷新页面即可。

## 版本状态

当前版本为 `0.2.0`，要求配套 `vislite ^2.1.0-alpha.0`。这一版没有破坏性调整：数据格式、方法名、参数与异常文案都保持 `0.1.x` 的语义，升级只需要同步核心版本。每次变更记录在 [CHANGELOG](./CHANGELOG)。

## 相关项目

| 项目 | 说明 |
| --- | --- |
| [VISLite](https://github.com/oi-contrib/VISLite) | 渲染核心，提供矩阵、着色器、缓冲、纹理与 WebGL 上下文 |
| [@vislite/chart](https://github.com/oi-contrib/vislite-plugin-chart) | 面向常用图表的 2D 插件 |
| [@vislite/canvas](https://github.com/oi-contrib/vislite-plugin-canvas) | 用模板与数据驱动的画布渲染插件 |

## 参与贡献

- 遇到问题或有功能建议，请到 [Issues](https://github.com/oi-contrib/vislite-plugin-renderer3d/issues) 反馈，附上最小复现代码与运行环境。
- 提交 PR 前请先跑 `npm run typecheck`、`npm test` 并打开 `tests/index.spec.html` 确认全部通过，新增图元字段时同步更新 `types/*.d.ts` 与文档。
- 源码使用 TypeScript，图元拼装在 `src/core/vertex-batch.ts`，拾取在 `src/core/hit.ts`，渲染入口在 `src/Renderer3D.ts`。

## License

MIT License

Copyright (c) [zxl20070701](https://zxl20070701.github.io/notebook/home.html) 走一步，再走一步
