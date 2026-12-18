/*
 * 四个完整场景的示例代码。
 *
 * 代码以字符串形式给 playground / demo 运行，内部只依赖
 * window.VISLite.geometry 与 renderer，不引入任何外部模型或贴图。
 */

const COZY = `
var G = window.VISLite.geometry;

// 地板：程序化木纹，避免整块纯色地板显得平
function woodTexture() {
    var c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    var g = c.getContext("2d");
    g.fillStyle = "#a9653f";
    g.fillRect(0, 0, 512, 512);

    for (var y = 0; y < 512; y += 32) {
        g.fillStyle = y % 64 === 0 ? "#b47148" : "#9d5c38";
        g.fillRect(0, y, 512, 30);

        for (var i = 0; i < 6; i++) {
            var yy = y + 4 + i * 4;
            g.strokeStyle = "rgba(70, 34, 20, " + (0.08 + i * 0.016) + ")";
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(0, yy);
            g.bezierCurveTo(150, yy + 3, 330, yy - 2, 512, yy + 1);
            g.stroke();
        }

        g.fillStyle = "rgba(64, 32, 18, .32)";
        g.fillRect(0, y + 30, 512, 2);
    }
    return c;
}

function rugTexture() {
    var c = document.createElement("canvas");
    c.width = 512;
    c.height = 360;
    var g = c.getContext("2d");
    g.fillStyle = "#e7d3b3";
    g.fillRect(0, 0, 512, 360);
    g.strokeStyle = "#b65f44";
    g.lineWidth = 18;
    g.strokeRect(18, 18, 476, 324);
    g.strokeStyle = "#d79a63";
    g.lineWidth = 7;
    g.strokeRect(40, 40, 432, 280);

    for (var x = 84; x < 450; x += 78) {
        for (var y = 86; y < 300; y += 74) {
            g.save();
            g.translate(x, y);
            g.rotate(Math.PI / 4);
            g.strokeStyle = "rgba(150, 79, 58, .55)";
            g.lineWidth = 2;
            g.strokeRect(-17, -17, 34, 34);
            g.restore();
        }
    }
    return c;
}

var wood = woodTexture();
var rug = rugTexture();

// 房间：地板、后墙、左墙，做成剖开的等距小窝
renderer.addGeometry(G.plane(6.4, 5.2, 1, 1), {
    rotation: [-90, 0, 0],
    position: [0, 0, 0],
    texture: wood,
    userData: { name: "木地板" }
});
renderer.addBox({
    x: -3.18, y: 1.75, z: 0,
    width: 0.18, height: 3.5, depth: 5.2,
    color: "#f1e5d1", userData: { name: "左墙" }
});
renderer.addBox({
    x: 0, y: 1.75, z: -2.58,
    width: 6.4, height: 3.5, depth: 0.18,
    color: "#f7ecda", userData: { name: "后墙" }
});
renderer.addBox({
    x: 0, y: 0.07, z: -2.43,
    width: 6.3, height: 0.14, depth: 0.08,
    color: "#d8b892"
});
renderer.addBox({
    x: -3.03, y: 0.07, z: 0,
    width: 0.08, height: 0.14, depth: 5.1,
    color: "#d8b892"
});

// 地毯：铺在沙发和茶几之间
renderer.addGeometry(G.plane(3.55, 2.3, 1, 1), {
    rotation: [-90, 0, 0],
    position: [0.15, 0.012, -0.15],
    texture: rug,
    userData: { name: "地毯" }
});

// 窗：后墙上的夜空 + 木框
renderer.addBox({
    x: 0.45, y: 2.15, z: -2.47,
    width: 1.35, height: 1.5, depth: 0.05,
    color: "#273b55", userData: { name: "窗" }
});
renderer.addBox({ x: 0.45, y: 2.92, z: -2.44, width: 1.5, height: 0.09, depth: 0.12, color: "#b9855b" });
renderer.addBox({ x: 0.45, y: 1.38, z: -2.44, width: 1.5, height: 0.09, depth: 0.12, color: "#b9855b" });
renderer.addBox({ x: -0.29, y: 2.15, z: -2.44, width: 0.09, height: 1.6, depth: 0.12, color: "#b9855b" });
renderer.addBox({ x: 1.19, y: 2.15, z: -2.44, width: 0.09, height: 1.6, depth: 0.12, color: "#b9855b" });
renderer.addBox({ x: 0.45, y: 2.15, z: -2.43, width: 0.06, height: 1.5, depth: 0.08, color: "#b9855b" });
renderer.addBox({ x: 0.45, y: 2.15, z: -2.43, width: 1.35, height: 0.06, depth: 0.08, color: "#b9855b" });

// 挂画
renderer.addBox({ x: -1.6, y: 2.48, z: -2.46, width: 0.78, height: 0.62, depth: 0.06, color: "#bd7c52", userData: { name: "挂画" } });
renderer.addBox({ x: -1.6, y: 2.48, z: -2.41, width: 0.64, height: 0.48, depth: 0.03, color: "#e7d0a4" });
renderer.addBox({ x: 2.55, y: 2.62, z: -2.46, width: 0.48, height: 0.48, depth: 0.06, color: "#8e6b4c", userData: { name: "挂画" } });
renderer.addBox({ x: 2.55, y: 2.62, z: -2.41, width: 0.36, height: 0.36, depth: 0.03, color: "#c5a98a" });

// 厨房一角：下柜、台面、挡水板和吊柜
renderer.addBox({ x: 2.18, y: 0.42, z: -2.2, width: 1.52, height: 0.84, depth: 0.58, color: "#d8cbb4", userData: { name: "橱柜" } });
renderer.addBox({ x: 2.18, y: 0.87, z: -2.18, width: 1.6, height: 0.08, depth: 0.66, color: "#6f7d74", userData: { name: "台面" } });
renderer.addBox({ x: 2.18, y: 1.24, z: -2.46, width: 1.52, height: 0.66, depth: 0.04, color: "#c9d8d5", userData: { name: "挡水板" } });
renderer.addBox({ x: 2.18, y: 2.0, z: -2.42, width: 1.42, height: 0.78, depth: 0.3, color: "#d8cbb4", userData: { name: "吊柜" } });
renderer.addBox({ x: 2.18, y: 2.0, z: -2.25, width: 1.32, height: 0.68, depth: 0.04, color: "#c3b49d" });
renderer.addBox({ x: 2.18, y: 0.58, z: -1.89, width: 1.4, height: 0.52, depth: 0.04, color: "#b9a88f" });
renderer.addBox({ x: 2.18, y: 0.58, z: -1.86, width: 0.56, height: 0.06, depth: 0.04, color: "#7f6d57" });
renderer.addBox({ x: 1.7, y: 0.95, z: -2.05, width: 0.38, height: 0.08, depth: 0.3, color: "#40545a", userData: { name: "水槽" } });
renderer.addGeometry(G.cylinder(0.02, 0.02, 0.4, 8), { position: [1.7, 1.14, -2.16], color: "#8b9a9d" });
renderer.addGeometry(G.tube([[1.7, 1.32, -2.16], [1.7, 1.38, -2.03], [1.7, 1.3, -1.98]], 0.022, 12, 6), { color: "#8b9a9d" });

// 沙发：底座、靠背、扶手、坐垫、抱枕
renderer.addBox({ x: -0.95, y: 0.43, z: -1.6, width: 2.35, height: 0.48, depth: 0.98, color: "#c99745", userData: { name: "沙发" } });
renderer.addBox({ x: -0.95, y: 0.92, z: -1.99, width: 2.35, height: 0.92, depth: 0.22, color: "#b9893d", userData: { name: "沙发" } });
renderer.addBox({ x: -2.11, y: 0.72, z: -1.6, width: 0.24, height: 0.72, depth: 1.02, color: "#ad7d35", userData: { name: "沙发扶手" } });
renderer.addBox({ x: 0.21, y: 0.72, z: -1.6, width: 0.24, height: 0.72, depth: 1.02, color: "#ad7d35", userData: { name: "沙发扶手" } });

for (var sc = 0; sc < 3; sc++) {
    renderer.addBox({
        x: -1.72 + sc * 0.74, y: 0.73, z: -1.5,
        width: 0.66, height: 0.22, depth: 0.78,
        color: "#e0b35a", userData: { name: "坐垫" }
    });
}
renderer.addBox({ x: -1.45, y: 1.03, z: -1.84, width: 0.72, height: 0.52, depth: 0.18, transform: { rotation: [10, 7, -8] }, color: "#d7a64a", userData: { name: "抱枕" } });
renderer.addBox({ x: -0.78, y: 1.03, z: -1.84, width: 0.62, height: 0.48, depth: 0.18, transform: { rotation: [12, -8, 9] }, color: "#cf6f52", userData: { name: "抱枕" } });

for (var lx = 0; lx < 2; lx++) {
    for (var lz = 0; lz < 2; lz++) {
        renderer.addGeometry(G.cylinder(0.045, 0.045, 0.2, 8), {
            position: [-1.92 + lx * 1.94, 0.1, -1.9 + lz * 0.62],
            color: "#6f4b33"
        });
    }
}

// 茶几 + 托盘 + 杯子
renderer.addGeometry(G.cylinder(0.82, 0.82, 0.11, 48), {
    position: [-0.85, 0.53, -0.05], color: "#8a5a3b", userData: { name: "茶几" }
});
for (var ti = 0; ti < 3; ti++) {
    var ta = ti / 3 * Math.PI * 2;
    renderer.addGeometry(G.cylinder(0.055, 0.055, 0.5, 10), {
        position: [-0.85 + Math.cos(ta) * 0.48, 0.29, -0.05 + Math.sin(ta) * 0.48],
        color: "#6f462d"
    });
}
renderer.addGeometry(G.cylinder(0.28, 0.28, 0.045, 32), {
    position: [-0.95, 0.61, -0.1], color: "#d7b98f", userData: { name: "托盘" }
});
renderer.addGeometry(G.cylinder(0.09, 0.08, 0.15, 20), {
    position: [-1.03, 0.69, -0.12], color: "#f0e6d2", userData: { name: "杯子" }
});
renderer.addGeometry(G.cylinder(0.1, 0.1, 0.07, 20), {
    position: [-0.78, 0.675, -0.18], color: "#4d6a57", userData: { name: "杯子" }
});

// 书架：靠左墙，脸朝房间
renderer.addBox({ x: -2.72, y: 1.15, z: -1.18, width: 0.42, height: 2.3, depth: 1.52, color: "#7a4d33", userData: { name: "书架" } });
renderer.addBox({ x: -2.5, y: 1.15, z: -1.18, width: 0.05, height: 2.18, depth: 1.38, color: "#8c5a3b" });
for (var sh = 0; sh < 4; sh++) {
    var sy = 0.35 + sh * 0.56;
    renderer.addBox({ x: -2.47, y: sy, z: -1.18, width: 0.46, height: 0.05, depth: 1.44, color: "#a36a45" });

    for (var bk = 0; bk < 7; bk++) {
        var bh = 0.24 + (bk % 3) * 0.035;
        var bz = -1.76 + bk * 0.15;
        var colors = ["#b85c4b", "#4e7282", "#d2a34e", "#6e7f57", "#8e5d74", "#c47b4d"];
        renderer.addBox({
            x: -2.4, y: sy + 0.03 + bh / 2, z: bz,
            width: 0.18, height: bh, depth: 0.1,
            color: colors[(bk + sh) % colors.length],
            userData: { name: "书" }
        });
    }
}

// 落地灯：灯罩、灯杆、底座和一盏暖光
renderer.addGeometry(G.cylinder(0.33, 0.38, 0.06, 32), {
    position: [2.08, 0.03, -1.72], color: "#59483c", userData: { name: "落地灯" }
});
renderer.addGeometry(G.cylinder(0.035, 0.035, 1.42, 12), {
    position: [2.08, 0.77, -1.72], color: "#8c745e"
});
renderer.addGeometry(G.cylinder(0.19, 0.38, 0.42, 32), {
    position: [2.08, 1.55, -1.72], color: "#e2b36b", userData: { name: "落地灯" }
});
renderer.addGeometry(G.sphere(0.09, 18, 12), {
    position: [2.08, 1.47, -1.72], color: "#fff0c8"
});
renderer.addGeometry(G.plane(1.2, 1.2, 1, 1), {
    rotation: [-90, 0, 0],
    position: [2.08, 0.014, -1.72],
    texture: (function () {
        var c = document.createElement("canvas");
        c.width = c.height = 256;
        var g = c.getContext("2d");
        var grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
        grad.addColorStop(0, "rgba(255, 214, 142, .78)");
        grad.addColorStop(0.45, "rgba(255, 196, 116, .26)");
        grad.addColorStop(1, "rgba(255, 190, 110, 0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 256);
        return c;
    })()
});

// 绿植：陶盆 + 三根茎 + 叶片
renderer.addGeometry(G.cylinder(0.3, 0.24, 0.38, 24), {
    position: [2.35, 0.19, -0.05], color: "#b96e4f", userData: { name: "绿植" }
});
for (var pi = 0; pi < 3; pi++) {
    var pa = pi / 3 * Math.PI * 2;
    var px = 2.35 + Math.cos(pa) * 0.11;
    var pz = -0.05 + Math.sin(pa) * 0.11;
    renderer.addGeometry(G.cylinder(0.025, 0.03, 0.7 + pi * 0.1, 8), {
        position: [px, 0.7, pz], color: "#4f6d42"
    });
    for (var li = 0; li < 3; li++) {
        renderer.addGeometry(G.sphere(0.22, 12, 8), {
            position: [px + Math.cos(pa + li * 2.1) * 0.18, 1.02 + li * 0.1, pz + Math.sin(pa + li * 2.1) * 0.18],
            rotation: [20, 0, pa * 180 / Math.PI],
            scale: [0.7, 0.12, 1.25],
            color: li % 2 ? "#5d8050" : "#43643c",
            userData: { name: "绿植" }
        });
    }
}

// 小边几和书
renderer.addBox({ x: 2.28, y: 0.38, z: 0.62, width: 0.62, height: 0.06, depth: 0.62, color: "#8c5a3b" });
for (var li2 = 0; li2 < 4; li2++) {
    renderer.addGeometry(G.cylinder(0.035, 0.035, 0.37, 8), {
        position: [2.02 + (li2 % 2) * 0.52, 0.19, 0.36 + Math.floor(li2 / 2) * 0.52],
        color: "#6f462d"
    });
}
renderer.addBox({ x: 2.28, y: 0.45, z: 0.62, width: 0.34, height: 0.05, depth: 0.26, transform: { rotation: [0, 12, 0] }, color: "#d4a65f", userData: { name: "书" } });

// 暖光、软阴影、自动取景：小窝的木质和布艺都靠光拉开层次
renderer.setLight({ ambient: 0.82, intensity: 1.02, color: [1, 0.92, 0.8], direction: [0.42, 0.86, 0.32] });
renderer.setShadow({ opacity: 0.14, plane: 0.016 });
renderer.setHighlight({ hover: { amount: 0.16 }, select: { amount: 0.22, grow: 0.01 } });
renderer.fitView(1.12);
`;

