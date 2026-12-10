/* 编辑器场景工厂：默认场景、基础图元、复制/删除与导出过滤。
   这里只处理 ModelAsset 数据，不碰 DOM / 渲染器，方便单测。 */

const PI = Math.PI;
const TWO_PI = Math.PI * 2;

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

/** 相机朝 -Z，返回让相机看向 target 的四元数。 */
export function lookAtQuat(eye, target, up = [0, 1, 0]) {
    const z = normalize3([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
    let x = cross3(up, z);
    if (Math.hypot(x[0], x[1], x[2]) < 1e-4) x = [1, 0, 0];
    x = normalize3(x);
    const y = normalize3(cross3(z, x));
    return quatFromMatrix([
        x[0], x[1], x[2], 0,
        y[0], y[1], y[2], 0,
        z[0], z[1], z[2], 0,
        0, 0, 0, 1
    ]);
}

function uniqueId(model, base) {
    const ids = new Set((model.nodes || []).map((node) => node.id));
    let id = base;
    let index = 1;
    while (ids.has(id)) {
        id = `${base}.${String(index).padStart(3, "0")}`;
        index += 1;
    }
    return id;
}

function uniqueName(model, base) {
    const names = new Set((model.nodes || []).map((node) => node.name).filter(Boolean));
    if (!names.has(base)) return base;
    let index = 1;
    while (names.has(`${base}.${String(index).padStart(3, "0")}`)) index += 1;
    return `${base}.${String(index).padStart(3, "0")}`;
}

function meshId(model) {
    const ids = new Set((model.meshes || []).map((mesh) => mesh.id));
    let index = model.meshes ? model.meshes.length : 0;
    let id = `mesh-${index}`;
    while (ids.has(id)) {
        index += 1;
        id = `mesh-${index}`;
    }
    return id;
}

function quadFace(center, u, v, normal) {
    const halfU = [u[0] / 2, u[1] / 2, u[2] / 2];
    const halfV = [v[0] / 2, v[1] / 2, v[2] / 2];
    const points = [
        [center[0] - halfU[0] - halfV[0], center[1] - halfU[1] - halfV[1], center[2] - halfU[2] - halfV[2]],
        [center[0] + halfU[0] - halfV[0], center[1] + halfU[1] - halfV[1], center[2] + halfU[2] - halfV[2]],
        [center[0] + halfU[0] + halfV[0], center[1] + halfU[1] + halfV[1], center[2] + halfU[2] + halfV[2]],
        [center[0] - halfU[0] + halfV[0], center[1] - halfU[1] + halfV[1], center[2] - halfU[2] + halfV[2]]
    ];
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    return { points, normal, uvs };
}

function cubeGeometry() {
    const faces = [
        { center: [0.5, 0, 0], u: [0, 0, -1], v: [0, 1, 0], normal: [1, 0, 0] },
        { center: [-0.5, 0, 0], u: [0, 0, 1], v: [0, 1, 0], normal: [-1, 0, 0] },
        { center: [0, 0.5, 0], u: [1, 0, 0], v: [0, 0, -1], normal: [0, 1, 0] },
        { center: [0, -0.5, 0], u: [1, 0, 0], v: [0, 0, 1], normal: [0, -1, 0] },
        { center: [0, 0, 0.5], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1] },
        { center: [0, 0, -0.5], u: [-1, 0, 0], v: [0, 1, 0], normal: [0, 0, -1] }
    ];
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    faces.forEach((face, faceIndex) => {
        const data = quadFace(face.center, face.u, face.v, face.normal);
        const base = faceIndex * 4;
        data.points.forEach((point, pointIndex) => {
            positions.push(...point);
            normals.push(...face.normal);
            uvs.push(...data.uvs[pointIndex]);
        });
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    return {
        attributes: {
            POSITION: new Float32Array(positions),
            NORMAL: new Float32Array(normals),
            TEXCOORD_0: new Float32Array(uvs)
        },
        indices: new Uint32Array(indices)
    };
}

function planeGeometry(size = 1) {
    const half = size / 2;
    return {
        attributes: {
            POSITION: new Float32Array([
                -half, 0, -half,
                half, 0, -half,
                half, 0, half,
                -half, 0, half
            ]),
            NORMAL: new Float32Array([
                0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0
            ]),
            TEXCOORD_0: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1])
        },
        indices: new Uint32Array([0, 2, 1, 0, 3, 2])
    };
}

function sphereGeometry(radius = 0.5, segments = 32, rings = 16) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    for (let y = 0; y <= rings; y += 1) {
        const v = y / rings;
        const theta = v * PI;
        const sinTheta = Math.sin(theta);
        const cosTheta = Math.cos(theta);
        for (let x = 0; x <= segments; x += 1) {
            const u = x / segments;
            const phi = u * TWO_PI;
            const nx = sinTheta * Math.cos(phi);
            const ny = cosTheta;
            const nz = sinTheta * Math.sin(phi);
            positions.push(nx * radius, ny * radius, nz * radius);
            normals.push(nx, ny, nz);
            uvs.push(u, 1 - v);
        }
    }
    for (let y = 0; y < rings; y += 1) {
        for (let x = 0; x < segments; x += 1) {
            const a = y * (segments + 1) + x;
            const b = a + segments + 1;
            indices.push(a, a + 1, b, a + 1, b + 1, b);
        }
    }
    return {
        attributes: {
            POSITION: new Float32Array(positions),
            NORMAL: new Float32Array(normals),
            TEXCOORD_0: new Float32Array(uvs)
        },
        indices: new Uint32Array(indices)
    };
}

