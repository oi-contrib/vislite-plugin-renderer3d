/* 示例共用的「手绘明暗网格」工具（业务无关）。
 *
 * 为什么需要它：`addGeometry` 只能整块一个颜色，而轿跑、林海、桌面工作站这些示例
 * 是「每个面一个明暗」的手绘质感。这里只做一件事——把面片按面法线与光向压成
 * 一个颜色，实体形状本身（立方体 / 圆柱 / 圆盘）全部取自 vislite/geometry，
 * 示例侧不再自己拼顶点。
 *
 * 用法：
 *   var m = window.createShadedMesh(renderer, [0.42, 0.80, 0.43]);
 *   m.box(0, 0.5, 0, 1, 1, 1, [172, 44, 50]);
 *   m.cyl(0, 0.3, 0, 0.2, 0.6, "z", 20, [24, 27, 34]);
 *   m.quad(a, b, c, d, [36, 58, 80]);       // 放样 / 手写面片
 *   m.flush();                              // 提交成一次 addMesh
 */
(function (global) {
    "use strict";

    // 面片按「颜色 × 明暗系数」压成 css 颜色，裁掉过曝与死黑
    function shadeTone(col, k) {
        k = Math.max(0.05, Math.min(2.2, k));

        return "rgb(" +
            Math.min(255, Math.round(col[0] * k)) + "," +
            Math.min(255, Math.round(col[1] * k)) + "," +
            Math.min(255, Math.round(col[2] * k)) + ")";
    }

    function normalize3(v) {
        var len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;

        return [v[0] / len, v[1] / len, v[2] / len];
    }

    // 把 vislite 的几何从「y 轴为中心」换成目标轴向，再平移到 (x, y, z)
    // axis: "y"（原样）| "x" | "z" | "flat"（xoy 平面 → xoz 平面，给圆盘用）
    function place(geometry, x, y, z, axis) {
        var src = geometry.position;
        var out = new Float32Array(src.length);
        var i, px, py, pz;

        for (i = 0; i < src.length; i += 3) {
            px = src[i];
            py = src[i + 1];
            pz = src[i + 2];

            if (axis === "x") {
                out[i] = py + x;
                out[i + 1] = px + y;
                out[i + 2] = pz + z;
            } else if (axis === "z") {
                out[i] = px + x;
                out[i + 1] = pz + y;
                out[i + 2] = py + z;
            } else if (axis === "flat") {
                out[i] = px + x;
                out[i + 1] = pz + y;
                out[i + 2] = py + z;
            } else {
                out[i] = px + x;
                out[i + 1] = py + y;
                out[i + 2] = pz + z;
            }
        }

        return { position: out, index: geometry.index };
    }

    function createShadedMesh(renderer, light) {
        var L = normalize3(light || [0.42, 0.80, 0.43]);
        var GEOM = global.VISLite && global.VISLite.geometry;

        if (!GEOM) throw new Error("shaded-mesh.js 需要 vislite/geometry 子模块（window.VISLite.geometry）");

        var vertices = [];
        var colors = [];

        // 一个一个三角面压成一个颜色：法线取面法线，明暗用 |N·L|
        function pushTri(a, b, c, str) {
            vertices.push([a[0], a[1], a[2]], [b[0], b[1], b[2]], [c[0], c[1], c[2]]);
            colors.push(str, str, str);
        }

        function shade(a, b, c, col, k) {
            var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
            var wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
            var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
            var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            var dot = Math.abs((nx * L[0] + ny * L[1] + nz * L[2]) / nl);

            return shadeTone(col, (0.46 + 0.78 * dot) * (k == null ? 1 : k));
        }

        function tri(a, b, c, col, k) {
            pushTri(a, b, c, shade(a, b, c, col, k));
        }

        // 四边形整块一个明暗（按 b-a 与 d-a 这组对角线取法线），
        // 免得起伏地面被拆成两个三角后出现斜向接缝
        function quad(a, b, c, d, col, k) {
            var str = shade(a, b, d, col, k);

            pushTri(a, b, c, str);
            pushTri(a, c, d, str);
        }

        // 直接吃 vislite/geometry 的 {position, index}
        function geo(geometry, col, k) {
            var P = geometry.position;
            var I = geometry.index;
            var i, ia, ib, ic;

            for (i = 0; i < I.length; i += 3) {
                ia = I[i] * 3;
                ib = I[i + 1] * 3;
                ic = I[i + 2] * 3;

                tri(
                    [P[ia], P[ia + 1], P[ia + 2]],
                    [P[ib], P[ib + 1], P[ib + 2]],
                    [P[ic], P[ic + 1], P[ic + 2]],
                    col, k
                );
            }
        }

        return {
            quad: quad,
            tri: tri,
            geo: geo,

            box: function (x, y, z, w, h, d, col, k) {
                geo(place(GEOM.box(w, h, d), x, y, z, "y"), col, k);
            },

            // axis = "x" | "y" | "z"
            cyl: function (cx, cy, cz, r, len, axis, seg, col, k) {
                geo(place(GEOM.cylinder(r, r, len, seg), cx, cy, cz, axis), col, k);
            },

            // 水平圆盘（车底投影、灯盘一类）
            disc: function (cx, cy, cz, r, seg, col, k) {
                geo(place(GEOM.ring(0, r, seg), cx, cy, cz, "flat"), col, k);
            },

            // 立在 z 朝向的圆环（轮毂圈、灯圈一类），normal 沿 z
            ring: function (cx, cy, cz, inner, outer, seg, col, k) {
                geo(place(GEOM.ring(inner, outer, seg), cx, cy, cz, "y"), col, k);
            },

            raw: function () {
                return { vertices: vertices, colors: colors };
            },

            flush: function (extra) {
                var mesh = { vertices: vertices, colors: colors };
                var key;

                if (extra) for (key in extra) mesh[key] = extra[key];

                renderer.addMesh(mesh);
            }
        };
    }

    global.createShadedMesh = createShadedMesh;
    global.shadeTone = shadeTone;
})(window);