const ROBOT = `
var G = window.VISLite.geometry;

var body = [];

function addPart(target, geo, options) {
    renderer.addGeometry(geo, options);
    target.push(renderer.lastPrimitive);
    return renderer.lastPrimitive;
}

function addBoxPart(target, options) {
    renderer.addBox(options);
    target.push(renderer.lastPrimitive);
    return renderer.lastPrimitive;
}

// 脚、腿、髋
renderer.addGeometry(G.cylinder(1.12, 1.2, 0.12, 48), { position: [0, -0.07, 0], color: "#1b2733", userData: { name: "展示台" } });
renderer.addGeometry(G.torus(1.02, 0.02, 8, 48), { position: [0, 0.005, 0], rotation: [90, 0, 0], color: "#3c5264", userData: { name: "展示台边" } });
addBoxPart(body, { x: -0.22, y: 0.1, z: 0.08, width: 0.3, height: 0.16, depth: 0.46, color: "#e8a51e", userData: { name: "左脚" } });
addBoxPart(body, { x: 0.22, y: 0.1, z: 0.08, width: 0.3, height: 0.16, depth: 0.46, color: "#e8a51e", userData: { name: "右脚" } });
addPart(body, G.capsule(0.16, 0.7, 8, 16), { position: [-0.22, 0.55, 0], color: "#f4f1e8", userData: { name: "左腿" } });
addPart(body, G.capsule(0.16, 0.7, 8, 16), { position: [0.22, 0.55, 0], color: "#f4f1e8", userData: { name: "右腿" } });
addBoxPart(body, { x: 0, y: 0.94, z: 0, width: 0.58, height: 0.22, depth: 0.42, color: "#e8a51e", userData: { name: "髋部" } });

// 躯干、胸甲、核心
addPart(body, G.capsule(0.43, 1.05, 10, 24), { position: [0, 1.34, 0], color: "#f4f1e8", userData: { name: "躯干" } });
addPart(body, G.cylinder(0.25, 0.28, 0.09, 24), { position: [0, 1.63, 0], color: "#f2b52c", userData: { name: "领口" } });
addPart(body, G.sphere(0.1, 18, 12), { position: [0, 1.27, 0.42], color: "#ffd775", userData: { name: "能量核心" } });

// 肩关节留在躯干上，手臂各自有一根以肩为枢轴的分组
addPart(body, G.sphere(0.17, 18, 12), { position: [-0.5, 1.48, 0], color: "#e8a51e", userData: { name: "左肩" } });
addPart(body, G.sphere(0.17, 18, 12), { position: [0.5, 1.48, 0], color: "#e8a51e", userData: { name: "右肩" } });

var leftArm = renderer.addGroup({ position: [-0.5, 1.48, 0] });
leftArm.addGeometry(G.capsule(0.13, 0.74, 8, 16), {
    position: [-0.12, -0.34, 0], rotation: [0, 0, -12],
    color: "#f4f1e8", userData: { name: "左臂" }
});
leftArm.addGeometry(G.sphere(0.15, 18, 12), {
    position: [-0.24, -0.71, 0.02], color: "#e8a51e", userData: { name: "左手" }
});

var rightArm = renderer.addGroup({ position: [0.5, 1.48, 0] });
rightArm.addGeometry(G.capsule(0.13, 0.74, 8, 16), {
    position: [0.12, -0.34, 0], rotation: [0, 0, 12],
    color: "#f4f1e8", userData: { name: "右臂" }
});
rightArm.addGeometry(G.sphere(0.15, 18, 12), {
    position: [0.24, -0.71, 0.02], color: "#e8a51e", userData: { name: "右手" }
});

// 脖子固定，头单独一组，以脖子为枢轴跟随鼠标
addPart(body, G.cylinder(0.16, 0.18, 0.16, 16), { position: [0, 1.85, 0], color: "#4b4b50", userData: { name: "脖子" } });

var head = renderer.addGroup({ position: [0, 1.93, 0] });
head.addGeometry(G.sphere(0.42, 26, 18), { position: [0, 0.21, 0], color: "#f7f4eb", userData: { name: "头部" } });
head.addGeometry(G.box(0.55, 0.24, 0.12), { position: [0, 0.22, 0.39], color: "#22252d", userData: { name: "面罩" } });
head.addGeometry(G.sphere(0.07, 14, 10), { position: [-0.14, 0.23, 0.49], color: "#ffc44d", userData: { name: "左眼" } });
head.addGeometry(G.sphere(0.07, 14, 10), { position: [0.14, 0.23, 0.49], color: "#ffc44d", userData: { name: "右眼" } });
head.addGeometry(G.cylinder(0.1, 0.1, 0.08, 16), { position: [-0.43, 0.21, 0], rotation: [0, 0, 90], color: "#e8a51e", userData: { name: "左耳" } });
head.addGeometry(G.cylinder(0.1, 0.1, 0.08, 16), { position: [0.43, 0.21, 0], rotation: [0, 0, 90], color: "#e8a51e", userData: { name: "右耳" } });
head.addGeometry(G.cylinder(0.025, 0.03, 0.32, 8), { position: [0, 0.73, 0], color: "#6b6b72", userData: { name: "天线" } });
head.addGeometry(G.sphere(0.075, 14, 10), { position: [0, 0.91, 0], color: "#ffc44d", userData: { name: "信号灯" } });

// 鼠标控制：头部追指针，点击挥手；离开画面回到中立位
var stage = renderer.el;
var headTarget = [0, 0];
var headNow = [0, 0];
var wave = 0;
var last = performance.now();
var baseYaw = renderer.camera ? renderer.camera.beta || 0 : 0;
var basePitch = renderer.camera ? -(renderer.camera.alpha || 0) : 0;
var raf = 0;

function onMove(event) {
    var rect = stage.getBoundingClientRect();
    headTarget[0] = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    headTarget[1] = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
}
function onLeave() {
    headTarget[0] = 0;
    headTarget[1] = 0;
}
function onTap(event) {
    var rect = stage.getBoundingClientRect();
    var hit = renderer.hitTest(event.clientX - rect.left, event.clientY - rect.top);
    if (hit && hit.primitive && hit.primitive.userData && hit.primitive.userData.name === "右手") {
        wave = 1.6;
    }
}

stage.addEventListener("pointermove", onMove);
stage.addEventListener("pointerleave", onLeave);
stage.addEventListener("pointerup", onTap);

var hud = document.createElement("div");
hud.style.cssText = "position:absolute;left:16px;bottom:16px;z-index:5;padding:6px 10px;border-radius:8px;background:rgba(8,22,28,.72);color:#fff4cf;font:600 12px/1.3 system-ui,sans-serif;letter-spacing:.03em;pointer-events:none;";
hud.textContent = "移动鼠标：头部跟随 · 点右手：挥手";
stage.appendChild(hud);

function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    var t = now / 1000;

    headNow[0] += (headTarget[0] - headNow[0]) * 0.12;
    headNow[1] += (headTarget[1] - headNow[1]) * 0.12;
    head.setRotation([basePitch + headNow[1] * 10, baseYaw + headNow[0] * 20, headNow[0] * 3]);

    if (wave > 0) {
        wave = Math.max(0, wave - dt);
        rightArm.setRotation([0, 0, 138 + Math.sin(t * 12) * 16]);
    } else {
        rightArm.setRotation([0, 0, Math.sin(t * 1.5) * 2.2]);
    }
    leftArm.setRotation([0, 0, Math.sin(t * 1.3 + 0.9) * 2.2]);

    renderer.render();
    raf = window.requestAnimationFrame(frame);
}
raf = window.requestAnimationFrame(frame);

window.__renderer3dSceneStop = function () {
    window.cancelAnimationFrame(raf);
    stage.removeEventListener("pointermove", onMove);
    stage.removeEventListener("pointerleave", onLeave);
    stage.removeEventListener("pointerup", onTap);
    if (hud && hud.parentNode) hud.parentNode.removeChild(hud);
    renderer.clearLabels();
    window.__renderer3dSceneStop = null;
};

renderer.setLight({ ambient: 0.45, intensity: 0.95, color: [1, 0.97, 0.9], direction: [0.35, 0.9, 0.45] });
renderer.setShadow({ opacity: 0.2, plane: 0 });
renderer.setFog({ color: "#0c2730", near: 8, far: 20 });
renderer.setHighlight({ hover: { amount: 0.12 }, select: { color: "#ffd166", amount: 0.24, grow: 0.015 } });
renderer.fitView(1.15);
`;