function cylinderGeometry(radius = 0.5, height = 1, segments = 32) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const halfHeight = height / 2;

    for (let i = 0; i <= segments; i += 1) {
        const u = i / segments;
        const angle = u * TWO_PI;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        positions.push(x, -halfHeight, z, x, halfHeight, z);
        normals.push(Math.cos(angle), 0, Math.sin(angle), Math.cos(angle), 0, Math.sin(angle));
        uvs.push(u, 0, u, 1);
    }
    for (let i = 0; i < segments; i += 1) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }

    const topCenter = positions.length / 3;
    positions.push(0, halfHeight, 0);
    normals.push(0, 1, 0);
    uvs.push(0.5, 0.5);
    const topRing = positions.length / 3;
    for (let i = 0; i <= segments; i += 1) {
        const u = i / segments;
        const angle = u * TWO_PI;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        positions.push(x, halfHeight, z);
        normals.push(0, 1, 0);
        uvs.push(0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5);
    }
    for (let i = 0; i < segments; i += 1) {
        indices.push(topCenter, topRing + i + 1, topRing + i);
    }

    const bottomCenter = positions.length / 3;
    positions.push(0, -halfHeight, 0);
    normals.push(0, -1, 0);
    uvs.push(0.5, 0.5);
    const bottomRing = positions.length / 3;
    for (let i = 0; i <= segments; i += 1) {
        const u = i / segments;
        const angle = u * TWO_PI;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        positions.push(x, -halfHeight, z);
        normals.push(0, -1, 0);
        uvs.push(0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5);
    }
    for (let i = 0; i < segments; i += 1) {
        indices.push(bottomCenter, bottomRing + i, bottomRing + i + 1);
    }

    return {
        attributes: {
            POSITION: new Float32Array(positions),
            NORMAL: new Float32Array(normals),
            TEXCOORD_0: new Float32Array(uvs)
        },
        indices: new Uint32Array(indices)
    };
}

const PRIMITIVES = {
    cube: { label: "Cube", geometry: cubeGeometry, y: 0.5 },
    plane: { label: "Plane", geometry: () => planeGeometry(1), y: 0 },
    sphere: { label: "Sphere", geometry: () => sphereGeometry(), y: 0.5 },
    cylinder: { label: "Cylinder", geometry: () => cylinderGeometry(), y: 0.5 }
};

