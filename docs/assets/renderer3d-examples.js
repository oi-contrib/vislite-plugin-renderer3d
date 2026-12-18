/* 示例数据：demo 页与 playground 共用。由 scripts/examples-bundle.mjs 生成，请改 docs/assets/js/data/examples.js。 */
(function () {
    var EXAMPLES = {
    "cozyLoft": {
        "title": "暖光小窝",
        "meta": "等距剖开的小客厅：沙发、书架、落地灯、地毯与绿植，家具级悬停",
        "category": "场景",
        "camera": {
            "center": [
                0,
                1.35,
                0
            ],
            "alpha": 30,
            "beta": 38,
            "distanceMultiplier": 1.18,
            "projection": "orthographic",
            "orthoSize": 4.2
        },
        "highlight": {
            "hover": {
                "amount": 0.16
            },
            "select": {
                "amount": 0.22,
                "grow": 0.01
            }
        },
        "code": "\nvar G = window.VISLite.geometry;\n\n// 地板：程序化木纹，避免整块纯色地板显得平\nfunction woodTexture() {\n    var c = document.createElement(\"canvas\");\n    c.width = 512;\n    c.height = 512;\n    var g = c.getContext(\"2d\");\n    g.fillStyle = \"#a9653f\";\n    g.fillRect(0, 0, 512, 512);\n\n    for (var y = 0; y < 512; y += 32) {\n        g.fillStyle = y % 64 === 0 ? \"#b47148\" : \"#9d5c38\";\n        g.fillRect(0, y, 512, 30);\n\n        for (var i = 0; i < 6; i++) {\n            var yy = y + 4 + i * 4;\n            g.strokeStyle = \"rgba(70, 34, 20, \" + (0.08 + i * 0.016) + \")\";\n            g.lineWidth = 1;\n            g.beginPath();\n            g.moveTo(0, yy);\n            g.bezierCurveTo(150, yy + 3, 330, yy - 2, 512, yy + 1);\n            g.stroke();\n        }\n\n        g.fillStyle = \"rgba(64, 32, 18, .32)\";\n        g.fillRect(0, y + 30, 512, 2);\n    }\n    return c;\n}\n\nfunction rugTexture() {\n    var c = document.createElement(\"canvas\");\n    c.width = 512;\n    c.height = 360;\n    var g = c.getContext(\"2d\");\n    g.fillStyle = \"#e7d3b3\";\n    g.fillRect(0, 0, 512, 360);\n    g.strokeStyle = \"#b65f44\";\n    g.lineWidth = 18;\n    g.strokeRect(18, 18, 476, 324);\n    g.strokeStyle = \"#d79a63\";\n    g.lineWidth = 7;\n    g.strokeRect(40, 40, 432, 280);\n\n    for (var x = 84; x < 450; x += 78) {\n        for (var y = 86; y < 300; y += 74) {\n            g.save();\n            g.translate(x, y);\n            g.rotate(Math.PI / 4);\n            g.strokeStyle = \"rgba(150, 79, 58, .55)\";\n            g.lineWidth = 2;\n            g.strokeRect(-17, -17, 34, 34);\n            g.restore();\n        }\n    }\n    return c;\n}\n\nvar wood = woodTexture();\nvar rug = rugTexture();\n\n// 房间：地板、后墙、左墙，做成剖开的等距小窝\nrenderer.addGeometry(G.plane(6.4, 5.2, 1, 1), {\n    rotation: [-90, 0, 0],\n    position: [0, 0, 0],\n    texture: wood,\n    userData: { name: \"木地板\" }\n});\nrenderer.addBox({\n    x: -3.18, y: 1.75, z: 0,\n    width: 0.18, height: 3.5, depth: 5.2,\n    color: \"#f1e5d1\", userData: { name: \"左墙\" }\n});\nrenderer.addBox({\n    x: 0, y: 1.75, z: -2.58,\n    width: 6.4, height: 3.5, depth: 0.18,\n    color: \"#f7ecda\", userData: { name: \"后墙\" }\n});\nrenderer.addBox({\n    x: 0, y: 0.07, z: -2.43,\n    width: 6.3, height: 0.14, depth: 0.08,\n    color: \"#d8b892\"\n});\nrenderer.addBox({\n    x: -3.03, y: 0.07, z: 0,\n    width: 0.08, height: 0.14, depth: 5.1,\n    color: \"#d8b892\"\n});\n\n// 地毯：铺在沙发和茶几之间\nrenderer.addGeometry(G.plane(3.55, 2.3, 1, 1), {\n    rotation: [-90, 0, 0],\n    position: [0.15, 0.012, -0.15],\n    texture: rug,\n    userData: { name: \"地毯\" }\n});\n\n// 窗：后墙上的夜空 + 木框\nrenderer.addBox({\n    x: 0.45, y: 2.15, z: -2.47,\n    width: 1.35, height: 1.5, depth: 0.05,\n    color: \"#273b55\", userData: { name: \"窗\" }\n});\nrenderer.addBox({ x: 0.45, y: 2.92, z: -2.44, width: 1.5, height: 0.09, depth: 0.12, color: \"#b9855b\" });\nrenderer.addBox({ x: 0.45, y: 1.38, z: -2.44, width: 1.5, height: 0.09, depth: 0.12, color: \"#b9855b\" });\nrenderer.addBox({ x: -0.29, y: 2.15, z: -2.44, width: 0.09, height: 1.6, depth: 0.12, color: \"#b9855b\" });\nrenderer.addBox({ x: 1.19, y: 2.15, z: -2.44, width: 0.09, height: 1.6, depth: 0.12, color: \"#b9855b\" });\nrenderer.addBox({ x: 0.45, y: 2.15, z: -2.43, width: 0.06, height: 1.5, depth: 0.08, color: \"#b9855b\" });\nrenderer.addBox({ x: 0.45, y: 2.15, z: -2.43, width: 1.35, height: 0.06, depth: 0.08, color: \"#b9855b\" });\n\n// 挂画\nrenderer.addBox({ x: -1.6, y: 2.48, z: -2.46, width: 0.78, height: 0.62, depth: 0.06, color: \"#bd7c52\", userData: { name: \"挂画\" } });\nrenderer.addBox({ x: -1.6, y: 2.48, z: -2.41, width: 0.64, height: 0.48, depth: 0.03, color: \"#e7d0a4\" });\nrenderer.addBox({ x: 2.55, y: 2.62, z: -2.46, width: 0.48, height: 0.48, depth: 0.06, color: \"#8e6b4c\", userData: { name: \"挂画\" } });\nrenderer.addBox({ x: 2.55, y: 2.62, z: -2.41, width: 0.36, height: 0.36, depth: 0.03, color: \"#c5a98a\" });\n\n// 厨房一角：下柜、台面、挡水板和吊柜\nrenderer.addBox({ x: 2.18, y: 0.42, z: -2.2, width: 1.52, height: 0.84, depth: 0.58, color: \"#d8cbb4\", userData: { name: \"橱柜\" } });\nrenderer.addBox({ x: 2.18, y: 0.87, z: -2.18, width: 1.6, height: 0.08, depth: 0.66, color: \"#6f7d74\", userData: { name: \"台面\" } });\nrenderer.addBox({ x: 2.18, y: 1.24, z: -2.46, width: 1.52, height: 0.66, depth: 0.04, color: \"#c9d8d5\", userData: { name: \"挡水板\" } });\nrenderer.addBox({ x: 2.18, y: 2.0, z: -2.42, width: 1.42, height: 0.78, depth: 0.3, color: \"#d8cbb4\", userData: { name: \"吊柜\" } });\nrenderer.addBox({ x: 2.18, y: 2.0, z: -2.25, width: 1.32, height: 0.68, depth: 0.04, color: \"#c3b49d\" });\nrenderer.addBox({ x: 2.18, y: 0.58, z: -1.89, width: 1.4, height: 0.52, depth: 0.04, color: \"#b9a88f\" });\nrenderer.addBox({ x: 2.18, y: 0.58, z: -1.86, width: 0.56, height: 0.06, depth: 0.04, color: \"#7f6d57\" });\nrenderer.addBox({ x: 1.7, y: 0.95, z: -2.05, width: 0.38, height: 0.08, depth: 0.3, color: \"#40545a\", userData: { name: \"水槽\" } });\nrenderer.addGeometry(G.cylinder(0.02, 0.02, 0.4, 8), { position: [1.7, 1.14, -2.16], color: \"#8b9a9d\" });\nrenderer.addGeometry(G.tube([[1.7, 1.32, -2.16], [1.7, 1.38, -2.03], [1.7, 1.3, -1.98]], 0.022, 12, 6), { color: \"#8b9a9d\" });\n\n// 沙发：底座、靠背、扶手、坐垫、抱枕\nrenderer.addBox({ x: -0.95, y: 0.43, z: -1.6, width: 2.35, height: 0.48, depth: 0.98, color: \"#c99745\", userData: { name: \"沙发\" } });\nrenderer.addBox({ x: -0.95, y: 0.92, z: -1.99, width: 2.35, height: 0.92, depth: 0.22, color: \"#b9893d\", userData: { name: \"沙发\" } });\nrenderer.addBox({ x: -2.11, y: 0.72, z: -1.6, width: 0.24, height: 0.72, depth: 1.02, color: \"#ad7d35\", userData: { name: \"沙发扶手\" } });\nrenderer.addBox({ x: 0.21, y: 0.72, z: -1.6, width: 0.24, height: 0.72, depth: 1.02, color: \"#ad7d35\", userData: { name: \"沙发扶手\" } });\n\nfor (var sc = 0; sc < 3; sc++) {\n    renderer.addBox({\n        x: -1.72 + sc * 0.74, y: 0.73, z: -1.5,\n        width: 0.66, height: 0.22, depth: 0.78,\n        color: \"#e0b35a\", userData: { name: \"坐垫\" }\n    });\n}\nrenderer.addBox({ x: -1.45, y: 1.03, z: -1.84, width: 0.72, height: 0.52, depth: 0.18, transform: { rotation: [10, 7, -8] }, color: \"#d7a64a\", userData: { name: \"抱枕\" } });\nrenderer.addBox({ x: -0.78, y: 1.03, z: -1.84, width: 0.62, height: 0.48, depth: 0.18, transform: { rotation: [12, -8, 9] }, color: \"#cf6f52\", userData: { name: \"抱枕\" } });\n\nfor (var lx = 0; lx < 2; lx++) {\n    for (var lz = 0; lz < 2; lz++) {\n        renderer.addGeometry(G.cylinder(0.045, 0.045, 0.2, 8), {\n            position: [-1.92 + lx * 1.94, 0.1, -1.9 + lz * 0.62],\n            color: \"#6f4b33\"\n        });\n    }\n}\n\n// 茶几 + 托盘 + 杯子\nrenderer.addGeometry(G.cylinder(0.82, 0.82, 0.11, 48), {\n    position: [-0.85, 0.53, -0.05], color: \"#8a5a3b\", userData: { name: \"茶几\" }\n});\nfor (var ti = 0; ti < 3; ti++) {\n    var ta = ti / 3 * Math.PI * 2;\n    renderer.addGeometry(G.cylinder(0.055, 0.055, 0.5, 10), {\n        position: [-0.85 + Math.cos(ta) * 0.48, 0.29, -0.05 + Math.sin(ta) * 0.48],\n        color: \"#6f462d\"\n    });\n}\nrenderer.addGeometry(G.cylinder(0.28, 0.28, 0.045, 32), {\n    position: [-0.95, 0.61, -0.1], color: \"#d7b98f\", userData: { name: \"托盘\" }\n});\nrenderer.addGeometry(G.cylinder(0.09, 0.08, 0.15, 20), {\n    position: [-1.03, 0.69, -0.12], color: \"#f0e6d2\", userData: { name: \"杯子\" }\n});\nrenderer.addGeometry(G.cylinder(0.1, 0.1, 0.07, 20), {\n    position: [-0.78, 0.675, -0.18], color: \"#4d6a57\", userData: { name: \"杯子\" }\n});\n\n// 书架：靠左墙，脸朝房间\nrenderer.addBox({ x: -2.72, y: 1.15, z: -1.18, width: 0.42, height: 2.3, depth: 1.52, color: \"#7a4d33\", userData: { name: \"书架\" } });\nrenderer.addBox({ x: -2.5, y: 1.15, z: -1.18, width: 0.05, height: 2.18, depth: 1.38, color: \"#8c5a3b\" });\nfor (var sh = 0; sh < 4; sh++) {\n    var sy = 0.35 + sh * 0.56;\n    renderer.addBox({ x: -2.47, y: sy, z: -1.18, width: 0.46, height: 0.05, depth: 1.44, color: \"#a36a45\" });\n\n    for (var bk = 0; bk < 7; bk++) {\n        var bh = 0.24 + (bk % 3) * 0.035;\n        var bz = -1.76 + bk * 0.15;\n        var colors = [\"#b85c4b\", \"#4e7282\", \"#d2a34e\", \"#6e7f57\", \"#8e5d74\", \"#c47b4d\"];\n        renderer.addBox({\n            x: -2.4, y: sy + 0.03 + bh / 2, z: bz,\n            width: 0.18, height: bh, depth: 0.1,\n            color: colors[(bk + sh) % colors.length],\n            userData: { name: \"书\" }\n        });\n    }\n}\n\n// 落地灯：灯罩、灯杆、底座和一盏暖光\nrenderer.addGeometry(G.cylinder(0.33, 0.38, 0.06, 32), {\n    position: [2.08, 0.03, -1.72], color: \"#59483c\", userData: { name: \"落地灯\" }\n});\nrenderer.addGeometry(G.cylinder(0.035, 0.035, 1.42, 12), {\n    position: [2.08, 0.77, -1.72], color: \"#8c745e\"\n});\nrenderer.addGeometry(G.cylinder(0.19, 0.38, 0.42, 32), {\n    position: [2.08, 1.55, -1.72], color: \"#e2b36b\", userData: { name: \"落地灯\" }\n});\nrenderer.addGeometry(G.sphere(0.09, 18, 12), {\n    position: [2.08, 1.47, -1.72], color: \"#fff0c8\"\n});\nrenderer.addGeometry(G.plane(1.2, 1.2, 1, 1), {\n    rotation: [-90, 0, 0],\n    position: [2.08, 0.014, -1.72],\n    texture: (function () {\n        var c = document.createElement(\"canvas\");\n        c.width = c.height = 256;\n        var g = c.getContext(\"2d\");\n        var grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);\n        grad.addColorStop(0, \"rgba(255, 214, 142, .78)\");\n        grad.addColorStop(0.45, \"rgba(255, 196, 116, .26)\");\n        grad.addColorStop(1, \"rgba(255, 190, 110, 0)\");\n        g.fillStyle = grad;\n        g.fillRect(0, 0, 256, 256);\n        return c;\n    })()\n});\n\n// 绿植：陶盆 + 三根茎 + 叶片\nrenderer.addGeometry(G.cylinder(0.3, 0.24, 0.38, 24), {\n    position: [2.35, 0.19, -0.05], color: \"#b96e4f\", userData: { name: \"绿植\" }\n});\nfor (var pi = 0; pi < 3; pi++) {\n    var pa = pi / 3 * Math.PI * 2;\n    var px = 2.35 + Math.cos(pa) * 0.11;\n    var pz = -0.05 + Math.sin(pa) * 0.11;\n    renderer.addGeometry(G.cylinder(0.025, 0.03, 0.7 + pi * 0.1, 8), {\n        position: [px, 0.7, pz], color: \"#4f6d42\"\n    });\n    for (var li = 0; li < 3; li++) {\n        renderer.addGeometry(G.sphere(0.22, 12, 8), {\n            position: [px + Math.cos(pa + li * 2.1) * 0.18, 1.02 + li * 0.1, pz + Math.sin(pa + li * 2.1) * 0.18],\n            rotation: [20, 0, pa * 180 / Math.PI],\n            scale: [0.7, 0.12, 1.25],\n            color: li % 2 ? \"#5d8050\" : \"#43643c\",\n            userData: { name: \"绿植\" }\n        });\n    }\n}\n\n// 小边几和书\nrenderer.addBox({ x: 2.28, y: 0.38, z: 0.62, width: 0.62, height: 0.06, depth: 0.62, color: \"#8c5a3b\" });\nfor (var li2 = 0; li2 < 4; li2++) {\n    renderer.addGeometry(G.cylinder(0.035, 0.035, 0.37, 8), {\n        position: [2.02 + (li2 % 2) * 0.52, 0.19, 0.36 + Math.floor(li2 / 2) * 0.52],\n        color: \"#6f462d\"\n    });\n}\nrenderer.addBox({ x: 2.28, y: 0.45, z: 0.62, width: 0.34, height: 0.05, depth: 0.26, transform: { rotation: [0, 12, 0] }, color: \"#d4a65f\", userData: { name: \"书\" } });\n\n// 暖光、软阴影、自动取景：小窝的木质和布艺都靠光拉开层次\nrenderer.setLight({ ambient: 0.82, intensity: 1.02, color: [1, 0.92, 0.8], direction: [0.42, 0.86, 0.32] });\nrenderer.setShadow({ opacity: 0.14, plane: 0.016 });\nrenderer.setHighlight({ hover: { amount: 0.16 }, select: { amount: 0.22, grow: 0.01 } });\nrenderer.fitView(1.12);\n"
    },
    "companionBot": {
        "title": "伙伴机器人",
        "meta": "白色机甲与黄色关节，头部跟随指针，点右手挥手；肩、头用分组枢轴驱动",
        "category": "场景",
        "camera": {
            "center": [
                0,
                1.35,
                0
            ],
            "alpha": 11,
            "beta": 20,
            "distanceMultiplier": 1
        },
        "highlight": {
            "hover": {
                "amount": 0.12
            },
            "select": {
                "color": "#ffd166",
                "amount": 0.24,
                "grow": 0.015
            }
        },
        "code": "\nvar G = window.VISLite.geometry;\n\nvar body = [];\n\nfunction addPart(target, geo, options) {\n    renderer.addGeometry(geo, options);\n    target.push(renderer.lastPrimitive);\n    return renderer.lastPrimitive;\n}\n\nfunction addBoxPart(target, options) {\n    renderer.addBox(options);\n    target.push(renderer.lastPrimitive);\n    return renderer.lastPrimitive;\n}\n\n// 脚、腿、髋\nrenderer.addGeometry(G.cylinder(1.12, 1.2, 0.12, 48), { position: [0, -0.07, 0], color: \"#1b2733\", userData: { name: \"展示台\" } });\nrenderer.addGeometry(G.torus(1.02, 0.02, 8, 48), { position: [0, 0.005, 0], rotation: [90, 0, 0], color: \"#3c5264\", userData: { name: \"展示台边\" } });\naddBoxPart(body, { x: -0.22, y: 0.1, z: 0.08, width: 0.3, height: 0.16, depth: 0.46, color: \"#e8a51e\", userData: { name: \"左脚\" } });\naddBoxPart(body, { x: 0.22, y: 0.1, z: 0.08, width: 0.3, height: 0.16, depth: 0.46, color: \"#e8a51e\", userData: { name: \"右脚\" } });\naddPart(body, G.capsule(0.16, 0.7, 8, 16), { position: [-0.22, 0.55, 0], color: \"#f4f1e8\", userData: { name: \"左腿\" } });\naddPart(body, G.capsule(0.16, 0.7, 8, 16), { position: [0.22, 0.55, 0], color: \"#f4f1e8\", userData: { name: \"右腿\" } });\naddBoxPart(body, { x: 0, y: 0.94, z: 0, width: 0.58, height: 0.22, depth: 0.42, color: \"#e8a51e\", userData: { name: \"髋部\" } });\n\n// 躯干、胸甲、核心\naddPart(body, G.capsule(0.43, 1.05, 10, 24), { position: [0, 1.34, 0], color: \"#f4f1e8\", userData: { name: \"躯干\" } });\naddPart(body, G.cylinder(0.25, 0.28, 0.09, 24), { position: [0, 1.63, 0], color: \"#f2b52c\", userData: { name: \"领口\" } });\naddPart(body, G.sphere(0.1, 18, 12), { position: [0, 1.27, 0.42], color: \"#ffd775\", userData: { name: \"能量核心\" } });\n\n// 肩关节留在躯干上，手臂各自有一根以肩为枢轴的分组\naddPart(body, G.sphere(0.17, 18, 12), { position: [-0.5, 1.48, 0], color: \"#e8a51e\", userData: { name: \"左肩\" } });\naddPart(body, G.sphere(0.17, 18, 12), { position: [0.5, 1.48, 0], color: \"#e8a51e\", userData: { name: \"右肩\" } });\n\nvar leftArm = renderer.addGroup({ position: [-0.5, 1.48, 0] });\nleftArm.addGeometry(G.capsule(0.13, 0.74, 8, 16), {\n    position: [-0.12, -0.34, 0], rotation: [0, 0, -12],\n    color: \"#f4f1e8\", userData: { name: \"左臂\" }\n});\nleftArm.addGeometry(G.sphere(0.15, 18, 12), {\n    position: [-0.24, -0.71, 0.02], color: \"#e8a51e\", userData: { name: \"左手\" }\n});\n\nvar rightArm = renderer.addGroup({ position: [0.5, 1.48, 0] });\nrightArm.addGeometry(G.capsule(0.13, 0.74, 8, 16), {\n    position: [0.12, -0.34, 0], rotation: [0, 0, 12],\n    color: \"#f4f1e8\", userData: { name: \"右臂\" }\n});\nrightArm.addGeometry(G.sphere(0.15, 18, 12), {\n    position: [0.24, -0.71, 0.02], color: \"#e8a51e\", userData: { name: \"右手\" }\n});\n\n// 脖子固定，头单独一组，以脖子为枢轴跟随鼠标\naddPart(body, G.cylinder(0.16, 0.18, 0.16, 16), { position: [0, 1.85, 0], color: \"#4b4b50\", userData: { name: \"脖子\" } });\n\nvar head = renderer.addGroup({ position: [0, 1.93, 0] });\nhead.addGeometry(G.sphere(0.42, 26, 18), { position: [0, 0.21, 0], color: \"#f7f4eb\", userData: { name: \"头部\" } });\nhead.addGeometry(G.box(0.55, 0.24, 0.12), { position: [0, 0.22, 0.39], color: \"#22252d\", userData: { name: \"面罩\" } });\nhead.addGeometry(G.sphere(0.07, 14, 10), { position: [-0.14, 0.23, 0.49], color: \"#ffc44d\", userData: { name: \"左眼\" } });\nhead.addGeometry(G.sphere(0.07, 14, 10), { position: [0.14, 0.23, 0.49], color: \"#ffc44d\", userData: { name: \"右眼\" } });\nhead.addGeometry(G.cylinder(0.1, 0.1, 0.08, 16), { position: [-0.43, 0.21, 0], rotation: [0, 0, 90], color: \"#e8a51e\", userData: { name: \"左耳\" } });\nhead.addGeometry(G.cylinder(0.1, 0.1, 0.08, 16), { position: [0.43, 0.21, 0], rotation: [0, 0, 90], color: \"#e8a51e\", userData: { name: \"右耳\" } });\nhead.addGeometry(G.cylinder(0.025, 0.03, 0.32, 8), { position: [0, 0.73, 0], color: \"#6b6b72\", userData: { name: \"天线\" } });\nhead.addGeometry(G.sphere(0.075, 14, 10), { position: [0, 0.91, 0], color: \"#ffc44d\", userData: { name: \"信号灯\" } });\n\n// 鼠标控制：头部追指针，点击挥手；离开画面回到中立位\nvar stage = renderer.el;\nvar headTarget = [0, 0];\nvar headNow = [0, 0];\nvar wave = 0;\nvar last = performance.now();\nvar baseYaw = renderer.camera ? renderer.camera.beta || 0 : 0;\nvar basePitch = renderer.camera ? -(renderer.camera.alpha || 0) : 0;\nvar raf = 0;\n\nfunction onMove(event) {\n    var rect = stage.getBoundingClientRect();\n    headTarget[0] = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;\n    headTarget[1] = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;\n}\nfunction onLeave() {\n    headTarget[0] = 0;\n    headTarget[1] = 0;\n}\nfunction onTap(event) {\n    var rect = stage.getBoundingClientRect();\n    var hit = renderer.hitTest(event.clientX - rect.left, event.clientY - rect.top);\n    if (hit && hit.primitive && hit.primitive.userData && hit.primitive.userData.name === \"右手\") {\n        wave = 1.6;\n    }\n}\n\nstage.addEventListener(\"pointermove\", onMove);\nstage.addEventListener(\"pointerleave\", onLeave);\nstage.addEventListener(\"pointerup\", onTap);\n\nvar hud = document.createElement(\"div\");\nhud.style.cssText = \"position:absolute;left:16px;bottom:16px;z-index:5;padding:6px 10px;border-radius:8px;background:rgba(8,22,28,.72);color:#fff4cf;font:600 12px/1.3 system-ui,sans-serif;letter-spacing:.03em;pointer-events:none;\";\nhud.textContent = \"移动鼠标：头部跟随 · 点右手：挥手\";\nstage.appendChild(hud);\n\nfunction frame(now) {\n    var dt = Math.min(0.05, (now - last) / 1000);\n    last = now;\n    var t = now / 1000;\n\n    headNow[0] += (headTarget[0] - headNow[0]) * 0.12;\n    headNow[1] += (headTarget[1] - headNow[1]) * 0.12;\n    head.setRotation([basePitch + headNow[1] * 10, baseYaw + headNow[0] * 20, headNow[0] * 3]);\n\n    if (wave > 0) {\n        wave = Math.max(0, wave - dt);\n        rightArm.setRotation([0, 0, 138 + Math.sin(t * 12) * 16]);\n    } else {\n        rightArm.setRotation([0, 0, Math.sin(t * 1.5) * 2.2]);\n    }\n    leftArm.setRotation([0, 0, Math.sin(t * 1.3 + 0.9) * 2.2]);\n\n    renderer.render();\n    raf = window.requestAnimationFrame(frame);\n}\nraf = window.requestAnimationFrame(frame);\n\nwindow.__renderer3dSceneStop = function () {\n    window.cancelAnimationFrame(raf);\n    stage.removeEventListener(\"pointermove\", onMove);\n    stage.removeEventListener(\"pointerleave\", onLeave);\n    stage.removeEventListener(\"pointerup\", onTap);\n    if (hud && hud.parentNode) hud.parentNode.removeChild(hud);\n    renderer.clearLabels();\n    window.__renderer3dSceneStop = null;\n};\n\nrenderer.setLight({ ambient: 0.45, intensity: 0.95, color: [1, 0.97, 0.9], direction: [0.35, 0.9, 0.45] });\nrenderer.setShadow({ opacity: 0.2, plane: 0 });\nrenderer.setFog({ color: \"#0c2730\", near: 8, far: 20 });\nrenderer.setHighlight({ hover: { amount: 0.12 }, select: { color: \"#ffd166\", amount: 0.24, grow: 0.015 } });\nrenderer.fitView(1.15);\n"
    },
    "voxelQuest": {
        "title": "体素小岛",
        "meta": "可玩的等距小岛：WASD 移动、空格跳跃、吃金币计分，纯方块拼装",
        "category": "场景",
        "camera": {
            "center": [
                0,
                1.3,
                0
            ],
            "alpha": 34,
            "beta": 42,
            "distanceMultiplier": 1.35,
            "projection": "orthographic",
            "orthoSize": 7.2
        },
        "highlight": {
            "hover": {
                "amount": 0.14,
                "grow": 0.02
            },
            "select": {
                "amount": 0.22,
                "grow": 0.03
            }
        },
        "code": "\nvar G = window.VISLite.geometry;\n\n// 体素小岛：先造高度图，再用 addInstances 一次铺完整座岛\nvar N = 9;\nvar stage = renderer.el;\nvar heights = [];\nvar blocks = [];\nvar grass = {}, dirt = {}, stone = {};\n\nfunction hash(x, z) {\n    var v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;\n    return v - Math.floor(v);\n}\n\nfor (var gx = -4; gx <= 4; gx++) {\n    for (var gz = -4; gz <= 4; gz++) {\n        var d = Math.sqrt(gx * gx + gz * gz);\n        if (d > 4.5 || (d > 3.9 && hash(gx, gz) > 0.76)) continue;\n\n        var h = 1 + Math.floor(hash(gx + 11, gz + 7) * 1.7);\n        if (d < 1.5) h += 1;\n        heights[gx + \",\" + gz] = h;\n\n        for (var y = 0; y < h; y++) {\n            var color = y === h - 1 ? \"#63b44b\" : (y === h - 2 ? \"#9a6a3f\" : \"#737d83\");\n            var bucket = y === h - 1 ? grass : (y === h - 2 ? dirt : stone);\n            if (!bucket[color]) bucket[color] = [];\n            bucket[color].push({\n                position: [gx, y + 0.5, gz],\n                scale: [0.98, 0.98, 0.98],\n                color: color,\n                userData: { name: y === h - 1 ? \"草地\" : \"泥土\", gx: gx, gz: gz }\n            });\n        }\n    }\n}\n\nfunction addBlockSet(geometry, map, name) {\n    for (var color in map) {\n        renderer.addInstances(geometry, map[color], {\n            seriesIndex: 0,\n            userData: { name: name }\n        });\n    }\n}\n\naddBlockSet(G.box(1, 1, 1), grass, \"草地\");\naddBlockSet(G.box(1, 1, 1), dirt, \"泥土\");\naddBlockSet(G.box(1, 1, 1), stone, \"岩石\");\n\n// 水面：半透明，让岛脚有一圈浅滩\nrenderer.addBox({ x: 0, y: -0.18, z: 0, width: 18, height: 0.08, depth: 18, color: \"#2c9ec4\", opacity: 0.72, userData: { name: \"海面\" } });\nrenderer.addGeometry(G.plane(18, 18, 1, 1), {\n    rotation: [-90, 0, 0],\n    position: [0, -0.12, 0],\n    color: \"#75d4e2\",\n    opacity: 0.28,\n    userData: { name: \"浅滩\" }\n});\n\n// 树：树干 + 三层方块树冠，避开中央活动区\nvar treeCells = {};\nvar treeSpots = [[-3, -1], [-2, 2], [2, -2], [3, 1], [-1, 3], [1, 3]];\nfor (var ti = 0; ti < treeSpots.length; ti++) {\n    var tx = treeSpots[ti][0];\n    var tz = treeSpots[ti][1];\n    if (heights[tx + \",\" + tz] == null) continue;\n    treeCells[tx + \",\" + tz] = true;\n\n    var ty = heights[tx + \",\" + tz];\n    renderer.addBox({ x: tx, y: ty + 0.55, z: tz, width: 0.24, height: 1.1, depth: 0.24, color: \"#6b482c\", userData: { name: \"树干\" } });\n    for (var ly = 0; ly < 3; ly++) {\n        renderer.addBox({\n            x: tx, y: ty + 1.15 + ly * 0.32, z: tz,\n            width: 0.9 - ly * 0.2, height: 0.32, depth: 0.9 - ly * 0.2,\n            color: ly === 2 ? \"#7dca57\" : \"#4e9b42\",\n            userData: { name: \"树冠\" }\n        });\n    }\n}\n\n// 金币：圆柱片立起来，绕 y 轴旋转\nvar coins = [];\nvar coinSpots = [[-2, -1], [0, -2], [2, -1], [-2, 1], [2, 1], [0, 2], [-1, 0]];\nfor (var ci = 0; ci < coinSpots.length; ci++) {\n    var cx = coinSpots[ci][0];\n    var cz = coinSpots[ci][1];\n    if (heights[cx + \",\" + cz] == null) continue;\n\n    var cy = heights[cx + \",\" + cz] + 0.62;\n    renderer.addGeometry(G.cylinder(0.17, 0.17, 0.06, 20), {\n        position: [cx, cy, cz],\n        rotation: [90, 0, 0],\n        color: \"#ffd15c\",\n        userData: { name: \"金币\" }\n    });\n    coins.push({ primitive: renderer.lastPrimitive, x: cx, z: cz, y: cy, taken: false });\n}\n\n// 主角：方块小人，脚底贴着地面\nvar player = { x: 0.2, z: 0.6, y: 1.0, vy: 0, onGround: true, facing: 0 };\nvar playerParts = [];\n\nfunction playerPart(width, height, depth, dx, dy, dz, color, name) {\n    renderer.addBox({\n        x: player.x + dx, y: dy, z: player.z + dz,\n        width: width, height: height, depth: depth,\n        color: color, userData: { name: name }\n    });\n    playerParts.push({ primitive: renderer.lastPrimitive, dx: dx, dy: dy, dz: dz });\n    return renderer.lastPrimitive;\n}\n\nplayerPart(0.46, 0.58, 0.36, 0, 0.95, 0, \"#49b7d8\", \"小岛居民\");\nplayerPart(0.36, 0.34, 0.32, 0, 1.4, 0, \"#f4d6a2\", \"小岛居民\");\nplayerPart(0.5, 0.11, 0.36, 0, 1.53, 0.02, \"#e05a4f\", \"围巾\");\nplayerPart(0.15, 0.32, 0.17, -0.13, 0.62, 0.02, \"#38536d\", \"左腿\");\nplayerPart(0.15, 0.32, 0.17, 0.13, 0.62, 0.02, \"#38536d\", \"右腿\");\nplayerPart(0.14, 0.34, 0.15, -0.31, 1.02, 0, \"#49b7d8\", \"左臂\");\nplayerPart(0.14, 0.34, 0.15, 0.31, 1.02, 0, \"#49b7d8\", \"右臂\");\nplayerPart(0.13, 0.12, 0.14, -0.13, 0.44, 0.01, \"#26323d\", \"左鞋\");\nplayerPart(0.13, 0.12, 0.14, 0.13, 0.44, 0.01, \"#26323d\", \"右鞋\");\n\nfunction groundAt(x, z) {\n    var gx = Math.round(x);\n    var gz = Math.round(z);\n    var h = heights[gx + \",\" + gz];\n    return h == null ? 0.45 : h;\n}\n\nfunction updatePlayer(dt, now) {\n    player.y += player.vy;\n    player.vy -= 9.2 * dt;\n\n    var ground = groundAt(player.x, player.z) + 0.02;\n    if (player.y <= ground) {\n        player.y = ground;\n        player.vy = 0;\n        player.onGround = true;\n    }\n\n    for (var i = 0; i < playerParts.length; i++) {\n        var part = playerParts[i];\n        renderer.update(part.primitive, {\n            x: player.x + part.dx,\n            y: player.y + part.dy,\n            z: player.z + part.dz\n        });\n    }\n}\n\nvar keys = {};\nfunction onKeyDown(event) {\n    if (event.key === \" \" || event.key.indexOf(\"Arrow\") === 0) event.preventDefault();\n    keys[event.key] = true;\n}\nfunction onKeyUp(event) {\n    keys[event.key] = false;\n}\nwindow.addEventListener(\"keydown\", onKeyDown);\nwindow.addEventListener(\"keyup\", onKeyUp);\n\nvar score = 0;\nvar hud = document.createElement(\"div\");\nhud.style.cssText = \"position:absolute;left:16px;top:14px;z-index:5;padding:6px 10px;border-radius:8px;background:rgba(9,28,33,.72);color:#fff4cf;font:600 13px/1.2 system-ui,sans-serif;letter-spacing:.04em;pointer-events:none;\";\nstage.appendChild(hud);\nfunction drawScore() {\n    hud.textContent = \"金币 \" + score + \" / \" + coins.length;\n}\n\nvar last = performance.now();\nvar raf = 0;\nvar coinTime = 0;\nfunction frame(now) {\n    var dt = Math.min(0.05, (now - last) / 1000);\n    last = now;\n    coinTime += dt;\n\n    var speed = 2.2;\n    var dx = 0, dz = 0;\n    if (keys.a || keys.ArrowLeft) dx -= 1;\n    if (keys.d || keys.ArrowRight) dx += 1;\n    if (keys.w || keys.ArrowUp) dz -= 1;\n    if (keys.s || keys.ArrowDown) dz += 1;\n\n    if (dx || dz) {\n        var len = Math.sqrt(dx * dx + dz * dz);\n        dx /= len; dz /= len;\n        var nx = player.x + dx * speed * dt;\n        var nz = player.z + dz * speed * dt;\n        var cell = Math.round(nx) + \",\" + Math.round(nz);\n        if (heights[cell] != null && !treeCells[cell] && Math.sqrt(nx * nx + nz * nz) < 4.7) {\n            player.x = nx;\n            player.z = nz;\n        }\n        player.facing = Math.atan2(dx, dz) * 180 / Math.PI;\n    }\n\n    if (keys[\" \"] && player.onGround) {\n        player.vy = 4.6;\n        player.onGround = false;\n    }\n\n    updatePlayer(dt, now);\n\n    // 金币上下浮动，碰到就收起\n    for (var i = 0; i < coins.length; i++) {\n        var coin = coins[i];\n        if (coin.taken) continue;\n        renderer.update(coin.primitive, {\n            transform: {\n                position: [coin.x, coin.y + Math.sin(coinTime * 3 + i) * 0.09, coin.z],\n                rotation: [90, coinTime * 110 + i * 30, 0],\n                scale: 1\n            }\n        });\n\n        if (Math.abs(player.x - coin.x) < 0.48 && Math.abs(player.z - coin.z) < 0.48) {\n            coin.taken = true;\n            score++;\n            renderer.remove(coin.primitive);\n            drawScore();\n        }\n    }\n\n    renderer.camera.center = [player.x * 0.16, 1.25, player.z * 0.16];\n    renderer.render();\n    raf = window.requestAnimationFrame(frame);\n}\n\ndrawScore();\nraf = window.requestAnimationFrame(frame);\n\nwindow.__renderer3dSceneStop = function () {\n    window.cancelAnimationFrame(raf);\n    window.removeEventListener(\"keydown\", onKeyDown);\n    window.removeEventListener(\"keyup\", onKeyUp);\n    if (hud && hud.parentNode) hud.parentNode.removeChild(hud);\n    renderer.clearLabels();\n    window.__renderer3dSceneStop = null;\n};\n\nrenderer.setLight({ ambient: 0.74, intensity: 0.98, color: [1, 0.98, 0.9], direction: [0.4, 0.9, 0.3] });\nrenderer.setShadow({ opacity: 0.18, plane: 0.02 });\nrenderer.setFog({ color: \"#8ed8e6\", near: 12, far: 26 });\nrenderer.setHighlight({ hover: { amount: 0.14, grow: 0.02 }, select: { amount: 0.22, grow: 0.03 } });\n"
    },
    "driftingFish": {
        "title": "深水游鱼",
        "meta": "程序化鱼身与摆尾，鱼群沿曲线洄游，气泡与水下雾",
        "category": "场景",
        "camera": {
            "center": [
                0,
                0.1,
                0
            ],
            "alpha": 6,
            "beta": 18,
            "distanceMultiplier": 0.82
        },
        "highlight": {
            "hover": {
                "amount": 0.18
            },
            "select": {
                "color": "#ffd166",
                "amount": 0.25,
                "grow": 0.015
            }
        },
        "code": "\nvar G = window.VISLite.geometry;\n\nvar raf = 0;\nvar start = performance.now();\nvar stage = renderer.el;\nvar targetLean = 0;\nvar lean = 0;\n\nfunction onMove(event) {\n    var rect = stage.getBoundingClientRect();\n    targetLean = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 0.45;\n}\nfunction onLeave() { targetLean = 0; }\nstage.addEventListener(\"pointermove\", onMove);\nstage.addEventListener(\"pointerleave\", onLeave);\n\n// 大鱼：身体、肚子、尾巴、鱼鳍、眼睛。几何放在原点，动画全靠 transform，避免烘焙后的坐标被二次变换。\nvar body = renderer.addGeometry(G.sphere(1, 32, 20), {\n    color: \"#e97838\", userData: { name: \"大鱼\" }\n}).lastPrimitive;\nvar belly = renderer.addGeometry(G.sphere(1, 28, 16), {\n    color: \"#f8dfb5\", userData: { name: \"大鱼\" }\n}).lastPrimitive;\nvar tail = renderer.addGeometry(G.cone(0.55, 0.95, 18), {\n    color: \"#ef8d52\", userData: { name: \"尾鳍\" }\n}).lastPrimitive;\nvar eye = renderer.addGeometry(G.sphere(0.075, 14, 10), {\n    color: \"#1e2028\", userData: { name: \"鱼眼\" }\n}).lastPrimitive;\nvar eye2 = renderer.addGeometry(G.sphere(0.075, 14, 10), {\n    color: \"#1e2028\", userData: { name: \"鱼眼\" }\n}).lastPrimitive;\n\n// 小鱼群：每条鱼只有身体和尾巴，沿不同半径洄游\nvar school = [];\nfor (var i = 0; i < 9; i++) {\n    var bodyFish = renderer.addGeometry(G.sphere(0.22, 16, 10), {\n        color: i % 3 ? \"#c9d7d8\" : \"#e9a15e\",\n        opacity: 0.88, userData: { name: \"小鱼\" }\n    }).lastPrimitive;\n    var tailFish = renderer.addGeometry(G.cone(0.18, 0.34, 12), {\n        color: i % 3 ? \"#b5c8cb\" : \"#df8b4e\", opacity: 0.82, userData: { name: \"小鱼\" }\n    }).lastPrimitive;\n    school.push({\n        body: bodyFish,\n        tail: tailFish,\n        angle: i / 9 * Math.PI * 2,\n        radius: 3.0 + (i % 3) * 0.5,\n        y: -0.35 + (i % 4) * 0.26\n    });\n}\n\n// 气泡：散点上升，给水下一点运动\nvar bubbles = [];\nfor (var b = 0; b < 36; b++) {\n    var bx = -3 + Math.random() * 6;\n    var by = -1 + Math.random() * 3.6;\n    var bz = -1.6 + Math.random() * 3.2;\n    renderer.addPoint({ x: bx, y: by, z: bz, size: 2 + Math.random() * 4, color: \"rgba(190, 245, 255, .72)\" });\n    bubbles.push({ primitive: renderer.lastPrimitive, x: bx, y: by, z: bz, speed: 0.18 + Math.random() * 0.28 });\n}\n\n// 海底剪影\nfor (var c = 0; c < 7; c++) {\n    renderer.addGeometry(G.cone(0.35 + c * 0.04, 1.2 + (c % 3) * 0.35, 6), {\n        position: [-3 + c * 1.0, -1.35, -1.4 + (c % 2) * 0.7],\n        color: c % 3 ? \"#1b5b64\" : \"#2b7b73\",\n        opacity: 0.55,\n        userData: { name: \"珊瑚\" }\n    });\n}\n\n// 深水背景：一块低饱和的蓝绿幕布，把鱼从黑底里托出来\nrenderer.addGeometry(G.plane(40, 24, 1, 1), {\n    position: [0, 0.2, -6],\n    color: \"#0a3b48\",\n    userData: { name: \"深水\" }\n});\n\nfunction frame(now) {\n    var t = (now - start) / 1000;\n    lean += (targetLean - lean) * 0.08;\n\n    var px = Math.sin(t * 0.42) * 0.55;\n    var py = Math.sin(t * 0.9) * 0.18;\n    var pz = Math.sin(t * 0.55) * 0.2;\n\n    renderer.update(body, { transform: { position: [px, py, pz], rotation: [0, 0, -lean * 35], scale: [1.28, 0.56, 0.4] } });\n    renderer.update(belly, { transform: { position: [px - 0.08, py - 0.3, pz], rotation: [0, 0, -lean * 35], scale: [0.78, 0.24, 0.3] } });\n    renderer.update(tail, { transform: { position: [px - 1.38, py, pz], rotation: [0, Math.sin(t * 5.4) * 32, -90], scale: [0.55, 1, 0.22] } });\n    renderer.update(eye, { transform: { position: [px + 0.88, py + 0.08, pz + 0.33], rotation: [0, 0, 0], scale: 1 } });\n    renderer.update(eye2, { transform: { position: [px + 0.88, py + 0.08, pz - 0.33], rotation: [0, 0, 0], scale: 1 } });\n\n    for (var i = 0; i < school.length; i++) {\n        var f = school[i];\n        var a = f.angle + t * (0.28 + i * 0.008);\n        var sx = Math.cos(a) * f.radius;\n        var sz = Math.sin(a) * f.radius * 0.4 - 1.6;\n        var sy = f.y + Math.sin(t * 1.5 + i) * 0.1;\n        var yaw = -a * 180 / Math.PI;\n        renderer.update(f.body, { transform: { position: [sx, sy, sz], rotation: [0, yaw, 0], scale: [1.15, 0.45, 0.32] } });\n        renderer.update(f.tail, { transform: { position: [sx - Math.cos(a) * 0.3, sy, sz - Math.sin(a) * 0.3], rotation: [0, yaw, -90], scale: [0.5, 0.9, 0.18] } });\n    }\n\n    for (var j = 0; j < bubbles.length; j++) {\n        var bb = bubbles[j];\n        bb.y += bb.speed * 0.016;\n        if (bb.y > 2.8) bb.y = -1.2;\n        renderer.update(bb.primitive, { x: bb.x, y: bb.y, z: bb.z });\n    }\n\n    renderer.render();\n    raf = window.requestAnimationFrame(frame);\n}\nraf = window.requestAnimationFrame(frame);\n\nwindow.__renderer3dSceneStop = function () {\n    window.cancelAnimationFrame(raf);\n    stage.removeEventListener(\"pointermove\", onMove);\n    stage.removeEventListener(\"pointerleave\", onLeave);\n    window.__renderer3dSceneStop = null;\n};\n\nrenderer.setLight({ ambient: 0.76, intensity: 0.96, color: [1, 0.93, 0.82], direction: [-0.2, 0.95, 0.3] });\nrenderer.setFog({ color: \"#0a4350\", near: 8, far: 24 });\nrenderer.setShadow({ opacity: 0.1, plane: -1.1 });\nrenderer.setHighlight({ hover: { amount: 0.18 }, select: { color: \"#ffd166\", amount: 0.25, grow: 0.015 } });\n"
    },
    "sportCar": {
        "title": "轿跑模型",
        "meta": "面光分色车身 + 轮毂与灯组，落地投影",
        "category": "曲面",
        "camera": {
            "center": [
                0,
                0.72,
                0
            ],
            "alpha": 32,
            "beta": 15,
            "distanceMultiplier": 0.9
        },
        "highlight": {
            "hover": false,
            "select": false
        },
        "code": "\n// 手绘明暗统一走 shaded-mesh.js：实体形状来自 vislite/geometry，这里只按面法线压色\nvar LIGHT = [0.42, 0.80, 0.43];\nvar BODY = [172, 44, 50], DARK = [24, 27, 34], GLASS = [64, 96, 128];\nvar LAMP = [255, 246, 220], TAIL = [206, 40, 46], RIM = [158, 166, 178];\nvar m = window.createShadedMesh(renderer, LIGHT);\nvar WHEEL_R = 0.36;\n\n// 车身用“纵向截面放样”：每个站点给底面高、顶面高、半宽，\n// 相邻站点之间铺顶面 / 侧面 / 底面，于是自然带出机盖斜坡和前后风挡倾角\nvar ST = [\n    [1.56, 0.42, 0.58, 0.58, 0],\n    [1.30, 0.38, 0.72, 0.68, 0],\n    [0.92, 0.36, 0.80, 0.72, 0],\n    [0.58, 0.36, 0.86, 0.72, 1],\n    [0.24, 0.36, 1.24, 0.58, 2],\n    [-0.74, 0.36, 1.28, 0.60, 3],\n    [-1.02, 0.36, 0.90, 0.72, 1],\n    [-1.34, 0.38, 0.84, 0.70, 0],\n    [-1.58, 0.44, 0.72, 0.58, 0]\n];\nvar BELT = 0.86;\n\nfor (var s = 0; s < ST.length - 1; s++) {\n    var A = ST[s], B = ST[s + 1];\n    var glassTop = (A[4] === 1 && B[4] === 2) || (A[4] === 3 && B[4] === 1);\n    var roofSeg = A[4] === 2 || A[4] === 3;\n\n    m.quad([A[0], A[2], -A[3]], [B[0], B[2], -B[3]], [B[0], B[2], B[3]], [A[0], A[2], A[3]],\n        glassTop ? GLASS : BODY);\n    m.quad([A[0], A[1], -A[3]], [B[0], B[1], -B[3]], [B[0], B[1], B[3]], [A[0], A[1], A[3]],\n        DARK, 0.8);\n\n    [-1, 1].forEach(function (sg) {\n        var aw = A[3] * sg, bw = B[3] * sg;\n        var midA = Math.min(A[2], BELT), midB = Math.min(B[2], BELT);\n\n        m.quad([A[0], A[1], aw], [B[0], B[1], bw], [B[0], midB, bw], [A[0], midA, aw], BODY);\n\n        if (A[2] > BELT + 0.02 || B[2] > BELT + 0.02) {\n            m.quad([A[0], midA, aw], [B[0], midB, bw], [B[0], B[2] - 0.05, bw], [A[0], A[2] - 0.05, aw], GLASS);\n            m.quad([A[0], A[2] - 0.05, aw], [B[0], B[2] - 0.05, bw], [B[0], B[2], bw], [A[0], A[2], aw], BODY);\n        }\n    });\n}\n\n// 车轮：外胎 + 轮毂\n[[1.04, 0.70], [1.04, -0.70], [-1.04, 0.70], [-1.04, -0.70]].forEach(function (w) {\n    var out = w[1] > 0 ? 1 : -1;\n    m.cyl(w[0], WHEEL_R, w[1], WHEEL_R, 0.24, \"z\", 20, DARK, 1.0);\n    m.ring(w[0], WHEEL_R, w[1] + out * 0.126, WHEEL_R * 0.32, WHEEL_R * 0.56, 18, RIM, 1.15);\n    m.cyl(w[0], WHEEL_R, w[1] + out * 0.128, WHEEL_R * 0.2, 0.03, \"z\", 12, [96, 104, 116], 1.0);\n});\n\n// 灯组、格栅、后视镜\nm.box(1.50, 0.70, 0.42, 0.06, 0.12, 0.26, LAMP);\nm.box(1.50, 0.70, -0.42, 0.06, 0.12, 0.26, LAMP);\nm.box(-1.52, 0.74, 0.42, 0.05, 0.10, 0.26, TAIL);\nm.box(-1.52, 0.74, -0.42, 0.05, 0.10, 0.26, TAIL);\nm.box(1.53, 0.55, 0, 0.05, 0.12, 0.80, DARK);\nm.box(0.60, 0.92, 0.76, 0.18, 0.06, 0.09, BODY);\nm.box(0.60, 0.92, -0.76, 0.18, 0.06, 0.09, BODY);\n\n// 车底投影，让车“落地”\nm.disc(0, 0.015, 0, 1.24, 40, [13, 17, 25], 0.9);\n\nm.flush({ opacity: 1 });\n"
    },
    "deskSetup": {
        "title": "桌面工作站",
        "meta": "显示器/键鼠/杯子成套，屏幕冷光落在桌面",
        "category": "柱体",
        "camera": {
            "center": [
                0,
                1.34,
                0.08
            ],
            "alpha": 24,
            "beta": 17,
            "distanceMultiplier": 0.86
        },
        "highlight": {
            "hover": {
                "grow": 0.03
            },
            "select": {
                "grow": 0.06
            }
        },
        "code": "\n// 手绘明暗统一走 shaded-mesh.js：实体形状来自 vislite/geometry，这里只按面法线压色\nvar LIGHT = [0.42, 0.80, 0.43];\nvar m = window.createShadedMesh(renderer, LIGHT);\nvar WOOD = [124, 88, 56], WOOD_DARK = [86, 60, 38], METAL = [88, 96, 108];\nvar SHELL = [40, 46, 56], KEYCAP = [58, 66, 78], ACCENT = [96, 196, 255];\n\n// 桌面与桌腿\nm.box(0, 1.02, 0, 3.30, 0.09, 1.66, WOOD);\nm.box(0, 0.96, 0.78, 3.16, 0.06, 0.10, WOOD_DARK);\n[[-1.52, 0.72], [1.52, 0.72], [-1.52, -0.72], [1.52, -0.72]].forEach(function (p) {\n    m.box(p[0], 0.51, p[1], 0.09, 0.98, 0.09, METAL, 0.85);\n});\n\n// 显示器：底座 + 立柱 + 边框\nm.box(0, 1.09, -0.10, 0.52, 0.04, 0.30, SHELL);\nm.box(0, 1.30, -0.16, 0.10, 0.40, 0.07, METAL, 0.9);\nm.box(0, 1.92, -0.12, 1.66, 0.98, 0.05, SHELL);\n\n// 屏幕：四角上色做渐变，右下角压暗，像有内容在亮\nvar sx0 = -0.78, sx1 = 0.78, sy0 = 1.47, sy1 = 2.36, sz = -0.092;\nvar g = renderer.addMesh({\n    vertices: [\n        [sx0, sy1, sz], [sx1, sy1, sz], [sx1, sy0, sz],\n        [sx0, sy1, sz], [sx1, sy0, sz], [sx0, sy0, sz]\n    ],\n    colors: [\n        \"rgb(28,74,104)\", \"rgb(18,52,78)\", \"rgb(12,30,48)\",\n        \"rgb(28,74,104)\", \"rgb(12,30,48)\", \"rgb(9,22,36)\"\n    ]\n});\n\n// 屏上“代码行”，长短错落\nfunction line(x0, x1, y, col, op) {\n    renderer.addBox({ x: (x0 + x1) / 2, y: y, z: -0.085, width: x1 - x0, height: 0.035, depth: 0.004, color: col, opacity: op });\n}\n\nfor (var l = 0; l < 9; l++) {\n    var y = 2.28 - l * 0.095;\n    var len = 0.24 + 0.42 * Math.abs(Math.sin(l * 1.7));\n    line(-0.66 + (l % 3) * 0.08, -0.66 + (l % 3) * 0.08 + len, y, l % 4 === 0 ? \"#6fe3c4\" : \"#8fc7e8\", 0.85);\n}\n\n// 键盘：底座 + 键帽阵列\nm.box(-0.06, 1.10, 0.52, 1.30, 0.04, 0.44, SHELL);\nm.box(-0.06, 1.13, 0.52, 1.26, 0.02, 0.40, KEYCAP, 0.9);\n\nfor (var r = 0; r < 4; r++) {\n    for (var c2 = 0; c2 < 14; c2++) {\n        m.box(-0.64 + c2 * 0.088, 1.155, 0.40 + r * 0.075, 0.062, 0.022, 0.058, KEYCAP, 1.15);\n    }\n}\n\n// 鼠标、杯子、本子\nm.cyl(0.83, 1.10, 0.52, 0.085, 0.05, \"y\", 14, SHELL, 1.15);\nm.cyl(0.83, 1.125, 0.50, 0.05, 0.02, \"y\", 12, KEYCAP, 1.15);\n\nm.cyl(-1.24, 1.16, 0.34, 0.115, 0.24, \"y\", 14, [232, 236, 242], 1.0);\nm.cyl(-1.24, 1.28, 0.34, 0.088, 0.02, \"y\", 14, [58, 44, 38], 1.0);\nm.box(1.24, 1.08, 0.06, 0.34, 0.03, 0.46, [206, 214, 224], 1.05);\nm.box(0.32, 1.08, 0.14, 0.04, 0.03, 0.24, ACCENT, 1.0);\n\nm.flush({ opacity: 1 });\n\n// 屏幕冷光打在桌面上\n\n"
    },
    "roadRush": {
        "title": "夜路疾驰",
        "meta": "可交互小游戏：方向键变道躲障，车速渐快（点击画面后生效）",
        "category": "交互",
        "camera": {
            "center": [
                0,
                0.95,
                4.2
            ],
            "alpha": 18,
            "beta": 0,
            "distanceMultiplier": 2.25
        },
        "code": "\n// 夜路疾驰：← → / A D 变道躲障，点击画面后生效\nif (window.__roadRushStop) window.__roadRushStop();\n\nrenderer.begin();\n\nvar FAR = -64, NEAR = 24, CARZ = 8;\nvar vs = [], cs = [];\n\nfunction tri(a, b, c, col) {\n    vs.push([a[0], a[1], a[2]], [b[0], b[1], b[2]], [c[0], c[1], c[2]]);\n    cs.push(col, col, col);\n}\n\nfunction quad(a, b, c, d, col) {\n    tri(a, b, c, col);\n    tri(a, c, d, col);\n}\n\n// 远景地面与路面\nquad([-26, -0.04, FAR], [26, -0.04, FAR], [26, -0.04, NEAR], [-26, -0.04, NEAR], \"rgb(20,24,32)\");\nquad([-3.7, 0, FAR], [3.7, 0, FAR], [3.7, 0, NEAR], [-3.7, 0, NEAR], \"rgb(58,63,75)\");\n\n// 路肩与边线\n[-1, 1].forEach(function (side) {\n    var x0 = side * 3.5, x1 = side * 3.9;\n    quad([Math.min(x0, x1), 0.012, FAR], [Math.max(x0, x1), 0.012, FAR], [Math.max(x0, x1), 0.012, NEAR], [Math.min(x0, x1), 0.012, NEAR], \"rgb(88,94,108)\");\n    quad([side * 3.24, 0.014, FAR], [side * 3.34, 0.014, FAR], [side * 3.34, 0.014, NEAR], [side * 3.24, 0.014, NEAR], \"rgb(178,172,150)\");\n});\n\nrenderer.addMesh({ vertices: vs, colors: cs });\n\n// 中间虚线\nfor (var z = FAR; z < NEAR; z += 5.2) {\n    renderer.addBox({ x: 0, y: 0.02, z: z, width: 0.16, height: 0.01, depth: 2.1, color: \"rgb(214,208,186)\" });\n}\n\n// 两侧护栏：明暗交替，跑起来才有速度感\nfor (var z2 = FAR; z2 < NEAR; z2 += 2.6) {\n    var lit = Math.round((z2 - FAR) / 2.6) % 2 === 0;\n    [-1, 1].forEach(function (side) {\n        renderer.addBox({\n            x: side * 4.35, y: 0.16, z: z2, width: 0.16, height: 0.32, depth: 1.5,\n            color: lit ? \"rgb(96,104,120)\" : \"rgb(58,64,78)\"\n        });\n    });\n}\n\n// 路灯\nfor (var zl = FAR + 6; zl < NEAR; zl += 13) {\n    [-1, 1].forEach(function (side) {\n        renderer.addBox({ x: side * 4.9, y: 3.1, z: zl, width: 0.16, height: 6.2, depth: 0.16, color: \"rgb(44,50,62)\" });\n        renderer.addBox({ x: side * 4.55, y: 6.15, z: zl, width: 0.7, height: 0.14, depth: 0.24, color: \"rgb(46,52,64)\" });\n        renderer.addBox({ x: side * 4.28, y: 6.0, z: zl, width: 0.46, height: 0.1, depth: 0.34, color: \"rgb(255,236,186)\" });\n    });\n}\n\n// 远处城市剪影\nvar bx = [[-15, 4.2, -58], [-8.5, 7.0, -61], [10, 5.4, -59], [17, 8.2, -62], [-23, 3.4, -56]];\nfor (var i = 0; i < bx.length; i++) {\n    renderer.addBox({\n        x: bx[i][0], y: bx[i][1] / 2, z: bx[i][2], width: 4.2, height: bx[i][1], depth: 3.4,\n        color: \"rgb(26,30,40)\"\n    });\n}\n\n// ---------------- 玩家车 ----------------\nvar carParts = [];\n\nfunction carBox(x, y, z, w, h, d, color) {\n    renderer.addBox({ x: x, y: y, z: z, width: w, height: h, depth: d, color: color });\n    var p = renderer.lastPrimitive;\n    carParts.push({ prim: p, bx: x, by: y, bz: z });\n    return p;\n}\n\nvar bodyPrim = carBox(0, 0.42, CARZ, 1.62, 0.52, 3.42, \"rgb(198,52,56)\");\ncarBox(0, 0.72, CARZ - 0.05, 1.46, 0.12, 2.2, \"rgb(212,62,66)\"\n);\ncarBox(0, 0.92, CARZ + 0.2, 1.24, 0.42, 1.62, \"rgb(30,40,54)\");\ncarBox(0, 1.15, CARZ + 0.2, 1.14, 0.07, 1.5, \"rgb(186,48,52)\");\n\n[-1, 1].forEach(function (side) {\n    carBox(side * 0.76, 0.29, CARZ - 1.06, 0.2, 0.46, 0.66, \"rgb(17,19,26)\");\n    carBox(side * 0.76, 0.29, CARZ + 1.06, 0.2, 0.46, 0.66, \"rgb(17,19,26)\");\n});\n\n// 车灯：前白后红（前进方向为 -z）\n[-1, 1].forEach(function (side) {\n    carBox(side * 0.56, 0.5, CARZ - 1.74, 0.4, 0.16, 0.06, \"rgb(255,247,215)\");\n    carBox(side * 0.56, 0.62, CARZ + 1.72, 0.38, 0.14, 0.06, \"rgb(220,52,52)\");\n});\n\n\n\n// ---------------- 障碍 ----------------\nvar LANES = [-2.45, -0.82, 0.82, 2.45];\nvar obstacles = [];\n\nfor (var k = 0; k < 7; k++) {\n    var lane = k % 4;\n    // 初始障碍只铺在玩家前方（z 比 CARZ 小），否则一开场就有一辆车压在玩家车上\n    var oz = FAR + (k / 7) * (CARZ - 16 - FAR) - Math.random() * 4;\n\n    renderer.addBox({\n        x: LANES[lane], y: 0.42, z: oz, width: 1.34, height: 0.84, depth: 1.6,\n        color: \"rgb(214,126,44)\"\n    });\n    var base = renderer.lastPrimitive;\n\n    renderer.addBox({\n        x: LANES[lane], y: 0.74, z: oz, width: 1.36, height: 0.14, depth: 1.62,\n        color: \"rgb(238,232,214)\"\n    });\n    var stripe = renderer.lastPrimitive;\n\n    renderer.addBox({\n        x: LANES[lane], y: 0.1, z: oz, width: 1.4, height: 0.2, depth: 1.66,\n        color: \"rgb(56,60,70)\"\n    });\n    var base2 = renderer.lastPrimitive;\n\n    obstacles.push({ lane: lane, z: oz, parts: [base, stripe, base2] });\n}\n\n// ---------------- 循环 ----------------\nvar carX = 0, dir = 0, hits = 0, flash = 0, clock = 0, running = true;\nvar last = performance.now();\n\nfunction onKey(e) {\n    var down = e.type === \"keydown\";\n    var code = e.key;\n\n    if (code === \"ArrowLeft\" || code === \"a\" || code === \"A\") {\n        dir = down ? -1 : (dir === -1 ? 0 : dir);\n    } else if (code === \"ArrowRight\" || code === \"d\" || code === \"D\") {\n        dir = down ? 1 : (dir === 1 ? 0 : dir);\n    } else {\n        return;\n    }\n\n    e.preventDefault();\n}\n\nwindow.addEventListener(\"keydown\", onKey);\nwindow.addEventListener(\"keyup\", onKey);\n\nfunction frame(now) {\n    if (!running) return;\n\n    var dt = Math.min(0.05, (now - last) / 1000);\n    last = now;\n    clock += dt;\n\n    // 车速随时间缓慢提升\n    var speed = 15 + Math.min(13, clock * 0.42);\n\n    carX += dir * dt * 4.6;\n    if (carX < -2.55) carX = -2.55;\n    if (carX > 2.55) carX = 2.55;\n\n    for (var i = 0; i < carParts.length; i++) {\n        var part = carParts[i];\n        renderer.update(part.prim, { x: carX + part.bx });\n    }\n\n    if (flash > 0) {\n        flash -= dt;\n        renderer.update(bodyPrim, { color: flash > 0.22 ? \"rgb(255,236,196)\" : \"rgb(198,52,56)\" });\n    }\n\n    for (var j = 0; j < obstacles.length; j++) {\n        var o = obstacles[j];\n        o.z += speed * dt;\n\n        if (o.z > NEAR + 2) {\n            var next = (o.lane + 1 + Math.floor(Math.random() * 3)) % 4;\n            o.lane = next;\n            o.z = FAR - Math.random() * 16;\n\n            for (var q = 0; q < o.parts.length; q++) {\n                renderer.update(o.parts[q], { x: LANES[next], z: o.z });\n            }\n            continue;\n        }\n\n        for (var q2 = 0; q2 < o.parts.length; q2++) {\n            renderer.update(o.parts[q2], { z: o.z });\n        }\n\n        if (Math.abs(o.z - CARZ) < 2.1 && Math.abs(LANES[o.lane] - carX) < 1.42) {\n            hits++;\n            flash = 0.44;\n            o.z = FAR - Math.random() * 20;\n            for (var q3 = 0; q3 < o.parts.length; q3++) {\n                renderer.update(o.parts[q3], { z: o.z });\n            }\n        }\n    }\n\n    renderer.render();\n    window.requestAnimationFrame(frame);\n}\n\nwindow.requestAnimationFrame(frame);\n\nwindow.__roadRushStop = function () {\n    running = false;\n    window.removeEventListener(\"keydown\", onKey);\n    window.removeEventListener(\"keyup\", onKey);\n    window.__roadRushStop = null;\n};\n"
    },
    "instancedCity": {
        "title": "晨雾天际线",
        "meta": "vislite/geometry 立方体 + addInstances 一次投喂 120 栋楼，远景雾化",
        "category": "柱体",
        "camera": {
            "center": [
                0,
                0.85,
                0
            ],
            "alpha": 27,
            "beta": 42,
            "distanceMultiplier": 2.5
        },
        "highlight": {
            "hover": {
                "amount": 0.5,
                "opacity": 1
            }
        },
        "code": "var G = window.VISLite.geometry;\n\n// 一栋楼的几何只生成一次，120 栋楼共用它\nvar block = G.box(1, 1, 1);\n\nfunction rnd(seed) {\n    var s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;\n    return s - Math.floor(s);\n}\n\nvar instances = [];\n\nfor (var i = 0; i < 144; i++) {\n    var gx = (i % 12) - 5.5, gz = Math.floor(i / 12) - 5.5;\n\n    // 中间留一块广场\n    if (Math.abs(gx) < 1.7 && Math.abs(gz) < 1.7) continue;\n\n    var h = 0.45 + Math.pow(rnd(i + 1), 2.4) * 4.8;\n    var tone = h / 5.25;\n\n    instances.push({\n        position: [(gx + (rnd(i + 5) - 0.5) * 0.22) * 0.94, h / 2, (gz + (rnd(i + 9) - 0.5) * 0.22) * 0.94],\n        scale: [0.54 + rnd(i + 7) * 0.2, h, 0.54 + rnd(i + 13) * 0.2],\n        color: \"rgb(\" + Math.round(74 + 108 * tone) + \",\" + Math.round(96 + 100 * tone) + \",\" + Math.round(130 + 100 * tone) + \")\"\n    });\n}\n\nrenderer.addInstances(block, instances, { seriesIndex: 0 });\n\n// 地面与一条贯穿广场的灯带\nrenderer.addBox({ x: 0, y: -0.05, z: 0, width: 11.6, height: 0.1, depth: 11.6, color: \"rgb(25, 30, 41)\" });\nrenderer.addLine({ points: [[-4.5, 0.02, 0], [4.5, 0.02, 0]], color: \"rgba(126, 214, 255, 0.62)\", width: 3.5 });\n\n// 远景雾：远处楼体淡入背景，天际线才有纵深\nrenderer.setFog({ color: \"rgb(16, 22, 34)\", near: 7.2, far: 15.5 });\n"
    },
    "lampAssembly": {
        "title": "钢管台灯",
        "meta": "addGeometry + transform 拼装：底座、两段立柱、灯罩，灯下光斑用贴图平面",
        "category": "曲面",
        "camera": {
            "center": [
                0.1,
                1,
                0
            ],
            "alpha": 22,
            "beta": 52,
            "distanceMultiplier": 0.84
        },
        "highlight": {
            "hover": {
                "color": "#ffd9a0",
                "amount": 0.2
            },
            "select": false
        },
        "code": "var G = window.VISLite.geometry;\n\n// 零件几何各生成一次，靠 transform 摆放，不必手算每个顶点\nvar pillar = G.cylinder(0.052, 0.052, 1, 18);\nvar base = G.cylinder(0.34, 0.36, 0.04, 44);\nvar joint = G.sphere(0.075, 20, 14);\nvar shade = G.cylinder(0.13, 0.5, 0.4, 48);\nvar bulb = G.sphere(0.095, 20, 14);\n\n// 底座\nrenderer.addGeometry(base, { position: [0, 0.03, 0], color: \"rgb(62, 70, 86)\" });\n\n// 立杆（高 1 的圆柱缩到 1.02，居中摆在 0.51）\nrenderer.addGeometry(pillar, { position: [0, 0.54, 0], scale: [1, 1.02, 1], color: \"rgb(104, 116, 136)\" });\n\n// 关节球：第二段立杆的旋转轴\nrenderer.addGeometry(joint, { position: [0, 1.05, 0], color: \"rgb(204, 214, 230)\" });\n\n// 第二段立杆绕关节前倾 38°，位置与角度都由 transform 给出\nvar ARM = 38, RAD = Math.PI / 180;\nvar ex = Math.sin(ARM * RAD) * 0.62;\nvar ey = 1.05 + Math.cos(ARM * RAD) * 0.62;\n\nrenderer.addGeometry(pillar, {\n    position: [ex / 2, (1.05 + ey) / 2, 0],\n    rotation: [0, 0, -ARM],\n    scale: [1, 0.62, 1],\n    color: \"rgb(104, 116, 136)\"\n});\n\n// 灯罩：锥体本身就是尖朝上、宽口朝下\nrenderer.addGeometry(shade, { position: [ex, ey + 0.06, 0], color: \"rgb(228, 174, 90)\" });\n\n// 灯泡：藏在罩口内侧，兼作暖光光源\nrenderer.addGeometry(bulb, { position: [ex, ey - 0.1, 0], color: \"rgb(255, 238, 196)\" });\n\n// 地面：一块薄板，顶面对齐 y=0\nrenderer.addBox({ x: 0, y: -0.015, z: 0, width: 2.05, height: 0.03, depth: 2.05, color: \"rgb(52, 58, 72)\" });\n\n// 径向渐变贴图：plane 默认朝 +z，绕 X 转 -90° 才朝上\nfunction radialTexture(stops) {\n    var canvas = document.createElement(\"canvas\");\n    canvas.width = canvas.height = 256;\n    var ctx = canvas.getContext(\"2d\");\n    var grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);\n\n    for (var s = 0; s < stops.length; s++) grad.addColorStop(stops[s][0], stops[s][1]);\n\n    ctx.fillStyle = grad;\n    ctx.fillRect(0, 0, 256, 256);\n\n    return canvas;\n}\n\n// 灯罩漏下来的暖光\nrenderer.addGeometry(G.plane(1.7, 1.7, 1, 1), {\n    position: [ex, 0.024, 0],\n    rotation: [-90, 0, 0],\n    texture: radialTexture([[0, \"rgba(255, 200, 126, 0.85)\"], [0.45, \"rgba(255, 186, 110, 0.3)\"], [1, \"rgba(255, 180, 100, 0)\"]])\n});\n\n// 主光略偏暖、环境光压低，让立柱和灯罩的明暗拉开\nrenderer.setLight({ ambient: 0.42, intensity: 0.78, color: [1, 0.96, 0.9] });\n\n// 按包围盒自动取景，模型再高也不会出画面\n// 取景：模型本身很小，先按包围盒框住，再把镜头收紧到台灯中段\nrenderer.fitView(1.05);\n"
    },
    "bars": {
        "title": "八棱柱阵列",
        "meta": "16 根八棱柱 + 顶部散点，多面反光",
        "category": "柱体",
        "camera": {
            "center": [
                0,
                0.62,
                0
            ],
            "alpha": 30,
            "beta": 45,
            "distanceMultiplier": 1.34
        },
        "code": "var G = window.VISLite.geometry;\n\n// 一根八棱柱的几何只生成一次，其余柱子靠 scale / position 摆放\nvar prism = G.cylinder(0.34, 0.34, 1, 8);\n\nvar palette = [\n    \"rgb(62, 122, 186)\", \"rgb(92, 78, 198)\", \"rgb(0, 156, 126)\",\n    \"rgb(216, 174, 96)\", \"rgb(198, 94, 70)\"\n];\n\n// 八棱柱阵列：棱面多、反光碎，轮廓和方柱、圆柱都不一样\nfor (var i = 0; i < 4; i++) {\n    for (var j = 0; j < 4; j++) {\n        var h = 0.35 + ((i * 5 + j * 3) % 7) / 7 * 1.05;\n        var x = (i - 1.5) * 0.9;\n        var z = (j - 1.5) * 0.9;\n\n        // 几何中心在原点，抬到 h/2 柱底才贴地\n        renderer.addGeometry(prism, {\n            position: [x, h / 2, z],\n            scale: [1, h, 1],\n            color: palette[(i + j) % palette.length],\n            seriesIndex: i, dataIndex: j\n        });\n\n        renderer.addPoint({\n            x: x, y: h + 0.02, z: z,\n            size: 6 + (i + j) % 2 * 2,\n            color: \"#f8fafc\",\n            seriesIndex: i, dataIndex: j\n        });\n    }\n}\n"
    },
    "points": {
        "title": "星尘漩涡",
        "meta": "5700 颗星点组成双旋臂与核球，核黄白、臂冷蓝、夹杂电离氢区",
        "category": "散点",
        "camera": {
            "center": [
                0,
                0,
                0
            ],
            "alpha": 46,
            "beta": 18,
            "distanceMultiplier": 1.2
        },
        "code": "\n// 星尘漩涡：两条旋臂 + 核球，颜色由核的黄白过渡到臂的冷蓝\nvar N = 5200;\n\nfunction rnd(i, k) {\n    var v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;\n    return v - Math.floor(v);\n}\n\nfunction mix(a, b, k) {\n    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];\n}\n\nfunction rgb(c, alpha) {\n    var s = \"rgb(\" + Math.round(c[0]) + \",\" + Math.round(c[1]) + \",\" + Math.round(c[2]) + \")\";\n    return s;\n}\n\nvar CORE = [255, 244, 208];\nvar ARM = [150, 192, 255];\nvar KNOT = [255, 148, 190];\n\nfor (var i = 0; i < N; i++) {\n    var u = rnd(i, 1);\n    var v = rnd(i, 2);\n    var w = rnd(i, 3);\n\n    var r = Math.pow(u, 0.62) * 2.55;\n    var t = r / 2.55;\n\n    var arm = (i % 2) * Math.PI;\n    var spread = 0.55 * (0.22 + t * 1.05);\n    var th = arm + r * 1.95 + (v - 0.5) * spread;\n\n    var jitter = (w - 0.5) * 0.66 * (1 - t * 0.7);\n\n    var x = Math.cos(th) * r + jitter;\n    var z = Math.sin(th) * r + jitter;\n    var y = (w - 0.5) * 0.92 * (1 - t * 0.75);\n\n    var col = mix(CORE, ARM, Math.pow(t, 0.5));\n\n    // 少量粉色电离氢区，打散机械感\n    var knot = rnd(i, 4);\n\n    if (knot > 0.955 && t > 0.3) {\n        col = mix(col, KNOT, 0.55);\n    }\n\n    renderer.addPoint({\n        x: x, y: y, z: z,\n        size: 2.6 + 4.2 * (1 - t),\n        color: rgb(col)\n    });\n}\n\n// 核球：更亮更密的一小团\nfor (var j = 0; j < 520; j++) {\n    var a = rnd(j, 5) * Math.PI * 2;\n    var rr = Math.pow(rnd(j, 6), 1.6) * 0.42;\n    var hh = (rnd(j, 7) - 0.5) * 0.3 * (1 - rr / 0.42);\n\n    renderer.addPoint({\n        x: Math.cos(a) * rr,\n        y: hh,\n        z: Math.sin(a) * rr,\n        size: 5.4 + 4 * (1 - rr / 0.42),\n        color: \"rgb(255, 250, 226)\"\n    });\n}\n"
    },
    "surface": {
        "title": "起伏绸缎",
        "meta": "60×60 网格，深海到象牙的渐层，法线光照出丝光",
        "category": "曲面",
        "camera": {
            "center": [
                0,
                0.1,
                0
            ],
            "alpha": 32,
            "beta": 34,
            "distanceMultiplier": 2.2
        },
        "code": "\nvar N = 60, SPAN = 3.6;\nvar x = [], z = [], values = [], colors = [];\n\nfunction h(px, pz) {\n    return 0.40 * Math.sin(px * 2.1 + 0.5) * Math.cos(pz * 1.8)\n        + 0.22 * Math.sin(px * 3.9 - pz * 2.9 + 1.1)\n        + 0.10 * Math.cos(px * 6.2 + pz * 4.8);\n}\n\nvar STOPS = [\n    [0.06, 0.17, 0.24],\n    [0.11, 0.42, 0.55],\n    [0.31, 0.76, 0.76],\n    [0.72, 0.95, 0.92],\n    [0.95, 0.99, 0.98]\n];\n\nfunction tone(t) {\n    t = Math.max(0, Math.min(1, t));\n    var p = t * (STOPS.length - 1);\n    var i = Math.min(STOPS.length - 2, Math.floor(p));\n    var k = p - i;\n    var a = STOPS[i], b = STOPS[i + 1];\n    var r = a[0] + (b[0] - a[0]) * k;\n    var g = a[1] + (b[1] - a[1]) * k;\n    var bl = a[2] + (b[2] - a[2]) * k;\n    return \"rgb(\" + Math.round(255 * r) + \",\" + Math.round(255 * g) + \",\" + Math.round(255 * bl) + \")\";\n}\n\nfor (var i = 0; i < N; i++) {\n    x.push(-SPAN + 2 * SPAN * i / (N - 1));\n}\n\nfor (var j = 0; j < N; j++) {\n    z.push(-SPAN + 2 * SPAN * j / (N - 1));\n}\n\nfor (var j = 0; j < N; j++) {\n    var rowV = [], rowC = [];\n\n    for (var i = 0; i < N; i++) {\n        var v = h(x[i], z[j]);\n        rowV.push(v);\n\n        // 顶点色只按海拔取，明暗交给 addSurface 算出的法线\n        var dx = h(x[i] + 0.05, z[j]) - h(x[i] - 0.05, z[j]);\n        var dz = h(x[i], z[j] + 0.05) - h(x[i], z[j] - 0.05);\n        var t = -0.10 + 0.94 * (v + 0.52) / 1.05;\n\n        rowC.push(tone(t));\n    }\n\n    values.push(rowV);\n    colors.push(rowC);\n}\n\nrenderer.addSurface({ x: x, z: z, values: values, colors: colors, opacity: 1 });\n"
    },
    "line": {
        "title": "光纤束",
        "meta": "34 股细线蜿蜒交织，端部发光、中段偏青",
        "category": "折线",
        "camera": {
            "center": [
                0,
                0.1,
                0
            ],
            "alpha": 26,
            "beta": 30,
            "distanceMultiplier": 1.26
        },
        "code": "\nvar STRANDS = 34, SEG = 110;\n\nfor (var s = 0; s < STRANDS; s++) {\n    var k = s / (STRANDS - 1);\n    var phase = k * Math.PI * 1.7;\n    var spread = 0.28 + 0.62 * Math.abs(k - 0.5) * 2;\n    var points = [], colors = [];\n\n    for (var i = 0; i <= SEG; i++) {\n        var t = i / SEG;\n        var px = -3.1 + 6.2 * t;\n        var twist = t * Math.PI * 2.1 + phase;\n\n        var py = 0.42 * Math.sin(px * 1.15 + phase) * (0.55 + 0.45 * Math.cos(t * Math.PI))\n            + 1.05 * Math.cos(twist) * spread;\n        var pz = 1.05 * Math.sin(twist) * spread + 0.24 * Math.cos(px * 0.85 + phase * 0.6) * (0.4 + spread);\n\n        points.push([px, py, pz]);\n\n        // 端部更亮，中段偏青，像光线在束内游走\n        var glow = 0.35 + 0.65 * Math.cos(Math.PI * (t - 0.5));\n\n        colors.push(\"rgb(\" + Math.round(96 + 140 * glow) + \",\" + Math.round(196 + 50 * glow) + \",\" + Math.round(232 + 18 * glow) + \")\");\n    }\n\n    renderer.addLine({ points: points, colors: colors, width: 2 });\n}\n\nrenderer.addLine({\n    points: [[-3.25, 0, 0], [3.25, 0, 0]],\n    color: \"rgba(120, 200, 225, 0.28)\",\n    width: 1\n});\n"
    },
    "sphere": {
        "title": "球面参数曲面",
        "meta": "vislite 球体几何，顶点色按纬度渐变",
        "category": "球体",
        "camera": {
            "center": [
                0,
                0,
                0
            ],
            "alpha": 18,
            "beta": 38,
            "distanceMultiplier": 0.74
        },
        "code": "var G = window.VISLite.geometry;\n\n// 球面本身交给 vislite/geometry，这里只负责按纬度上色\nvar body = G.sphere(1.25, 112, 56);\n\n// 连续色带：底部深海蓝 → 青蓝 → 青 → 顶端冷白\nvar STOPS = [\n    [0.04, 0.07, 0.18],\n    [0.07, 0.26, 0.55],\n    [0.10, 0.62, 0.78],\n    [0.55, 0.93, 0.97],\n    [0.94, 0.99, 1.00]\n];\n\nfunction ramp(t) {\n    t = Math.max(0, Math.min(1, t)) * (STOPS.length - 1);\n    var s = Math.min(Math.floor(t), STOPS.length - 2);\n    var k = t - s;\n    var a = STOPS[s], b = STOPS[s + 1];\n    var c = [0, 0, 0];\n\n    for (var i = 0; i < 3; i++) {\n        c[i] = Math.round((a[i] + (b[i] - a[i]) * k) * 255);\n    }\n\n    return \"rgb(\" + c[0] + \",\" + c[1] + \",\" + c[2] + \")\";\n}\n\n// 顶点色取纬度，顶极饱和更快，高光带更集中\nfunction tone(y) {\n    return Math.pow(Math.max(0, Math.min(1, (y / 1.25 + 1) / 2)), 0.82);\n}\n\nvar pos = body.position, nor = body.normal, idx = body.index;\nvar vertices = [], normals = [], colors = [];\n\nfor (var k = 0; k < idx.length; k++) {\n    var v = idx[k] * 3;\n    var p = [pos[v], pos[v + 1], pos[v + 2]];\n\n    vertices.push(p);\n    normals.push([nor[v], nor[v + 1], nor[v + 2]]);\n    colors.push(ramp(tone(p[1])));\n}\n\n// 法线来自几何，光照由渲染器统一算，示例不再自己压色\nrenderer.addMesh({ vertices: vertices, normals: normals, colors: colors, opacity: 1 });\n"
    },
    "torusKnot": {
        "title": "环面结",
        "meta": "geometry.torusKnot 生成三叶结，三份旋转叠加",
        "category": "曲面",
        "camera": {
            "center": [
                0,
                0,
                0
            ],
            "alpha": 32,
            "beta": 34,
            "distanceMultiplier": 1
        },
        "code": "var G = window.VISLite.geometry;\n\n// 环面结的路径本身由 vislite/geometry 生成：(p=2, q=3) 的三叶结\nvar knot = G.torusKnot(1.05, 0.2, 200, 16);\n\n// 同一根结换三个姿态叠起来，像一组互相穿过的金属环\nrenderer.addGeometry(knot, { color: \"rgb(48, 132, 220)\" });\nrenderer.addGeometry(knot, {\n    color: \"rgb(226, 176, 74)\",\n    rotation: [0, 0, 90],\n    scale: [0.76, 0.76, 0.76]\n});\nrenderer.addGeometry(knot, {\n    color: \"rgb(214, 90, 120)\",\n    rotation: [90, 0, 0],\n    scale: [0.54, 0.54, 0.54]\n});\n\nrenderer.addAxes({\n    x: { min: -1.6, max: 1.6, ticks: 5, label: \"X\" },\n    y: { min: -1.6, max: 1.6, ticks: 5, label: \"Y\" },\n    z: { min: -1.6, max: 1.6, ticks: 5, label: \"Z\" }\n});\n"
    },
    "globeRoutes": {
        "title": "地球航线 · 经纬网",
        "meta": "半透明球体 + 经纬线 + 8 条大圆飞线",
        "category": "球体",
        "camera": {
            "center": [
                0,
                0,
                0
            ],
            "alpha": 18,
            "beta": 40,
            "distanceMultiplier": 1.06
        },
        "code": "var radius = 1.36;\n\nfunction spherePoint(theta, phi, r) {\n    return [\n        Math.sin(theta) * Math.cos(phi) * r,\n        Math.cos(theta) * r,\n        Math.sin(theta) * Math.sin(phi) * r\n    ];\n}\n\n// 球面本身由 vislite/geometry 生成，经纬线是叠在上面的参数曲线\nrenderer.addGeometry(VISLite.geometry.sphere(radius, 150, 150), {\n    color: \"#3f7dd6\",\n    opacity: 0.52,\n    seriesIndex: 0\n});\n\nfor (var lat = -75; lat <= 75; lat += 15) {\n    var points = [];\n    for (var i = 0; i <= 96; i++) {\n        points.push(spherePoint((90 - lat) / 180 * Math.PI, i / 96 * Math.PI * 2, radius + 0.035));\n    }\n    renderer.addLine({\n        points: points,\n        color: lat === 0 ? \"rgba(34, 211, 238, 0.96)\" : \"rgba(147, 197, 253, 0.66)\",\n        opacity: 0.92,\n        seriesIndex: 1\n    });\n}\n\nfor (var lon = 0; lon < 180; lon += 15) {\n    var points = [];\n    for (var i = 0; i <= 72; i++) {\n        points.push(spherePoint(i / 72 * Math.PI, lon / 180 * Math.PI, radius + 0.035));\n    }\n    renderer.addLine({\n        points: points,\n        color: \"rgba(147, 197, 253, 0.66)\",\n        opacity: 0.92,\n        seriesIndex: 1\n    });\n}\n\nvar cities = [\n    [31.2, 121.5], [40.7, -74.0], [51.5, -0.1], [35.7, 139.7],\n    [1.35, 103.8], [-33.9, 151.2], [19.1, 72.9], [-23.5, -46.6]\n];\n\nfunction cityDir(city) {\n    var lat = city[0] / 180 * Math.PI;\n    var lon = city[1] / 180 * Math.PI;\n    return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];\n}\n\nfunction cityPoint(city, r) {\n    var dir = cityDir(city);\n    return [dir[0] * r, dir[1] * r, dir[2] * r];\n}\n\nfor (var i = 0; i < cities.length; i++) {\n    var p = cityPoint(cities[i], radius + 0.06);\n    renderer.addPoint({\n        x: p[0], y: p[1], z: p[2],\n        size: 8,\n        color: \"#fde047\",\n        seriesIndex: 2,\n        dataIndex: i\n    });\n}\n\n// 航线走球面大圆（slerp），不能用两点线性插值：\n// 出发地和目的地接近对跖时插值会穿过球心，归一化后方向乱跳，弧线会甩到球外面去\nfor (var i = 0; i < cities.length; i++) {\n    var a0 = cityDir(cities[i]);\n    var a1 = cityDir(cities[(i + 3) % cities.length]);\n\n    var dot = Math.max(-1, Math.min(1, a0[0] * a1[0] + a0[1] * a1[1] + a0[2] * a1[2]));\n    var omega = Math.acos(dot);\n    var sinOmega = Math.sin(omega) || 1e-6;\n\n    var arc = [];\n\n    for (var k = 0; k <= 48; k++) {\n        var t = k / 48;\n        var w0 = Math.sin((1 - t) * omega) / sinOmega;\n        var w1 = Math.sin(t * omega) / sinOmega;\n\n        var dx = a0[0] * w0 + a1[0] * w1;\n        var dy = a0[1] * w0 + a1[1] * w1;\n        var dz = a0[2] * w0 + a1[2] * w1;\n\n        var length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;\n        // 弧高随两点夹角变化，跨半球的航线抬得更高\n        var lift = radius + 0.04 + 0.16 * Math.sin(Math.PI * t) * (omega / Math.PI);\n\n        arc.push([dx / length * lift, dy / length * lift, dz / length * lift]);\n    }\n\n    renderer.addLine({\n        points: arc,\n        color: i % 2 ? \"rgba(34, 211, 238, 0.9)\" : \"rgba(244, 114, 182, 0.96)\",\n        opacity: 0.92,\n        seriesIndex: 3,\n        dataIndex: i\n    });\n}\n"
    },
    "contourMap": {
        "title": "地形等高线",
        "meta": "曲面地形 + 9 层等高线贴合",
        "category": "折线",
        "camera": {
            "center": [
                0,
                0.5,
                0
            ],
            "alpha": 30,
            "beta": 52,
            "distanceMultiplier": 1.1
        },
        "code": "// 地形等高线：先铺一层起伏曲面，再用 marching squares 抽出等高线贴在曲面上\nvar N = 68, X0 = -2.3, X1 = 2.3, CELL = (X1 - X0) / 67;\n\nfunction field(x, z) {\n    var h = 1.32 * Math.exp(-((x + 0.72) * (x + 0.72) + (z - 0.18) * (z - 0.18)) / 0.62);\n    h += 1.02 * Math.exp(-((x - 0.86) * (x - 0.86) + (z + 0.5) * (z + 0.5)) / 0.95);\n    h += 0.28 * Math.exp(-((x - 0.05) * (x - 0.05) + (z + 1.5) * (z + 1.5)) / 1.5);\n    return h;\n}\n\nfunction terrainColor(y) {\n    var t = Math.max(0, Math.min(1, y / 1.45));\n    var r = Math.round(16 + 42 * t), g = Math.round(36 + 116 * t), b = Math.round(58 + 96 * t);\n\n    return \"rgb(\" + r + \",\" + g + \",\" + b + \")\";\n}\n\nvar xs = [], zs = [], values = [];\n\nfor (var i = 0; i < N; i++) {\n    xs.push(X0 + CELL * i);\n    zs.push(X0 + CELL * i);\n}\n\nfor (var zi = 0; zi < N; zi++) {\n    var row = [];\n\n    for (var xi = 0; xi < N; xi++) row.push(field(xs[xi], zs[zi]));\n    values.push(row);\n}\n\nrenderer.addSurface({\n    x: xs, z: zs, values: values,\n    color: function (x, y, z) { return terrainColor(y); }\n});\n\nvar LEVELS = 9, MAXH = 1.5, segs = [];\n\nfunction cut(hits, level, va, vb, ax, az, bx, bz) {\n    if ((va - level) * (vb - level) < 0) {\n        var k = (level - va) / (vb - va);\n        hits.push([ax + (bx - ax) * k, level, az + (bz - az) * k]);\n    }\n}\n\nfor (var li = 1; li <= LEVELS; li++) {\n    var level = MAXH * li / (LEVELS + 1);\n\n    for (var r2 = 0; r2 < N - 1; r2++) {\n        for (var c2 = 0; c2 < N - 1; c2++) {\n            var v00 = values[r2][c2], v01 = values[r2][c2 + 1];\n            var v10 = values[r2 + 1][c2], v11 = values[r2 + 1][c2 + 1];\n            var hits = [];\n\n            cut(hits, level, v00, v01, xs[c2], zs[r2], xs[c2 + 1], zs[r2]);\n            cut(hits, level, v01, v11, xs[c2 + 1], zs[r2], xs[c2 + 1], zs[r2 + 1]);\n            cut(hits, level, v11, v10, xs[c2 + 1], zs[r2 + 1], xs[c2], zs[r2 + 1]);\n            cut(hits, level, v10, v00, xs[c2], zs[r2 + 1], xs[c2], zs[r2]);\n\n            if (hits.length === 2) segs.push({ level: level, seg: hits });\n            else if (hits.length === 4) {\n                segs.push({ level: level, seg: [hits[0], hits[1]] });\n                segs.push({ level: level, seg: [hits[2], hits[3]] });\n            }\n        }\n    }\n}\n\nfunction key(p) {\n    return Math.round(p[0] * 1000) + \":\" + Math.round(p[2] * 1000);\n}\n\nvar chains = [];\n\nfor (var li2 = 1; li2 <= LEVELS; li2++) {\n    var lv = MAXH * li2 / (LEVELS + 1);\n    var pool = {};\n\n    for (var si = 0; si < segs.length; si++) {\n        var item = segs[si];\n        if (Math.abs(item.level - lv) > 1e-6) continue;\n\n        (pool[key(item.seg[0])] = pool[key(item.seg[0])] || []).push(item.seg[1]);\n        (pool[key(item.seg[1])] = pool[key(item.seg[1])] || []).push(item.seg[0]);\n    }\n\n    for (var startKey in pool) {\n        if (!pool[startKey].length) continue;\n\n        var first = pool[startKey].pop();\n        var path = [[Number(startKey.split(\":\")[0]) / 1000, lv, Number(startKey.split(\":\")[1]) / 1000], first];\n        var cursor = key(first);\n\n        while (pool[cursor] && pool[cursor].length) {\n            var cand = pool[cursor][pool[cursor].length - 1];\n            var last = path[path.length - 1];\n\n            // 步长限制：超过两格说明接错了分支，就此收尾，避免拉出穿场长线\n            if (Math.abs(cand[0] - last[0]) + Math.abs(cand[2] - last[2]) > CELL * 2.2) break;\n\n            pool[cursor].pop();\n            path.push(cand);\n            cursor = key(cand);\n        }\n\n        if (path.length > 2) chains.push({ level: lv, points: path });\n    }\n}\n\nfor (var ci = 0; ci < chains.length; ci++) {\n    var bright = 0.42 + 0.58 * chains[ci].level / 1.5;\n    var pts = [], color = \"rgba(\" + Math.round(255 * bright) + \",\" + Math.round(228 * bright) + \",\" + Math.round(148 * bright) + \", 0.95)\";\n\n    for (var pi = 0; pi < chains[ci].points.length; pi++) {\n        var p = chains[ci].points[pi];\n        pts.push([p[0], p[1] + 0.016, p[2]]);\n    }\n\n    renderer.addLine({ points: pts, color: color, seriesIndex: ci });\n}"
    },
    "molecule": {
        "title": "球棍分子模型",
        "meta": "平滑光照球体 + 埋入式化学键，碳青氧红",
        "category": "球体",
        "camera": {
            "center": [
                0,
                0.3,
                0
            ],
            "alpha": 24,
            "beta": 42,
            "distanceMultiplier": 0.86
        },
        "highlight": {
            "hover": {
                "opacity": 0.72
            },
            "select": false
        },
        "code": "var G = window.VISLite.geometry;\n\n// 球棍模型：球体与化学键都来自 vislite/geometry，光照由渲染器按法线算\nvar atomBall = G.sphere(1, 48, 24);\n\nvar CARBON = \"rgb(58, 186, 224)\", OXYGEN = \"rgb(248, 112, 124)\";\nvar atoms = [\n    [0, 1.0, 0, 0.42, CARBON],\n    [-1.06, 0.42, 0.22, 0.34, CARBON],\n    [1.06, 0.38, -0.26, 0.34, CARBON],\n    [0.02, 0.36, 1.14, 0.3, OXYGEN],\n    [-1.62, -0.34, 0.42, 0.3, OXYGEN]\n];\n\nvar links = [[0, 1], [0, 2], [0, 3], [1, 4]];\n\n// 化学棍：tube 直接吃一条 A→B 的路径，两端伸到球心附近，管口埋进球里\nfor (var b = 0; b < links.length; b++) {\n    var a = atoms[links[b][0]], c = atoms[links[b][1]];\n    var dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2];\n    var len = Math.sqrt(dx * dx + dy * dy + dz * dz);\n    var ux = dx / len, uy = dy / len, uz = dz / len;\n\n    var from = [a[0] + ux * a[3] * 0.66, a[1] + uy * a[3] * 0.66, a[2] + uz * a[3] * 0.66];\n    var to = [c[0] - ux * c[3] * 0.66, c[1] - uy * c[3] * 0.66, c[2] - uz * c[3] * 0.66];\n\n    renderer.addGeometry(G.tube([from, to], 0.058, 1, 12), { color: \"rgb(214, 228, 242)\" });\n}\n\n// 原子：同一个单位球按半径缩放\nfor (var m = 0; m < atoms.length; m++) {\n    var at = atoms[m];\n\n    renderer.addGeometry(atomBall, {\n        position: [at[0], at[1], at[2]],\n        scale: [at[3], at[3], at[3]],\n        color: at[4]\n    });\n}\n"
    }
};

    var LIST = Object.keys(EXAMPLES).map(function (id) {
        return {
            id: id,
            title: EXAMPLES[id].title,
            meta: EXAMPLES[id].meta,
            category: EXAMPLES[id].category
        };
    });

    function get(id) {
        return EXAMPLES[id] || EXAMPLES.bars;
    }

    function stop() {
        if (window.__renderer3dSceneStop) {
            try { window.__renderer3dSceneStop(); } catch (error) { /* 场景清理失败不阻断重跑 */ }
            window.__renderer3dSceneStop = null;
        }
        if (window.__roadRushStop) {
            try { window.__roadRushStop(); } catch (error) { /* 旧示例的清理钩子 */ }
            window.__roadRushStop = null;
        }
    }

    function build(renderer, id, code) {
        var source = code == null ? get(id).code : code;
        stop();
        (new Function("renderer", source))(renderer);
    }

    function fullCode(id, sceneCode) {
        var example = get(id);
        var camera = example.camera || {};
        var source = sceneCode == null ? example.code : sceneCode;

        return [
            "var Renderer3D = window.VISLiteRenderer3D.Renderer3D;",
            "",
            "var renderer = new Renderer3D(stage, {",
            "    width: stage.clientWidth,",
            "    height: stage.clientHeight,",
            "    dpr: window.devicePixelRatio || 1,",
            "    camera: {",
            "        center: [" + (camera.center || [0, 0.4, 0]).join(", ") + "],",
            "        alpha: " + (camera.alpha == null ? 30 : camera.alpha) + ",",
            "        beta: " + (camera.beta == null ? 45 : camera.beta) + ",",
            "        distance: 5.2,",
            "        projection: \"" + (camera.projection || "perspective") + "\",",
            "        orthoSize: " + (camera.orthoSize == null ? 2.5 : camera.orthoSize),
            "    }",
            "});",
            "",
            "renderer.begin();",
            "",
            source,
            "",
            "renderer.render();"
        ].join("\n");
    }

    window.Renderer3DExamples = {
        list: LIST,
        examples: EXAMPLES,
        get: get,
        build: build,
        stop: stop,
        fullCode: fullCode
    };
}());