const VOXEL = `
var G = window.VISLite.geometry;

// 体素小岛：先造高度图，再用 addInstances 一次铺完整座岛
var N = 9;
var stage = renderer.el;
var heights = [];
var blocks = [];
var grass = {}, dirt = {}, stone = {};

function hash(x, z) {
    var v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return v - Math.floor(v);
}

for (var gx = -4; gx <= 4; gx++) {
    for (var gz = -4; gz <= 4; gz++) {
        var d = Math.sqrt(gx * gx + gz * gz);
        if (d > 4.5 || (d > 3.9 && hash(gx, gz) > 0.76)) continue;

        var h = 1 + Math.floor(hash(gx + 11, gz + 7) * 1.7);
        if (d < 1.5) h += 1;
        heights[gx + "," + gz] = h;

        for (var y = 0; y < h; y++) {
            var color = y === h - 1 ? "#63b44b" : (y === h - 2 ? "#9a6a3f" : "#737d83");
            var bucket = y === h - 1 ? grass : (y === h - 2 ? dirt : stone);
            if (!bucket[color]) bucket[color] = [];
            bucket[color].push({
                position: [gx, y + 0.5, gz],
                scale: [0.98, 0.98, 0.98],
                color: color,
                userData: { name: y === h - 1 ? "草地" : "泥土", gx: gx, gz: gz }
            });
        }
    }
}

function addBlockSet(geometry, map, name) {
    for (var color in map) {
        renderer.addInstances(geometry, map[color], {
            seriesIndex: 0,
            userData: { name: name }
        });
    }
}

addBlockSet(G.box(1, 1, 1), grass, "草地");
addBlockSet(G.box(1, 1, 1), dirt, "泥土");
addBlockSet(G.box(1, 1, 1), stone, "岩石");

// 水面：半透明，让岛脚有一圈浅滩
renderer.addBox({ x: 0, y: -0.18, z: 0, width: 18, height: 0.08, depth: 18, color: "#2c9ec4", opacity: 0.72, userData: { name: "海面" } });
renderer.addGeometry(G.plane(18, 18, 1, 1), {
    rotation: [-90, 0, 0],
    position: [0, -0.12, 0],
    color: "#75d4e2",
    opacity: 0.28,
    userData: { name: "浅滩" }
});

// 树：树干 + 三层方块树冠，避开中央活动区
var treeCells = {};
var treeSpots = [[-3, -1], [-2, 2], [2, -2], [3, 1], [-1, 3], [1, 3]];
for (var ti = 0; ti < treeSpots.length; ti++) {
    var tx = treeSpots[ti][0];
    var tz = treeSpots[ti][1];
    if (heights[tx + "," + tz] == null) continue;
    treeCells[tx + "," + tz] = true;

    var ty = heights[tx + "," + tz];
    renderer.addBox({ x: tx, y: ty + 0.55, z: tz, width: 0.24, height: 1.1, depth: 0.24, color: "#6b482c", userData: { name: "树干" } });
    for (var ly = 0; ly < 3; ly++) {
        renderer.addBox({
            x: tx, y: ty + 1.15 + ly * 0.32, z: tz,
            width: 0.9 - ly * 0.2, height: 0.32, depth: 0.9 - ly * 0.2,
            color: ly === 2 ? "#7dca57" : "#4e9b42",
            userData: { name: "树冠" }
        });
    }
}

// 金币：圆柱片立起来，绕 y 轴旋转
var coins = [];
var coinSpots = [[-2, -1], [0, -2], [2, -1], [-2, 1], [2, 1], [0, 2], [-1, 0]];
for (var ci = 0; ci < coinSpots.length; ci++) {
    var cx = coinSpots[ci][0];
    var cz = coinSpots[ci][1];
    if (heights[cx + "," + cz] == null) continue;

    var cy = heights[cx + "," + cz] + 0.62;
    renderer.addGeometry(G.cylinder(0.17, 0.17, 0.06, 20), {
        position: [cx, cy, cz],
        rotation: [90, 0, 0],
        color: "#ffd15c",
        userData: { name: "金币" }
    });
    coins.push({ primitive: renderer.lastPrimitive, x: cx, z: cz, y: cy, taken: false });
}

// 主角：方块小人，脚底贴着地面
var player = { x: 0.2, z: 0.6, y: 1.0, vy: 0, onGround: true, facing: 0 };
var playerParts = [];

function playerPart(width, height, depth, dx, dy, dz, color, name) {
    renderer.addBox({
        x: player.x + dx, y: dy, z: player.z + dz,
        width: width, height: height, depth: depth,
        color: color, userData: { name: name }
    });
    playerParts.push({ primitive: renderer.lastPrimitive, dx: dx, dy: dy, dz: dz });
    return renderer.lastPrimitive;
}

playerPart(0.46, 0.58, 0.36, 0, 0.95, 0, "#49b7d8", "小岛居民");
playerPart(0.36, 0.34, 0.32, 0, 1.4, 0, "#f4d6a2", "小岛居民");
playerPart(0.5, 0.11, 0.36, 0, 1.53, 0.02, "#e05a4f", "围巾");
playerPart(0.15, 0.32, 0.17, -0.13, 0.62, 0.02, "#38536d", "左腿");
playerPart(0.15, 0.32, 0.17, 0.13, 0.62, 0.02, "#38536d", "右腿");
playerPart(0.14, 0.34, 0.15, -0.31, 1.02, 0, "#49b7d8", "左臂");
playerPart(0.14, 0.34, 0.15, 0.31, 1.02, 0, "#49b7d8", "右臂");
playerPart(0.13, 0.12, 0.14, -0.13, 0.44, 0.01, "#26323d", "左鞋");
playerPart(0.13, 0.12, 0.14, 0.13, 0.44, 0.01, "#26323d", "右鞋");

function groundAt(x, z) {
    var gx = Math.round(x);
    var gz = Math.round(z);
    var h = heights[gx + "," + gz];
    return h == null ? 0.45 : h;
}

function updatePlayer(dt, now) {
    player.y += player.vy;
    player.vy -= 9.2 * dt;

    var ground = groundAt(player.x, player.z) + 0.02;
    if (player.y <= ground) {
        player.y = ground;
        player.vy = 0;
        player.onGround = true;
    }

    for (var i = 0; i < playerParts.length; i++) {
        var part = playerParts[i];
        renderer.update(part.primitive, {
            x: player.x + part.dx,
            y: player.y + part.dy,
            z: player.z + part.dz
        });
    }
}

var keys = {};
function onKeyDown(event) {
    if (event.key === " " || event.key.indexOf("Arrow") === 0) event.preventDefault();
    keys[event.key] = true;
}
function onKeyUp(event) {
    keys[event.key] = false;
}
window.addEventListener("keydown", onKeyDown);
window.addEventListener("keyup", onKeyUp);

var score = 0;
var hud = document.createElement("div");
hud.style.cssText = "position:absolute;left:16px;top:14px;z-index:5;padding:6px 10px;border-radius:8px;background:rgba(9,28,33,.72);color:#fff4cf;font:600 13px/1.2 system-ui,sans-serif;letter-spacing:.04em;pointer-events:none;";
stage.appendChild(hud);
function drawScore() {
    hud.textContent = "金币 " + score + " / " + coins.length;
}

var last = performance.now();
var raf = 0;
var coinTime = 0;
function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    coinTime += dt;

    var speed = 2.2;
    var dx = 0, dz = 0;
    if (keys.a || keys.ArrowLeft) dx -= 1;
    if (keys.d || keys.ArrowRight) dx += 1;
    if (keys.w || keys.ArrowUp) dz -= 1;
    if (keys.s || keys.ArrowDown) dz += 1;

    if (dx || dz) {
        var len = Math.sqrt(dx * dx + dz * dz);
        dx /= len; dz /= len;
        var nx = player.x + dx * speed * dt;
        var nz = player.z + dz * speed * dt;
        var cell = Math.round(nx) + "," + Math.round(nz);
        if (heights[cell] != null && !treeCells[cell] && Math.sqrt(nx * nx + nz * nz) < 4.7) {
            player.x = nx;
            player.z = nz;
        }
        player.facing = Math.atan2(dx, dz) * 180 / Math.PI;
    }

    if (keys[" "] && player.onGround) {
        player.vy = 4.6;
        player.onGround = false;
    }

    updatePlayer(dt, now);

    // 金币上下浮动，碰到就收起
    for (var i = 0; i < coins.length; i++) {
        var coin = coins[i];
        if (coin.taken) continue;
        renderer.update(coin.primitive, {
            transform: {
                position: [coin.x, coin.y + Math.sin(coinTime * 3 + i) * 0.09, coin.z],
                rotation: [90, coinTime * 110 + i * 30, 0],
                scale: 1
            }
        });

        if (Math.abs(player.x - coin.x) < 0.48 && Math.abs(player.z - coin.z) < 0.48) {
            coin.taken = true;
            score++;
            renderer.remove(coin.primitive);
            drawScore();
        }
    }

    renderer.camera.center = [player.x * 0.16, 1.25, player.z * 0.16];
    renderer.render();
    raf = window.requestAnimationFrame(frame);
}

drawScore();
raf = window.requestAnimationFrame(frame);

window.__renderer3dSceneStop = function () {
    window.cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    if (hud && hud.parentNode) hud.parentNode.removeChild(hud);
    renderer.clearLabels();
    window.__renderer3dSceneStop = null;
};

renderer.setLight({ ambient: 0.74, intensity: 0.98, color: [1, 0.98, 0.9], direction: [0.4, 0.9, 0.3] });
renderer.setShadow({ opacity: 0.18, plane: 0.02 });
renderer.setFog({ color: "#8ed8e6", near: 12, far: 26 });
renderer.setHighlight({ hover: { amount: 0.14, grow: 0.02 }, select: { amount: 0.22, grow: 0.03 } });
`;