export const PRIMITIVE_KINDS = Object.keys(PRIMITIVES);

export function isHelperNode(node) {
    return Boolean(node && node.editorHelper);
}

export function helperLabel(node) {
    if (!node || !node.editorHelper) return "";
    return node.editorHelper === "camera" ? "Camera" : node.editorHelper === "light" ? "Light" : "Ground";
}

function defaultMaterial(name) {
    return {
        name,
        baseColorFactor: [0.72, 0.74, 0.78, 1],
        metallicFactor: 0,
        roughnessFactor: 0.45,
        alphaMode: "OPAQUE"
    };
}

function groundMesh() {
    const geometry = planeGeometry(24);
    return {
        id: "mesh-ground",
        name: "Ground",
        primitives: [{
            ...geometry,
            mode: "triangles",
            material: 0
        }]
    };
}

/** 新场景：不含模型对象，但带场景辅助相机、灯光和地面。 */
export function createDefaultScene() {
    const cameraPosition = [2.2, 1.8, 1.2];
    const lightPosition = [-1.6, 2.4, 0.6];
    return {
        assetVersion: "1.0",
        nodes: [
            {
                id: "Camera",
                name: "Camera",
                editorHelper: "camera",
                translation: cameraPosition,
                rotation: lookAtQuat(cameraPosition, [0, 0.5, 0]),
                camera: { fov: 50, near: 0.1, far: 1000 }
            },
            {
                id: "Light",
                name: "Light",
                editorHelper: "light",
                translation: lightPosition,
                rotation: [0, 0, 0, 1],
                light: { type: "directional", intensity: 1, color: [1, 1, 1] }
            },
            {
                id: "Ground",
                name: "Ground",
                editorHelper: "ground",
                mesh: 0,
                translation: [0, -0.01, 0],
                gridSize: 24
            }
        ],
        meshes: [groundMesh()],
        materials: [{
            name: "Ground",
            baseColorFactor: [0.055, 0.062, 0.072, 1],
            metallicFactor: 0,
            roughnessFactor: 0.92,
            alphaMode: "OPAQUE"
        }],
        textures: [],
        skins: [],
        animations: [],
        metadata: {
            upAxis: "Y",
            unit: "meter",
            generator: "Renderer3D Editor",
            editor: { defaultScene: true, gridSize: 24 }
        }
    };
}

/** 往模型里加一个基础对象，返回新建节点。 */
export function addPrimitive(model, kind, options = {}) {
    const spec = PRIMITIVES[kind];
    if (!spec) throw new Error(`不支持的基础对象：${kind}`);
    const geometry = spec.geometry();
    const name = options.name || uniqueName(model, spec.label);
    const material = defaultMaterial(`${name} Material`);
    const mesh = {
        id: meshId(model),
        name,
        primitives: [{
            ...geometry,
            mode: "triangles",
            material: model.materials.length
        }]
    };
    const node = {
        id: uniqueId(model, name),
        name,
        mesh: model.meshes.length,
        translation: options.position ? options.position.slice(0, 3) : [0, spec.y, 0]
    };
    model.meshes.push(mesh);
    model.materials.push(material);
    model.nodes.push(node);
    return node;
}

const TEXTURE_KEYS = [
    "baseColorTexture",
    "emissiveTexture",
    "normalTexture",
    "metallicRoughnessTexture",
    "occlusionTexture"
];

function identityMatrix() {
    return [
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        0, 0, 0, 1
    ];
}

function descendants(model, nodeId) {
    const children = new Map();
    (model.nodes || []).forEach((node) => {
        if (!node.parent) return;
        if (!children.has(node.parent)) children.set(node.parent, []);
        children.get(node.parent).push(node.id);
    });
    const ids = [];
    const walk = (id) => {
        ids.push(id);
        (children.get(id) || []).forEach(walk);
    };
    walk(nodeId);
    return ids;
}

