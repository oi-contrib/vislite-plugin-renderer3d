**English** · [中文](./README.md) · [📖 Online Docs](https://oi-contrib.github.io/vislite-plugin-renderer3d)

<div align="center">

<img src="docs/assets/readme/overview-banner.webp" alt="VISLite Renderer3D: write 3D data scenes as easily as 2D charts" width="100%">

<h1>@vislite/renderer3d</h1>

<p>
A WebGL 3D renderer plugin built on VISLite. Bars, scatter points, lines, meshes, surfaces, textured models, perspective / orthographic cameras, batched rendering, transparent blending and picking — all share one primitive API.
</p>

<p>
<a href="https://www.npmjs.com/package/@vislite/renderer3d"><img src="https://img.shields.io/npm/v/@vislite/renderer3d.svg?style=flat-square" alt="npm version"></a>
<a href="https://www.npmjs.com/package/@vislite/renderer3d"><img src="https://img.shields.io/npm/dm/@vislite/renderer3d.svg?style=flat-square" alt="npm downloads"></a>
<a href="./LICENSE"><img src="https://img.shields.io/npm/l/@vislite/renderer3d.svg?style=flat-square" alt="license"></a>
<a href="./types/index.d.ts"><img src="https://img.shields.io/npm/types/@vislite/renderer3d.svg?style=flat-square" alt="types"></a>
<img src="https://img.shields.io/badge/WebGL-1.0-990000?style=flat-square" alt="WebGL 1.0">
</p>

<p>
<a href="#quick-start"><b>Quick Start</b></a> &nbsp;·&nbsp;
<a href="https://oi-contrib.github.io/vislite-plugin-renderer3d/home.html">Docs</a> &nbsp;·&nbsp;
<a href="https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=examples">Examples</a> &nbsp;·&nbsp;
<a href="https://oi-contrib.github.io/vislite-plugin-renderer3d/editor/index.html">Model Editor</a> &nbsp;·&nbsp;
<a href="https://www.npmjs.com/package/@vislite/renderer3d">npm</a> &nbsp;·&nbsp;
<a href="https://github.com/oi-contrib/vislite-plugin-renderer3d">GitHub</a> &nbsp;·&nbsp;
<a href="https://github.com/oi-contrib/vislite-plugin-renderer3d/issues">Issues</a>
</p>

</div>

---

## Table of Contents

- [Features](#features)
- [Gallery](#gallery)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Initialization Options](#initialization-options)
- [Primitive API](#primitive-api)
- [Camera & Interaction](#camera--interaction)
- [Model Loading](#model-loading)
- [Architecture & Render Pipeline](#architecture--render-pipeline)
- [Compatibility & Limits](#compatibility--limits)
- [Development & Testing](#development--testing)
- [Docs & Examples](#docs--examples)
- [Version Status](#version-status)
- [Related Projects](#related-projects)
- [Contributing](#contributing)
- [License](#license)

## Features

- **One foundation shared with 2D**: matrices, shaders, buffers and textures are reused directly from `vislite`; the core library is declared as a `peerDependency` and is never bundled twice.
- **Batched rendering**: triangles, lines and points are written into one interleaved buffer; a scene without textures costs a fixed 3 `drawArrays` calls per frame, even with 16 bars plus top scatter points.
- **Built-in interaction**: `hitTest()` performs screen-space triangle intersection for boxes and meshes, screen-circle tests for points and segment-distance tests for polylines; `raycast()` unprojects the pointer into a world ray for precise triangle intersection. Both return mesh `vertexIndex`; hits on `addInstances()` batches also carry `instanceIndex` and the instance's `userData` (`instanceUserData`). Axis labels hidden behind bars are automatically occluded.
- **Models work out of the box**: glTF (including animation, morph targets and 8-weight skinning) and OBJ / STL / PLY each have their own entry point and are loaded on demand.
- **Small bundle**: UMD is about 92 KB (min) / 28 KB (gzip), ESM about 69 KB (min) / 22 KB (gzip), neither includes the `vislite` main package; loaders only enter the bundle when imported.
- **Complete types**: built-in TypeScript declarations cover primitive fields, camera options and picking results.
- **Clear layering since 0.2.0**: the camera is `vislite/camera`, geometry comes from `vislite/geometry`, picking from `vislite/pick` and color from `vislite/color`; this layer only handles "how a 3D scene is drawn", while the base capabilities live in `vislite`.
- **New in 0.2.0**: `addGeometry` / `addInstances` / `addGroup` / primitive `transform` / `attachControls` / `fitView` / `toDataURL` / transparent sorting / wide lines / planar shadows / fog / `raycast` / text labels / frustum culling.
- **Configurable highlight**: `setHighlight()` separately configures hover and select — recolor, lighten toward white, change opacity, scale up or thicken, or pass `false` to leave the scene untouched; hit logic goes through `hover()` / `select()`, and styles are applied while packing vertices without mutating scene data.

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

## Gallery

| Cozy loft | Companion bot |
| :---: | :---: |
| ![Cozy loft](docs/assets/examples/thumbs/cozyLoft.webp) | ![Companion bot](docs/assets/examples/thumbs/companionBot.webp) |
| **Cozy loft**: interior props, materials and soft shadows | **Companion bot**: procedural joints and layered materials |
| ![Voxel island](docs/assets/examples/thumbs/voxelQuest.webp) | ![Drifting fish](docs/assets/examples/thumbs/driftingFish.webp) |
| **Voxel island**: voxel terrain and character with pickable blocks | **Drifting fish**: tail-driven swimming with vertex animation |
| ![Bars and scatter](docs/assets/examples/thumbs/bars.webp) | ![Globe routes](docs/assets/examples/thumbs/globeRoutes.webp) |
| **Bar array**: 16 bars plus top scatter points submitted in one `begin()` | **Globe routes**: sphere mesh + trajectories + light points |

More examples are available in the [example gallery](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=examples), each with editable scene code.

## Installation

```bash
npm install @vislite/renderer3d vislite@^2.1.0-alpha.0
```

> On npm, `latest` is still `@vislite/renderer3d@0.1.0` / `vislite@2.0.0`. The 0.2.0 / 2.1.0 versions above are the repository development line; use this command after they are formally published.

| Item | Details |
| --- | --- |
| Runtime | Modern browsers with WebGL 1.0; throws a clear error at initialization when unavailable, with no Canvas fallback |
| Core dependency | `vislite ^2.1.0-alpha.0`, declared as a `peerDependency` and installed by the host project |
| Module formats | ESM and UMD (`dist/renderer3d.min.js`) |
| Type declarations | Built-in `types/index.d.ts`, no extra install needed |
| Bundle size | UMD about 92 KB (min) / 28 KB (gzip), ESM about 69 KB (min) / 22 KB (gzip), excluding `vislite` |

The UMD build exposes the global `VISLiteRenderer3D`; the global `VISLite` must be loaded before it.

## Quick Start

First prepare a positioning container. `Renderer3D` creates an absolutely positioned canvas inside it:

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

`size` is the logical pixel diameter of a scatter point; it is scaled by `dpr` before being passed to `gl_PointSize`. After creation, read `renderer.lastPrimitive` to keep a handle for later in-place updates or removal:

```js
renderer.begin()
renderer.addBox({ x: 0, y: 0, z: 0, width: 1, height: 2, depth: 1 })
const bar = renderer.lastPrimitive

renderer.update(bar, { height: 3, color: "#f59e0b" })
renderer.remove(bar)          // or remove(0) by index
renderer.render()
```

`update()` only merges fields and clears the picking cache; it does not draw immediately. The next `render()` rebuilds batches with the new fields. When switching entire batches, use `begin()` to rebuild; do not call `begin + add` repeatedly for individual changes. See the docs section "Updating, Removing and Scene Management" for full fields, animation and deletion edge cases.

## Initialization Options

| Option | Default | Description |
| --- | --- | --- |
| `width` / `height` | container's `clientWidth` / `clientHeight` | Rendering size in CSS pixels |
| `dpr` / `pixelRatio` | `1` | Device pixel ratio; the canvas and scatter sizes are scaled accordingly |
| `camera` | see table below | Camera configuration; `renderer.camera` can also be adjusted directly after initialization |
| `light` | ambient `0.55`, main `0.65` | Lighting configuration, equivalent to calling `setLight()` after construction |
| `prepend` | `true` | Whether the canvas is inserted at the front of the container |
| `zIndex` | `0` | Stacking order of the canvas |
| `cull` <sup>0.2.0</sup> | `false` | Frustum culling: skips primitives outside the frustum by bounding sphere; noticeably faster for large scenes such as building clusters and forests |
| `context` | `alpha` / `antialias` enabled, `premultipliedAlpha` disabled | Context attributes passed to `getWebGLContext` |

Camera fields:

| Field | Default | Description |
| --- | --- | --- |
| `projection` | `"perspective"` | `"perspective"` or `"orthographic"` |
| `fov` | `50` | Perspective field of view in degrees |
| `near` / `far` | `0.1` / `100` | Near and far clipping planes |
| `orthoSize` | `2.5` | Half-height of the orthographic view |
| `center` | `[0, 0, 0]` | Look-at center |
| `distance` | `4.2` | Camera distance to the look-at center |
| `alpha` / `beta` | `30` / `45` | Elevation / horizontal rotation angle in degrees |

## Primitive API

| Method | What it draws | Key fields | Best for |
| --- | --- | --- | --- |
| `addBox` | A cube, six faces expanded into 12 triangles | `x y z width height depth color texture opacity` | Bar charts, stacked bars, voxels |
| `addPoint` | `gl.POINTS` dots | `x y z size color` | Scatter points, light points, vertex markers |
| `addLine` | A polyline with optional per-vertex colors | `points colors` | Trajectories, routes, grid edges |
| `addMesh` | A custom triangle mesh, wireframe and texture supported | `vertices normals uvs texture wireframe` | Hand-built geometry, textured planes |
| `addGeometry` <sup>0.2.0</sup> | Consumes geometry produced by `vislite/geometry` directly | `source` + `position rotation scale color texture opacity wireframe` | Furniture, parts, any shape the library can compute |
| `addInstances` <sup>0.2.0</sup> | Batch instancing of the same geometry in one submission | `source` + `instances[]` (each with `position rotation scale color`) | Forests, tower groups, guardrails |
| `addGroup` <sup>0.2.0</sup> | A group whose `position` is the pivot; its children rotate around a joint and may nest | `position rotation scale`; returns `Group3D` with `addGeometry / addInstances / addGroup` | Robot arms, heads, hatches, wheels |
| `addSurface` | An x/z grid with `values` heights | `x z values color colors wireframe` | Terrain, function surfaces |
| `addAxes` | Three axes, ground grid, ticks and axis names | `x y z origin color gridColor fontSize` | Data coordinate references |
| `addLabel` <sup>0.2.0</sup> | Billboard text labels that always face the camera | `x y z color fontSize background padding` | Place names, device IDs, axis titles |
| `addModel` | glTF / OBJ / STL / PLY models | `asset textures` | Equipment, buildings, scanned models |

The `source` of `addGeometry` is the return value of `geometry.box(...)` and friends (`{ position, normal, uv, index }`), so you do not have to compute coordinates by hand:

```js
import geometry from "vislite/geometry"

renderer.begin()
    .addGeometry(geometry.box(1.6, 0.08, 0.8), { position: [0, 0.66, 0], color: "#8f9bb3" })   // tabletop
    .addInstances(geometry.box(0.06, 0.64, 0.06), [                                                // four legs
        { position: [-0.72, 0.32, -0.34] },
        { position: [0.72, 0.32, -0.34] },
        { position: [-0.72, 0.32, 0.34] },
        { position: [0.72, 0.32, 0.34] }
    ])
    .render()
```

Every primitive supports `transform` (`position` / `rotation` (in degrees) / `scale`), so assembling models no longer requires manual world-coordinate math. When a part must rotate around a joint, create a pivot with `renderer.addGroup({ position: [...] })`, place its children in local coordinates relative to that pivot, then change `group.setRotation()`. Groups nest, and `clear()` / `destroy()` handle cleanup.

Data primitives (`addBox / addPoint / addLine / addMesh / addGeometry / addInstances / addSurface`) share the `seriesIndex / dataIndex / userData` fields (returned as-is on picking) and the `opacity` field; when `addMesh` receives a `texture`, it must also receive a matching-length `uvs`.

Renderer method overview:

| Member | Role |
| --- | --- |
| `begin()` | Clears the scene and starts a batch of additions |
| `add*()` | Adds a primitive and returns the renderer for chaining |
| `addGroup(options)` <sup>0.2.0</sup> | Creates a group whose `position` is the pivot; children use local coordinates and may nest. Returns `Group3D` |
| `lastPrimitive` / `getPrimitive(i)` | Retrieves the last added or the i-th primitive handle |
| `update(primitive, patch)` | Merges fields and clears the picking cache; takes effect on `render()` |
| `remove(primitive)` / `remove(index)` | Removes by reference or index |
| `render()` | Computes MVP and lighting, expands geometry, submits batches and draws |
| `setLight(options)` | Merges updates to ambient and main light |
| `fitView(padding?)` <sup>0.2.0</sup> | Auto-frames the current scene by its bounding box |
| `attachControls(options)` / `detachControls()` <sup>0.2.0</sup> | Connects `vislite/orbit` controls; not attached by default |
| `setFog(fog)` / `setShadow(shadow)` <sup>0.2.0</sup> | View-space fog and planar shadow projected along the light; pass `null` to disable |
| `toDataURL(type?, quality?)` <sup>0.2.0</sup> | Exports the canvas as an image |
| `hitTest(x, y)` | Returns the hit primitive in CSS pixels relative to the container |
| `raycast(x, y)` <sup>0.2.0</sup> | Precise ray picking (triangles / polylines / points); more accurate than `hitTest` but slower |
| `setHighlight({ hover, select })` | Configures hover / select feedback; `false` means no change |
| `hover(x, y)` / `clearHover()` | Hit-test on hover and automatically apply hover styles |
| `select(x, y)` / `clearSelect()` | Click-to-select; clicking empty space automatically deselects |
| `project(x, y, z)` | Projects world coordinates to screen coordinates |
| `resize(w?, h?)` | Resizes the canvas and viewport with the container |
| `dispose()` | Releases buffers, shaders, textures and the canvas |

Surfaces map `values[zIndex][xIndex]` to Y height:

```js
renderer.begin().addSurface({
    x: [-1.5, -0.5, 0.5, 1.5],
    z: [-1.5, -0.5, 0.5, 1.5],
    values: [[0, 0.4, 0.7, 0.5], [0.3, 0.9, 1.2, 0.8], [0.2, 0.7, 1.0, 0.6], [0, 0.3, 0.5, 0.2]],
    color: (x, y) => y > 0.8 ? "#f97316" : "#38bdf8",
    opacity: 0.9
}).render()
```

Axes and ground grid:

```js
renderer.begin().addAxes({
    x: { min: -2, max: 2, ticks: 5, label: "X" },
    y: { min: 0, max: 3, ticks: 4, label: "Y" },
    z: { min: -2, max: 2, ticks: 5, label: "Z" }
}).render()
```

The three axes intersect at `(0, 0, 0)` by default, and the grid lies on the X / Z plane through that origin. Pass `origin: "min"` to restore the old lower-left floor origin.

Orthographic projection:

```js
const renderer = new Renderer3D(el, {
    camera: { projection: "orthographic", orthoSize: 3, alpha: 30, beta: 45 }
})
```

## Camera & Interaction

`alpha` is the elevation angle, `beta` the horizontal rotation angle and `distance` the camera distance to `center`; together they define the spherical framing. When `alpha` approaches ±90°, the `lookAt` up vector degenerates, so interactions are generally clamped to -85～85.

You do not need to write gestures yourself: `attachControls()` connects `vislite/orbit` to the container, giving drag-to-rotate, wheel zoom, right-drag pan and touch gestures out of the box. Inertia damping is off by default:

```js
renderer.attachControls({ minDistance: 2, maxDistance: 20, damping: 0.08 })

// Detach when no longer needed and restore container styles
renderer.detachControls()
```

`alpha / beta / distance` remain readable and writable at any time; `attachControls` only mutates them and does not introduce a separate camera state.

Lighting consists only of ambient and main light. Fragments use double-sided diffuse lighting based on vertex normals; lines and points skip lighting and output vertex colors directly:

```js
renderer.setLight({
    ambient: 0.35,
    intensity: 0.9,
    direction: [0.3, 0.9, 0.4],
    color: [1, 1, 1]
})
```

`hitTest(x, y)` receives CSS pixels relative to the mounted container. The result includes `seriesIndex / dataIndex / userData`, the hit point in world coordinates and `kind`; polylines additionally return `segmentIndex`:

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

Picking has two tiers. `hitTest()` is screen-space triangle intersection for boxes and meshes, screen distance for polylines and screen circles for points — fast, and the right default for hover and ordinary clicks. `raycast()` unprojects the pointer into a world ray and intersects triangles exactly, which is better for oblique views, large triangles and cases where you need the precise intersection point. Both return the hit mesh's `vertexIndex`; hits on `addInstances()` batches also include `instanceIndex` and `instanceUserData`. Polylines and points keep using screen distance in both tiers; a point hit radius is `size / 2 + 2` logical pixels. Axis lines themselves do not participate in picking. Hit information is cached after each `render()`; re-render after primitive changes before picking again. When the container size changes, call `resize()` and the canvas, viewport and camera matrices update together.

## Hover & Selection

What happens after a hit is configured through `setHighlight()`: brighten a chart, scale up a stylized model, leave a realistic model unchanged, or make a cutaway scene semi-transparent — all just different option sets.

```js
renderer.setHighlight({
    hover: { amount: 0.3 },                      // mix 30% toward white
    select: { color: "#ffd166", grow: 0.02 }     // use an accent color and scale up slightly
})

// Realistic models: scale only, keep colors
renderer.setHighlight({ hover: { grow: 0.03 }, select: { grow: 0.06 } })

// Tooltip only, no visual change
renderer.setHighlight({ hover: false, select: false })

el.addEventListener("pointermove", (event) => {
    const rect = el.getBoundingClientRect()
    const hit = renderer.hover(event.clientX - rect.left, event.clientY - rect.top)
    tooltip.hidden = !hit
})
```

Style fields: `color` (direct recolor), `amount` + `toward` (mix toward white / black), `opacity` (transparency), `grow` (scale around the bounding-sphere center), `size` (scatter radius / line-width increment). `select` takes priority over `hover`, and `select(x, y)` automatically deselects when clicking empty space. Highlight only overrides styles while packing vertices and does not rewrite scene data; it is automatically cleared after `begin()` rebuilds.

glTF / textured models use the same configuration but multiply coefficients: `amount` acts as overall brightening (`1 + amount`), `color` is applied as a color filter multiplied onto the texture, and `opacity` / `grow` work as usual.

## Model Loading

The glTF / GLB parser lives in the separate `@vislite/renderer3d/gltf` entry and does not enter the core bundle when models are not loaded:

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

When a model has node animations, use `addAnimatedModel()` to get a controller. The controller only replaces primitives it added itself; axes and shapes drawn by your own code are not cleared:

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

The controller provides `play / pause / seek / selectClip / update / dispose` and exposes `clips`, `duration`, `currentTime` and `playing`, ready to drive a playback progress bar.

`gltf.load()` also accepts `ArrayBuffer`, `File` and `Blob`, or use `gltf.loadFiles(fileList)` for multi-file selection. External `.gltf` `.bin` files and textures are resolved by filename from the same directory or from `files`; cross-origin resources require CORS on the server.

Animation and skinning support:

- glTF node `translation / rotation / scale / weights` animations, including `CUBICSPLINE` tangent interpolation.
- `JOINTS_0 / WEIGHTS_0` and `JOINTS_1 / WEIGHTS_1` 8-weight CPU skinning, deformed together with joint animations.
- morph target `POSITION / NORMAL` increments and mesh / node weights and weights animations.
- `KHR_animation_pointer` pointers to `/nodes/{i}/translation|rotation|scale|weights` are mapped to node channels.
- Material / texture pointers, Draco compression and FBX are still not loaded.
- `animation.duration` is optional and can declare a clip longer than the last keyframe; the tail holds the final pose.

OBJ, STL and PLY each have their own entry and return the same `ModelAsset`:

| Format | Entry | Materials & textures | Animation | Notes |
| --- | --- | --- | --- | --- |
| glTF / GLB | `@vislite/renderer3d/gltf` | PBR base color + textures | TRS, morph, 8-weight skinning | Recommended entry |
| OBJ | `@vislite/renderer3d/obj` | Auto-reads same-directory MTL / `map_Kd` | — | No metallic-roughness |
| STL | `@vislite/renderer3d/stl` | Geometry only | — | Binary / ASCII auto-detected, no UVs |
| PLY | `@vislite/renderer3d/ply` | Vertex colors | — | ASCII / binary LE / BE |

```js
import { obj } from "@vislite/renderer3d/obj"
import { stl } from "@vislite/renderer3d/stl"
import { ply } from "@vislite/renderer3d/ply"

const chair = await obj.load("./chair.obj")       // automatically loads MTL / map_Kd from the same directory
const bracket = await stl.load("./bracket.stl")   // binary / ASCII auto-detected
const cloud = await ply.load("./cloud.ply")       // ASCII / binary LE / BE, with vertex colors

renderer.addModel(chair)
renderer.addModel(bracket)
renderer.addModel(cloud)
```

OBJ has no PBR metallic-roughness, STL has no materials or UVs, and PLY field semantics depend on the exporter; missing information is never fabricated — it is kept in `metadata.warnings` or falls back to default materials.

## Architecture & Render Pipeline

The plugin only uses public capabilities of `vislite`: `Matrix4.perspective / lookAt / multiply`, the `Shader` uniform setter, `Buffer`'s `write / divide / dispose`, and the `pixelRatio / prepend / zIndex / context` options of `getWebGLContext`; it does not reference private core paths.

![Plugin and core layering](docs/assets/readme/architecture.webp)

The four loaders `gltf / obj / stl / ply` live in `exports` subpaths and do not enter the bundle unless imported.

A single `render()` flow:

![Render pipeline](docs/assets/readme/render-pipeline.webp)

1. `begin()` clears the scene; `add*()` only writes fields into the primitive list.
2. `render()` computes MVP and lighting, expands geometry and writes into the shared interleaved buffer.
3. Triangles, lines and points are submitted in three segments; scenes without textures have a fixed 3 `drawArrays` calls.

- Triangles: a box's six faces expand into 12 triangles; each surface cell produces 2; meshes and models are submitted by vertex list.
- Lines: polylines, trajectories, axes and ground grids; each adjacent pair of points forms a segment.
- Points: scatter points use `gl.POINTS`, with `size` scaled by `dpr`.

Transparent primitives are batched as well, with `opacity` written into vertex alpha. Textured boxes and meshes go through a separate texture batch: one draw call can only bind one texture, so each textured primitive is drawn separately while untextured primitives still share the merged batch.

Axis tick labels are not generated as textures; they are positioned by a DOM overlay after projection and automatically hidden when occluded by other primitives.

## Compatibility & Limits

- **WebGL 1.0 only**: throws an error at initialization when unsupported, with no Canvas fallback.
- **Draw calls**: a scene without textures has 3 `drawArrays` per frame; each textured primitive adds one.
- **Picking has two tiers**: `hitTest()` uses screen-space triangle intersection, which is fast and suits hover and regular clicks; `raycast()` casts a world ray for exact triangle intersection, which suits oblique views, large triangles and precise intersection points. Both return `vertexIndex` for meshes; `addInstances()` hits additionally return `instanceIndex` and `instanceUserData`. Polylines and points use screen distance in both tiers, with a point hit radius of `size / 2 + 2` logical pixels.
- **CPU skinning**: the model is rebuilt and skinned on the CPU every frame, suitable for documents and small-to-medium models; very large skeletal scenes should use GPU skinning.
- **Textures**: non-power-of-two images are scaled to the nearest power of two to enable `REPEAT` tiling; non-square images are stretched; no mipmaps are generated, and size is limited by the GPU's `MAX_TEXTURE_SIZE`. All six visible faces of a box share one texture.
- **Lighting**: only ambient and main light; there are no point lights or specular highlights, and `ambient` / `intensity` above 1 overexpose. For shadows, enable `setShadow()` for planar projection shadows (0.2.0, projected along the main light onto the ground by bounding box; not a shadow map).
- **Axis text and labels**: tick labels and `addLabel` text are DOM overlays layered above the WebGL canvas and are not included in images exported via `toDataURL()`.
- **Animated models**: the controller updates only the primitives it added each frame and does not take over other primitives added by business code.

## Development & Testing

```bash
npm install
npm run typecheck
npm test
npm run build
```

| Command | Role |
| --- | --- |
| `npm run dev` | Starts the build watcher and opens the docs site `docs/home.html` |
| `npm run typecheck` | `tsc --noEmit` type checking |
| `npm test` | Bundles browser tests into `tests/dist/tests.js` |
| `npm run test:serve` | Bundles and starts a static server; open the test page directly (recommended) |
| `npm run test:watch` | Watches test changes and refreshes the page |
| `npm run docs:vendor` | Syncs docs-site dependencies and generates `docs/assets/js/versions.js` from installed versions |
| `npm run build` | Generates UMD / ESM bundles and minifies them |

Tests live in `tests/*.spec.ts` and run in the browser via `@oipage/testjs`: after `npm test`, open `tests/index.spec.html`, where the panel at the top right shows pass/fail counts in real time. WebGL-related tests use mocked canvas / WebGL contexts and do not depend on a real GPU.

> `npm test` only bundles; it does not judge pass/fail — after changing source, be sure to actually open that page and confirm "0 failures". When adding new GL calls (e.g. `depthMask`, `blendFuncSeparate`), add them to the mock context in `tests/renderer3d.spec.ts`, otherwise rendering-path tests will fail silently en masse.

## Docs & Examples

The docs site is maintained in the repository under `docs/`. For the full site, serve it locally:

```bash
npm run dev
```

| Page | Content |
| --- | --- |
| [Documentation Home](https://oi-contrib.github.io/vislite-plugin-renderer3d/home.html) | Feature overview and navigation |
| [Tutorials](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=tutorials) | From the first scene to models, interaction, skeletal animation and deployment |
| [Layering of Core and Renderer](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=layering) | Why camera, geometry, picking and color are delegated to vislite |
| [Example Gallery](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=examples) | Runnable bars, surfaces, globes, routes and more |
| [API Reference](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=api) | Primitives, camera, lighting, editing and loaders |
| [Model Editor](https://oi-contrib.github.io/vislite-plugin-renderer3d/editor/index.html) | Drag-to-frame, picking, scene import/export |
| [Data Format](https://oi-contrib.github.io/vislite-plugin-renderer3d/index.html?doc=data-format) | Scene JSON structure |

The example runner chooses resources by access origin:

- When accessed via `file://`, `localhost` or `127.0.0.1`, `@vislite/renderer3d` reads `dist/renderer3d.min.js` inside the repository, and `vislite` first reads `node_modules` then falls back to `docs/assets/vendor`; run `npm run build` and `npm run docs:vendor` before the first local debug.
- On other origins (e.g. GitHub Pages and other online HTTP/HTTPS environments), the runner does not request `dist` under repository-relative paths; both `vislite` and `@vislite/renderer3d` load published versions from the jsDelivr CDN.
- There is a single source of truth for versions: `docs/assets/js/versions.js` (shared by the first screen and example pages), generated by `npm run docs:vendor` from the currently installed `vislite` and `@vislite/renderer3d` versions and never hand-written. Each package provides a "new → old" candidate chain; the online runner tries the newest first and falls back to the previous version on 404.

Every example carries editable scene code; after changing source or doc snippets, just refresh the page.

## Version Status

The current version is `0.2.0` and requires `vislite ^2.1.0-alpha.0`. This release has no breaking changes: the data format, method names, parameters and error messages all keep the `0.1.x` semantics, so upgrading only requires syncing the core version. See [CHANGELOG](./CHANGELOG) for each change.

## Related Projects

| Project | Description |
| --- | --- |
| [VISLite](https://github.com/oi-contrib/VISLite) | Rendering core: matrices, shaders, buffers, textures and WebGL context |
| [@vislite/chart](https://github.com/oi-contrib/vislite-plugin-chart) | 2D plugin for common charts |
| [@vislite/canvas](https://github.com/oi-contrib/vislite-plugin-canvas) | Template- and data-driven canvas rendering plugin |

## Contributing

- For bugs or feature requests, please open an [Issue](https://github.com/oi-contrib/vislite-plugin-renderer3d/issues) with a minimal reproduction and your runtime environment.
- Before submitting a PR, run `npm run typecheck`, `npm test` and open `tests/index.spec.html` to confirm all tests pass; when adding primitive fields, update `types/*.d.ts` and the docs accordingly.
- The source is written in TypeScript. Primitive assembly lives in `src/core/vertex-batch.ts`, picking in `src/core/hit.ts`, and the render entry point in `src/Renderer3D.ts`.

## License

[MIT](./LICENSE)

Copyright (c) [zxl20070701](https://zxl20070701.github.io/notebook/home.html) Step By Step