const FISH = `
var G = window.VISLite.geometry;

var raf = 0;
var start = performance.now();
var stage = renderer.el;
var targetLean = 0;
var lean = 0;

function onMove(event) {
    var rect = stage.getBoundingClientRect();
    targetLean = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 0.45;
}
function onLeave() { targetLean = 0; }
stage.addEventListener("pointermove", onMove);
stage.addEventListener("pointerleave", onLeave);

// 大鱼：身体、肚子、尾巴、鱼鳍、眼睛。几何放在原点，动画全靠 transform，避免烘焙后的坐标被二次变换。
var body = renderer.addGeometry(G.sphere(1, 32, 20), {
    color: "#e97838", userData: { name: "大鱼" }
}).lastPrimitive;
var belly = renderer.addGeometry(G.sphere(1, 28, 16), {
    color: "#f8dfb5", userData: { name: "大鱼" }
}).lastPrimitive;
var tail = renderer.addGeometry(G.cone(0.55, 0.95, 18), {
    color: "#ef8d52", userData: { name: "尾鳍" }
}).lastPrimitive;
var eye = renderer.addGeometry(G.sphere(0.075, 14, 10), {
    color: "#1e2028", userData: { name: "鱼眼" }
}).lastPrimitive;
var eye2 = renderer.addGeometry(G.sphere(0.075, 14, 10), {
    color: "#1e2028", userData: { name: "鱼眼" }
}).lastPrimitive;

// 小鱼群：每条鱼只有身体和尾巴，沿不同半径洄游
var school = [];
for (var i = 0; i < 9; i++) {
    var bodyFish = renderer.addGeometry(G.sphere(0.22, 16, 10), {
        color: i % 3 ? "#c9d7d8" : "#e9a15e",
        opacity: 0.88, userData: { name: "小鱼" }
    }).lastPrimitive;
    var tailFish = renderer.addGeometry(G.cone(0.18, 0.34, 12), {
        color: i % 3 ? "#b5c8cb" : "#df8b4e", opacity: 0.82, userData: { name: "小鱼" }
    }).lastPrimitive;
    school.push({
        body: bodyFish,
        tail: tailFish,
        angle: i / 9 * Math.PI * 2,
        radius: 3.0 + (i % 3) * 0.5,
        y: -0.35 + (i % 4) * 0.26
    });
}

// 气泡：散点上升，给水下一点运动
var bubbles = [];
for (var b = 0; b < 36; b++) {
    var bx = -3 + Math.random() * 6;
    var by = -1 + Math.random() * 3.6;
    var bz = -1.6 + Math.random() * 3.2;
    renderer.addPoint({ x: bx, y: by, z: bz, size: 2 + Math.random() * 4, color: "rgba(190, 245, 255, .72)" });
    bubbles.push({ primitive: renderer.lastPrimitive, x: bx, y: by, z: bz, speed: 0.18 + Math.random() * 0.28 });
}

// 海底剪影
for (var c = 0; c < 7; c++) {
    renderer.addGeometry(G.cone(0.35 + c * 0.04, 1.2 + (c % 3) * 0.35, 6), {
        position: [-3 + c * 1.0, -1.35, -1.4 + (c % 2) * 0.7],
        color: c % 3 ? "#1b5b64" : "#2b7b73",
        opacity: 0.55,
        userData: { name: "珊瑚" }
    });
}

// 深水背景：一块低饱和的蓝绿幕布，把鱼从黑底里托出来
renderer.addGeometry(G.plane(40, 24, 1, 1), {
    position: [0, 0.2, -6],
    color: "#0a3b48",
    userData: { name: "深水" }
});

function frame(now) {
    var t = (now - start) / 1000;
    lean += (targetLean - lean) * 0.08;

    var px = Math.sin(t * 0.42) * 0.55;
    var py = Math.sin(t * 0.9) * 0.18;
    var pz = Math.sin(t * 0.55) * 0.2;

    renderer.update(body, { transform: { position: [px, py, pz], rotation: [0, 0, -lean * 35], scale: [1.28, 0.56, 0.4] } });
    renderer.update(belly, { transform: { position: [px - 0.08, py - 0.3, pz], rotation: [0, 0, -lean * 35], scale: [0.78, 0.24, 0.3] } });
    renderer.update(tail, { transform: { position: [px - 1.38, py, pz], rotation: [0, Math.sin(t * 5.4) * 32, -90], scale: [0.55, 1, 0.22] } });
    renderer.update(eye, { transform: { position: [px + 0.88, py + 0.08, pz + 0.33], rotation: [0, 0, 0], scale: 1 } });
    renderer.update(eye2, { transform: { position: [px + 0.88, py + 0.08, pz - 0.33], rotation: [0, 0, 0], scale: 1 } });

    for (var i = 0; i < school.length; i++) {
        var f = school[i];
        var a = f.angle + t * (0.28 + i * 0.008);
        var sx = Math.cos(a) * f.radius;
        var sz = Math.sin(a) * f.radius * 0.4 - 1.6;
        var sy = f.y + Math.sin(t * 1.5 + i) * 0.1;
        var yaw = -a * 180 / Math.PI;
        renderer.update(f.body, { transform: { position: [sx, sy, sz], rotation: [0, yaw, 0], scale: [1.15, 0.45, 0.32] } });
        renderer.update(f.tail, { transform: { position: [sx - Math.cos(a) * 0.3, sy, sz - Math.sin(a) * 0.3], rotation: [0, yaw, -90], scale: [0.5, 0.9, 0.18] } });
    }

    for (var j = 0; j < bubbles.length; j++) {
        var bb = bubbles[j];
        bb.y += bb.speed * 0.016;
        if (bb.y > 2.8) bb.y = -1.2;
        renderer.update(bb.primitive, { x: bb.x, y: bb.y, z: bb.z });
    }

    renderer.render();
    raf = window.requestAnimationFrame(frame);
}
raf = window.requestAnimationFrame(frame);

window.__renderer3dSceneStop = function () {
    window.cancelAnimationFrame(raf);
    stage.removeEventListener("pointermove", onMove);
    stage.removeEventListener("pointerleave", onLeave);
    window.__renderer3dSceneStop = null;
};

renderer.setLight({ ambient: 0.76, intensity: 0.96, color: [1, 0.93, 0.82], direction: [-0.2, 0.95, 0.3] });
renderer.setFog({ color: "#0a4350", near: 8, far: 24 });
renderer.setShadow({ opacity: 0.1, plane: -1.1 });
renderer.setHighlight({ hover: { amount: 0.18 }, select: { color: "#ffd166", amount: 0.25, grow: 0.015 } });
`;