function compactResources(model, remainingNodes) {
    const usedMeshes = new Set(remainingNodes.map((node) => node.mesh).filter((index) => Number.isInteger(index)));
    const meshMap = new Map();
    const newMeshes = [];
    usedMeshes.forEach((oldIndex) => {
        const mesh = model.meshes[oldIndex];
        if (!mesh) return;
        meshMap.set(oldIndex, newMeshes.length);
        newMeshes.push(mesh);
    });
    const usedMaterials = new Set();
    newMeshes.forEach((mesh) => (mesh.primitives || []).forEach((primitive) => {
        if (Number.isInteger(primitive.material)) usedMaterials.add(primitive.material);
    }));
    const materialMap = new Map();
    const newMaterials = [];
    usedMaterials.forEach((oldIndex) => {
        const material = model.materials[oldIndex];
        if (!material) return;
        materialMap.set(oldIndex, newMaterials.length);
        newMaterials.push(material);
    });
    const usedTextures = new Set();
    newMaterials.forEach((material) => {
        TEXTURE_KEYS.forEach((key) => {
            if (Number.isInteger(material[key])) usedTextures.add(material[key]);
        });
    });
    const textureMap = new Map();
    const newTextures = [];
    usedTextures.forEach((oldIndex) => {
        const texture = (model.textures || [])[oldIndex];
        if (!texture) return;
        textureMap.set(oldIndex, newTextures.length);
        newTextures.push(texture);
    });
    return { meshMap, materialMap, textureMap, newMeshes, newMaterials, newTextures };
}

function remapModelResources(model, remainingNodes, resources) {
    const { meshMap, materialMap, textureMap } = resources;
    remainingNodes.forEach((node) => {
        if (Number.isInteger(node.mesh)) {
            node.mesh = meshMap.has(node.mesh) ? meshMap.get(node.mesh) : undefined;
            if (node.mesh === undefined) delete node.mesh;
        }
    });
    resources.newMeshes.forEach((mesh) => (mesh.primitives || []).forEach((primitive) => {
        if (Number.isInteger(primitive.material)) {
            primitive.material = materialMap.has(primitive.material) ? materialMap.get(primitive.material) : undefined;
        }
    }));
    resources.newMaterials.forEach((material) => {
        TEXTURE_KEYS.forEach((key) => {
            if (Number.isInteger(material[key])) {
                material[key] = textureMap.has(material[key]) ? textureMap.get(material[key]) : undefined;
            }
        });
    });
}

function cleanupSkins(model, remainingNodes) {
    const nodeIds = new Set(remainingNodes.map((node) => node.id));
    const skinMap = new Map();
    const skins = [];
    (model.skins || []).forEach((skin, oldIndex) => {
        const oldJoints = Array.isArray(skin.joints) ? skin.joints : [];
        const joints = [];
        const inverseBindMatrices = [];
        const hasInverseBind = Array.isArray(skin.inverseBindMatrices);
        oldJoints.forEach((jointId, jointIndex) => {
            if (!nodeIds.has(jointId)) return;
            joints.push(jointId);
            if (hasInverseBind) {
                const matrix = skin.inverseBindMatrices[jointIndex];
                inverseBindMatrices.push(
                    Array.isArray(matrix) && matrix.length >= 16
                        ? matrix.slice(0, 16)
                        : identityMatrix()
                );
            }
        });
        if (!joints.length) return;
        skinMap.set(oldIndex, skins.length);
        skins.push({
            ...skin,
            joints,
            inverseBindMatrices: hasInverseBind ? inverseBindMatrices : undefined,
            skeleton: skin.skeleton && nodeIds.has(skin.skeleton) ? skin.skeleton : undefined
        });
    });
    model.skins = skins;
    remainingNodes.forEach((node) => {
        if (!Number.isInteger(node.skin)) return;
        if (skinMap.has(node.skin)) node.skin = skinMap.get(node.skin);
        else delete node.skin;
    });
}

