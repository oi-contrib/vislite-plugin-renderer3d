# `.scene.json` 工程格式（v2）

编辑器保存的工程文件是 JSON，扩展名 `.scene.json`。v2 是当前唯一正式版本，尚未对外发布过旧格式，因此加载时不做向后兼容：`version` 不是 `2` 会直接报错。

```json
{
  "format": "renderer3d.scene",
  "version": 2,
  "model": { "...": "ModelAsset" },
  "editor": {
    "grid": true,
    "snap": false,
    "selectedNode": "node-id-or-null",
    "selectedNodes": ["node-id", "node-id"],
    "animationClipIndex": 0,
    "animationLayers": [],
    "animationConstraints": [],
    "mainLightId": "Light",
    "hidden": ["node-id"],
    "locked": ["node-id"],
    "helpers": ["ground", "camera", "light"]
  }
}
```

## 顶层字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `format` | string | 固定为 `renderer3d.scene`，用于快速识别工程文件。 |
| `version` | number | 固定为 `2`。 |
| `model` | object | 完整的 `ModelAsset`，是场景的唯一数据源。 |
| `editor` | object | 编辑器预览与交互状态，不参与 `ModelAsset` / GLB 导出。 |

## `editor`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `grid` | boolean | 地面网格是否显示。 |
| `snap` | boolean | 拖拽时是否吸附。 |
| `selectedNode` | string \| null | 最近一次主选中节点 id；节点不存在时加载后自动清空。 |
| `selectedNodes` | string[] | 多选节点 id；包含主选中节点，删除 / 复制按选区处理。 |
| `animationClipIndex` | number | 当前动画剪辑下标；加载时如果越界会被夹到有效范围。 |
| `animationLayers` | object[] | 动画层列表，见下文“动画层与约束”。 |
| `animationConstraints` | object[] | 约束列表，只作用于动画预览，见下文。 |
| `mainLightId` | string \| null | 当前主光的节点 id；为空或节点不存在时回退到第一个可见灯光。 |
| `hidden` | string[] | 编辑器内隐藏的节点 id；隐藏父节点会连带隐藏子树，数据本身仍保留并参与导出。 |
| `locked` | string[] | 编辑器内锁定的节点 id；锁定后禁用 Gizmo 和数值变换，但仍可在层级中选中。 |
| `helpers` | string[] | 被标记为辅助对象的节点 id，例如地面、相机、灯光。导出 GLB / ModelAsset 时这些节点会被过滤。 |

`editor` 可以缺省；缺省时使用编辑器默认值。`cameraView` 是临时查看状态，不写入工程文件。

## 动画层与约束

动画层让多个剪辑按权重叠加。每个对象结构如下：

```json
{
  "id": "layer-1",
  "clip": 0,
  "weight": 1,
  "speed": 1,
  "offset": 0,
  "enabled": true
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `clip` | number | `model.animations` 的下标。 |
| `weight` | number | 0–1；同一节点同一通道按权重加权，旋转先对齐四元数符号再归一化。层顺序不影响混合结果。 |
| `speed` | number | 播放速度，编辑器中限制在 0.1–4。 |
| `offset` | number | 时间偏移，单位秒；采样时间为 `clamp(time * speed + offset, 0, clipDuration)`。 |
| `enabled` | boolean | 关闭后该层不参与混合；没有启用层时回退到 `animationClipIndex` 指向的剪辑。 |

约束按数组顺序求值，只影响动画预览的临时节点，不写回 `model.nodes`：

```json
{
  "id": "constraint-1",
  "type": "ik2",
  "node": "End",
  "target": "Target",
  "weight": 1,
  "enabled": true
}
```

`type` 可取 `lookAt`（朝向目标）、`copyRotation`（复制目标世界旋转）或 `ik2`（两骨 IK）。IK 以 `node` 为末端，自动取父级和祖父级组成骨链，`target` 的世界位置作为牵引点；节点或目标不存在时该约束会在加载阶段被过滤。朝向约束对相机辅助节点使用本地 `-Z`，其他节点使用 `+Z`。

## `model`

`model` 与运行时 `ModelAsset` 结构一致，但所有二进制数据都写成普通 JSON 数组或 data URI，便于直接阅读和版本管理：

- `nodes[].translation / rotation / scale / matrix / weights`：普通数组。
- `meshes[].primitives[].attributes`：普通数组；`indices` 同样是普通数组。
- `meshes[].primitives[].targets`：morph target 的 `POSITION / NORMAL` 增量数组。
- `materials[]`：PBR 因子和五类贴图索引（baseColor / metallicRoughness / normal / occlusion / emissive）。
- `textures[].source`：`data:image/...;base64,...` 形式的 data URI。
- `skins[].inverseBindMatrices`：每关节 16 个数的普通数组，行数与 `joints` 一致。
- `animations[].channels[].input / output`：普通数组，按关键帧展开。
- `animations[].duration`：可选的剪辑时长（秒），允许大于最后一个关键帧；尾部无关键帧时保持末帧姿态。编辑器新建剪辑默认 1 秒。

`metadata` 只保存模型来源和警告等附加信息。编辑器自己的状态不要再写进 `metadata`，统一放在顶层 `editor`。

## 加载行为

1. 读取 JSON 后检查 `format === "renderer3d.scene"` 且 `version === 2`。
2. 取 `model` 作为模型数据，取 `editor` 作为视图状态。
3. 节点、材质、贴图、蒙皮、动画的索引会在加载时重新校验；动画层引用的剪辑下标和约束引用的节点同样会校验，悬空约束被过滤，主光 id 失效时回退到第一个可见灯光；悬空引用会被清理，缺失的 IBM 行补单位矩阵。
4. 旧版直接保存的 `ModelAsset` JSON 仍可作为模型文件导入，但它不是工程文件，不带 `editor` 状态。