export const SCENES = {
    cozyLoft: {
        title: "暖光小窝",
        meta: "等距剖开的小客厅：沙发、书架、落地灯、地毯与绿植，家具级悬停",
        category: "场景",
        camera: {
            center: [0, 1.35, 0],
            alpha: 30,
            beta: 38,
            distanceMultiplier: 1.18,
            projection: "orthographic",
            orthoSize: 4.2
        },
        highlight: { hover: { amount: 0.16 }, select: { amount: 0.22, grow: 0.01 } },
        code: COZY
    },
    companionBot: {
        title: "伙伴机器人",
        meta: "白色机甲与黄色关节，头部跟随指针，点右手挥手；肩、头用分组枢轴驱动",
        category: "场景",
        camera: {
            center: [0, 1.35, 0],
            alpha: 11,
            beta: 20,
            distanceMultiplier: 1.0
        },
        highlight: { hover: { amount: 0.12 }, select: { color: "#ffd166", amount: 0.24, grow: 0.015 } },
        code: ROBOT
    },
    voxelQuest: {
        title: "体素小岛",
        meta: "可玩的等距小岛：WASD 移动、空格跳跃、吃金币计分，纯方块拼装",
        category: "场景",
        camera: {
            center: [0, 1.3, 0],
            alpha: 34,
            beta: 42,
            distanceMultiplier: 1.35,
            projection: "orthographic",
            orthoSize: 7.2
        },
        highlight: { hover: { amount: 0.14, grow: 0.02 }, select: { amount: 0.22, grow: 0.03 } },
        code: VOXEL
    },
    driftingFish: {
        title: "深水游鱼",
        meta: "程序化鱼身与摆尾，鱼群沿曲线洄游，气泡与水下雾",
        category: "场景",
        camera: {
            center: [0, 0.1, 0],
            alpha: 6,
            beta: 18,
            distanceMultiplier: 0.82
        },
        highlight: { hover: { amount: 0.18 }, select: { color: "#ffd166", amount: 0.25, grow: 0.015 } },
        code: FISH
    }
};