function cleanupAnimations(model, remainingNodes) {
    const nodeIds = new Set(remainingNodes.map((node) => node.id));
    const meshNodes = new Set(remainingNodes
        .filter((node) => Number.isInteger(node.mesh) && Boolean((model.meshes || [])[node.mesh]))
        .map((node) => node.id));
    model.animations = (model.animations || []).map((animation) => ({
        ...animation,
        channels: (animation.channels || []).filter((channel) => {
            if (!nodeIds.has(channel.node)) return false;
            return channel.path !== "weights" || meshNodes.has(channel.node);
        }).map((channel) => ({
            ...channel,
            input: Array.from(channel.input || []),
            output: Array.from(channel.output || [])
        }))
    })).filter((animation) => animation.channels.length);
}

/** 删除节点子树并压缩无人引用的 mesh / 材质 / 贴图。 */
export function removeSubtree(model, nodeId) {
    const remove = new Set(descendants(model, nodeId));
    const remainingNodes = model.nodes.filter((node) => !remove.has(node.id));
    const resources = compactResources(model, remainingNodes);
    remapModelResources(model, remainingNodes, resources);
    model.nodes = remainingNodes;
    model.meshes = resources.newMeshes;
    model.materials = resources.newMaterials;
    model.textures = resources.newTextures;
    cleanupSkins(model, remainingNodes);
    cleanupAnimations(model, remainingNodes);
    return { removed: Array.from(remove), ...resources };
}

function cloneMaterial(model, materialIndex) {
    const material = model.materials[materialIndex];
    if (!material) return undefined;
    const clone = {
        ...material,
        baseColorFactor: material.baseColorFactor ? material.baseColorFactor.slice(0, 4) : [1, 1, 1, 1],
        emissiveFactor: material.emissiveFactor ? material.emissiveFactor.slice(0, 3) : undefined
    };
    model.materials.push(clone);
    return model.materials.length - 1;
}

function cloneMesh(model, meshIndex) {
    const mesh = model.meshes[meshIndex];
    if (!mesh) return undefined;
    const materialMap = new Map();
    const primitives = (mesh.primitives || []).map((primitive) => {
        let material = primitive.material;
        if (Number.isInteger(material)) {
            if (!materialMap.has(material)) materialMap.set(material, cloneMaterial(model, material));
            material = materialMap.get(material);
        }
        return {
            ...primitive,
            attributes: { ...primitive.attributes },
            indices: primitive.indices ? primitive.indices.slice() : primitive.indices,
            targets: (primitive.targets || []).map((target) => ({ ...target })),
            material
        };
    });
    const clone = {
        ...mesh,
        id: meshId(model),
        name: `${mesh.name || mesh.id} copy`,
        primitives,
        weights: mesh.weights ? mesh.weights.slice() : undefined
    };
    model.meshes.push(clone);
    return model.meshes.length - 1;
}

function uniqueSkinId(model, base) {
    const ids = new Set((model.skins || []).map((skin) => skin.id));
    let id = base || "skin";
    let index = 1;
    while (ids.has(id)) {
        id = `${base || "skin"}-copy-${String(index).padStart(3, "0")}`;
        index += 1;
    }
    return id;
}

function cloneSkin(model, skinIndex, idMap) {
    const source = model.skins && model.skins[skinIndex];
    if (!source) return undefined;
    const sourceJoints = Array.isArray(source.joints) ? source.joints : [];
    const joints = sourceJoints.map((id) => idMap.get(id) || id).filter(Boolean);
    if (!joints.length) return undefined;
    const hasInverseBind = Array.isArray(source.inverseBindMatrices);
    const inverseBindMatrices = hasInverseBind
        ? sourceJoints.map((id, index) => {
            const matrix = source.inverseBindMatrices[index];
            return Array.isArray(matrix) && matrix.length >= 16 ? matrix.slice(0, 16) : identityMatrix();
        })
        : undefined;
    const skin = {
        ...source,
        id: uniqueSkinId(model, source.id || `skin-${skinIndex}`),
        joints,
        inverseBindMatrices,
        skeleton: source.skeleton ? (idMap.get(source.skeleton) || source.skeleton) : undefined
    };
    model.skins = model.skins || [];
    model.skins.push(skin);
    return model.skins.length - 1;
}

/** 复制节点及子树；几何 buffer 共享，材质克隆，避免改副本污染原件。 */
export function cloneSubtree(model, nodeId) {
    const ids = descendants(model, nodeId);
    const idMap = new Map();
    ids.forEach((oldId) => idMap.set(oldId, uniqueId(model, oldId)));
    const meshMap = new Map();
    const skinMap = new Map();
    const selected = model.nodes.find((node) => node.id === nodeId);
    const clonedNodes = ids.map((oldId) => {
        const oldNode = model.nodes.find((node) => node.id === oldId);
        const newNode = {
            ...oldNode,
            id: idMap.get(oldId),
            name: uniqueName(model, `${oldNode.name || oldId} copy`),
            translation: oldNode.translation ? oldNode.translation.slice(0, 3) : undefined,
            rotation: oldNode.rotation ? oldNode.rotation.slice(0, 4) : undefined,
            scale: oldNode.scale ? oldNode.scale.slice(0, 3) : undefined,
            matrix: oldNode.matrix ? oldNode.matrix.slice(0, 16) : undefined,
            weights: oldNode.weights ? oldNode.weights.slice() : undefined
        };
        if (oldNode.parent && idMap.has(oldNode.parent)) newNode.parent = idMap.get(oldNode.parent);
        if (Number.isInteger(oldNode.mesh)) {
            if (!meshMap.has(oldNode.mesh)) meshMap.set(oldNode.mesh, cloneMesh(model, oldNode.mesh));
            newNode.mesh = meshMap.get(oldNode.mesh);
        }
        if (Number.isInteger(oldNode.skin)) {
            if (!skinMap.has(oldNode.skin)) {
                const clonedSkin = cloneSkin(model, oldNode.skin, idMap);
                if (clonedSkin !== undefined) skinMap.set(oldNode.skin, clonedSkin);
            }
            if (skinMap.has(oldNode.skin)) newNode.skin = skinMap.get(oldNode.skin);
            else delete newNode.skin;
        }
        if (!oldNode.parent || !idMap.has(oldNode.parent)) {
            const trs = newNode.translation || [0, 0, 0];
            newNode.translation = [trs[0] + 0.5, trs[1], trs[2]];
        }
        return newNode;
    });
    clonedNodes.forEach((node) => model.nodes.push(node));
    return {
        rootId: idMap.get(nodeId),
        source: selected,
        ids: Array.from(idMap.values())
    };
}

export function renameNode(model, nodeId, name) {
    const node = model.nodes.find((item) => item.id === nodeId);
    if (!node) return false;
    const next = String(name || "").trim();
    node.name = next || node.id;
    return true;
}

/** GLB 导出时去掉场景辅助对象，并重映射资源索引。 */
export function modelForGlbExport(model) {
    const exportNodes = model.nodes.filter((node) => !isHelperNode(node));
    const nodeIds = new Set(exportNodes.map((node) => node.id));
    const nodes = exportNodes.map((node) => ({
        ...node,
        parent: node.parent && nodeIds.has(node.parent) ? node.parent : undefined,
        translation: node.translation ? node.translation.slice(0, 3) : undefined,
        rotation: node.rotation ? node.rotation.slice(0, 4) : undefined,
        scale: node.scale ? node.scale.slice(0, 3) : undefined,
        matrix: node.matrix ? node.matrix.slice(0, 16) : undefined,
        weights: node.weights ? node.weights.slice() : undefined
    }));

    const meshMap = new Map();
    const materialMap = new Map();
    const textureMap = new Map();
    const newMeshes = [];
    const newMaterials = [];
    const newTextures = [];

    nodes.forEach((node) => {
        if (!Number.isInteger(node.mesh)) return;
        const oldMesh = model.meshes[node.mesh];
        if (!oldMesh) {
            delete node.mesh;
            return;
        }
        if (!meshMap.has(node.mesh)) {
            const index = newMeshes.length;
            meshMap.set(node.mesh, index);
            newMeshes.push({
                ...oldMesh,
                primitives: (oldMesh.primitives || []).map((primitive) => ({
                    ...primitive,
                    attributes: { ...primitive.attributes },
                    indices: primitive.indices ? primitive.indices.slice() : primitive.indices,
                    targets: (primitive.targets || []).map((target) => ({ ...target }))
                })),
                weights: oldMesh.weights ? oldMesh.weights.slice() : undefined
            });
        }
        node.mesh = meshMap.get(node.mesh);
    });

    const usedMaterials = new Set();
    newMeshes.forEach((mesh) => (mesh.primitives || []).forEach((primitive) => {
        if (Number.isInteger(primitive.material)) usedMaterials.add(primitive.material);
    }));
    usedMaterials.forEach((oldIndex) => {
        const material = model.materials[oldIndex];
        if (!material) return;
        materialMap.set(oldIndex, newMaterials.length);
        newMaterials.push({
            ...material,
            baseColorFactor: material.baseColorFactor ? material.baseColorFactor.slice(0, 4) : undefined,
            emissiveFactor: material.emissiveFactor ? material.emissiveFactor.slice(0, 3) : undefined
        });
    });
    newMeshes.forEach((mesh) => (mesh.primitives || []).forEach((primitive) => {
        if (Number.isInteger(primitive.material)) {
            primitive.material = materialMap.has(primitive.material) ? materialMap.get(primitive.material) : undefined;
        }
    }));

    const usedTextures = new Set();
    newMaterials.forEach((material) => {
        TEXTURE_KEYS.forEach((key) => {
            if (Number.isInteger(material[key])) usedTextures.add(material[key]);
        });
    });
    usedTextures.forEach((oldIndex) => {
        const texture = (model.textures || [])[oldIndex];
        if (!texture) return;
        textureMap.set(oldIndex, newTextures.length);
        newTextures.push(texture);
    });
    newMaterials.forEach((material) => {
        TEXTURE_KEYS.forEach((key) => {
            if (Number.isInteger(material[key])) material[key] = textureMap.get(material[key]);
        });
    });

    const skinMap = new Map();
    const skins = [];
    (model.skins || []).forEach((skin, index) => {
        const joints = [];
        const inverseBindMatrices = [];
        const hasInverseBind = Array.isArray(skin.inverseBindMatrices);
        (skin.joints || []).forEach((id, jointIndex) => {
            if (!nodeIds.has(id)) return;
            joints.push(id);
            if (hasInverseBind) {
                const matrix = skin.inverseBindMatrices[jointIndex];
                inverseBindMatrices.push(
                    Array.isArray(matrix) && matrix.length >= 16
                        ? matrix.slice(0, 16)
                        : identityMatrix()
                );
            }
        });
        if (!joints.length) return;
        skinMap.set(index, skins.length);
        skins.push({
            ...skin,
            joints,
            inverseBindMatrices: hasInverseBind ? inverseBindMatrices : undefined,
            skeleton: nodeIds.has(skin.skeleton) ? skin.skeleton : undefined
        });
    });
    nodes.forEach((node) => {
        if (!Number.isInteger(node.skin)) return;
        if (skinMap.has(node.skin)) node.skin = skinMap.get(node.skin);
        else delete node.skin;
    });
    const animations = (model.animations || []).map((animation) => ({
        ...animation,
        channels: (animation.channels || []).filter((channel) => nodeIds.has(channel.node)).map((channel) => ({
            ...channel,
            input: Array.from(channel.input || []),
            output: Array.from(channel.output || [])
        }))
    })).filter((animation) => animation.channels.length);
    return {
        ...model,
        nodes,
        meshes: newMeshes,
        materials: newMaterials,
        textures: newTextures,
        skins,
        animations,
        metadata: { ...(model.metadata || {}), editor: undefined }
    };
}
