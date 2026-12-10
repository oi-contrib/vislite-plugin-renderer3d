/* 浏览器侧模型 IO：glTF / GLB、OBJ、STL、PLY 解析为 ModelAsset，并把 ModelAsset 写回 GLB。 */
import { loadOBJ } from "./vendor/obj.esm.min.mjs";
import { loadSTL } from "./vendor/stl.esm.min.mjs";
import { loadPLY } from "./vendor/ply.esm.min.mjs";

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const SCENE_FORMAT = "renderer3d.scene";
const SCENE_VERSION = 2;

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const COMPONENT_TYPES = {
    5120: { array: Int8Array, size: 1 },
    5121: { array: Uint8Array, size: 1 },
    5122: { array: Int16Array, size: 2 },
    5123: { array: Uint16Array, size: 2 },
    5125: { array: Uint32Array, size: 4 },
    5126: { array: Float32Array, size: 4 }
};

function extensionOf(name) {
    const clean = String(name || "").split("?")[0].split("#")[0];
    const dot = clean.lastIndexOf(".");
    return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : "";
}

function baseName(uri) {
    return decodeURIComponent(String(uri || "").split("?")[0].split("#")[0]).replace(/\\/g, "/").split("/").pop().toLowerCase();
}

function dataUriToBytes(uri) {
    const comma = uri.indexOf(",");
    const header = uri.slice(5, comma);
    const body = uri.slice(comma + 1);
    const mimeType = header.split(";")[0] || "application/octet-stream";
    if (header.includes(";base64")) {
        const binary = atob(body);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        return { bytes, mimeType };
    }
    const text = decodeURIComponent(body);
    return { bytes: new TextEncoder().encode(text), mimeType };
}

function mimeFromName(name) {
    const ext = extensionOf(name);
    return {
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp",
        gif: "image/gif",
        bin: "application/octet-stream",
        glb: "model/gltf-binary",
        gltf: "model/gltf+json"
    }[ext] || "application/octet-stream";
}

function readAccessor(gltf, buffers, accessorIndex, options = {}) {
    const accessor = gltf.accessors && gltf.accessors[accessorIndex];
    if (!accessor) throw new Error(`找不到 accessor ${accessorIndex}`);
    const components = COMPONENTS[accessor.type];
    if (!components) throw new Error(`不支持的 accessor type ${accessor.type}`);
    const component = COMPONENT_TYPES[accessor.componentType];
    if (!component) throw new Error(`不支持的 componentType ${accessor.componentType}`);
    const count = accessor.count || 0;
    const values = new Float32Array(count * components);

    function normalize(value) {
        if (options.indices) return Math.max(0, Math.round(value));
        if (!accessor.normalized) return value;
        if (accessor.componentType === 5121) return value / 255;
        if (accessor.componentType === 5123) return value / 65535;
        if (accessor.componentType === 5120) return Math.max(value / 127, -1);
        if (accessor.componentType === 5122) return Math.max(value / 32767, -1);
        return value;
    }

    function readComponent(viewData, offset) {
        if (accessor.componentType === 5126) return viewData.getFloat32(offset, true);
        if (accessor.componentType === 5125) return viewData.getUint32(offset, true);
        if (accessor.componentType === 5123) return viewData.getUint16(offset, true);
        if (accessor.componentType === 5122) return viewData.getInt16(offset, true);
        if (accessor.componentType === 5121) return viewData.getUint8(offset);
        return viewData.getInt8(offset);
    }

    const viewIndex = accessor.bufferView;
    if (viewIndex !== undefined && viewIndex !== null && count > 0) {
        const view = gltf.bufferViews[viewIndex];
        if (!view) throw new Error(`找不到 bufferView ${viewIndex}`);
        const buffer = buffers[view.buffer];
        if (!buffer) throw new Error(`找不到 buffer ${view.buffer}`);
        const elementSize = component.size * components;
        const stride = view.byteStride || elementSize;
        const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
        const end = start + (count - 1) * stride + elementSize;
        if (count > 0 && end > buffer.byteLength) throw new Error(`accessor ${accessorIndex} 越界`);

        const viewData = new DataView(buffer.buffer, buffer.byteOffset + start, Math.max(0, end - start));
        for (let i = 0; i < count; i += 1) {
            const base = i * stride;
            for (let c = 0; c < components; c += 1) {
                values[i * components + c] = normalize(readComponent(viewData, base + c * component.size));
            }
        }
    }

    if (accessor.sparse) {
        const sparse = accessor.sparse;
        const sparseCount = sparse.count || 0;
        if (!sparse.indices || !sparse.values) throw new Error(`accessor ${accessorIndex} 的 sparse 数据不完整`);
        const indicesDef = sparse.indices;
        const valuesDef = sparse.values;
        const indicesView = gltf.bufferViews[indicesDef.bufferView];
        const valuesView = gltf.bufferViews[valuesDef.bufferView];
        if (!indicesView) throw new Error(`找不到 sparse indices bufferView ${indicesDef.bufferView}`);
        if (!valuesView) throw new Error(`找不到 sparse values bufferView ${valuesDef.bufferView}`);
        const indicesBuffer = buffers[indicesView.buffer];
        const sparseBuffer = buffers[valuesView.buffer];
        if (!indicesBuffer || !sparseBuffer) throw new Error(`找不到 sparse buffer 数据`);
        const indexComponent = COMPONENT_TYPES[indicesDef.componentType];
        if (!indexComponent || ![5121, 5123, 5125].includes(indicesDef.componentType)) {
            throw new Error(`不支持的 sparse index componentType ${indicesDef.componentType}`);
        }
        const indexStart = (indicesView.byteOffset || 0) + (indicesDef.byteOffset || 0);
        const indexEnd = indexStart + sparseCount * indexComponent.size;
        const valueStart = (valuesView.byteOffset || 0) + (valuesDef.byteOffset || 0);
        const valueEnd = valueStart + sparseCount * components * component.size;
        if (indexEnd > indicesBuffer.byteLength) throw new Error(`sparse indices 越界`);
        if (valueEnd > sparseBuffer.byteLength) throw new Error(`sparse values 越界`);
        const indexData = new DataView(indicesBuffer.buffer, indicesBuffer.byteOffset + indexStart, indexEnd - indexStart);
        const valueData = new DataView(sparseBuffer.buffer, sparseBuffer.byteOffset + valueStart, valueEnd - valueStart);
        for (let i = 0; i < sparseCount; i += 1) {
            let targetIndex;
            if (indicesDef.componentType === 5125) targetIndex = indexData.getUint32(i * indexComponent.size, true);
            else if (indicesDef.componentType === 5123) targetIndex = indexData.getUint16(i * indexComponent.size, true);
            else targetIndex = indexData.getUint8(i * indexComponent.size);
            if (targetIndex >= count) throw new Error(`sparse 索引 ${targetIndex} 超出 accessor ${accessorIndex} 范围`);
            for (let c = 0; c < components; c += 1) {
                const offset = (i * components + c) * component.size;
                values[targetIndex * components + c] = normalize(readComponent(valueData, offset));
            }
        }
    }

    return { values, components, count };
}

function readBuffer(gltf, buffers, index, externalReader) {
    const bufferDef = gltf.buffers && gltf.buffers[index];
    if (!bufferDef) throw new Error(`找不到 buffer ${index}`);
    if (buffers[index]) return buffers[index];
    const uri = bufferDef.uri;
    if (!uri) throw new Error(`buffer ${index} 缺少 bin 数据`);
    if (uri.startsWith("data:")) {
        buffers[index] = dataUriToBytes(uri).bytes;
        return buffers[index];
    }
    const found = externalReader && externalReader(uri);
    if (!found) throw new Error(`缺少外部文件 ${baseName(uri)}，请一起选择 .gltf、.bin 和贴图`);
    buffers[index] = found;
    return found;
}

async function decodeImage(bytes, mimeType) {
    const blob = new Blob([bytes], { type: mimeType || "application/octet-stream" });
    if (typeof createImageBitmap === "function") {
        try {
            return await createImageBitmap(blob);
        } catch (error) {
            // 某些浏览器不支持 ImageBitmap 的图片格式，退回 HTMLImageElement。
        }
    }
    if (typeof Image === "undefined") return null;
    const url = URL.createObjectURL(blob);
    try {
        return await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error("贴图解码失败"));
            image.src = url;
        });
    } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

async function loadTextures(gltf, buffers, externalReader, onProgress) {
    const textures = [];
    const imageCache = new Map();
    const images = gltf.images || [];
    const sources = gltf.textures || [];

    for (let index = 0; index < sources.length; index += 1) {
        const textureDef = sources[index];
        const imageIndex = textureDef.source;
        const imageDef = images[imageIndex];
        const item = {
            id: `texture-${index}`,
            name: (imageDef && imageDef.name) || (textureDef.name) || `texture-${index}`,
            mimeType: "",
            bytes: null,
            source: null
        };

        if (imageDef) {
            let bytes = null;
            let mimeType = "";
            if (imageDef.bufferView !== undefined) {
                const view = gltf.bufferViews[imageDef.bufferView];
                const buffer = readBuffer(gltf, buffers, view.buffer, externalReader);
                bytes = buffer.slice(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
                mimeType = imageDef.mimeType || "image/png";
            } else if (imageDef.uri && imageDef.uri.startsWith("data:")) {
                const decoded = dataUriToBytes(imageDef.uri);
                bytes = decoded.bytes;
                mimeType = imageDef.mimeType || decoded.mimeType;
            } else if (imageDef.uri) {
                const external = externalReader && externalReader(imageDef.uri);
                if (external) {
                    bytes = external;
                    mimeType = imageDef.mimeType || mimeFromName(imageDef.uri);
                }
            }

            if (bytes) {
                item.bytes = bytes;
                item.mimeType = mimeType || "image/png";
                if (imageCache.has(imageIndex)) {
                    item.source = imageCache.get(imageIndex);
                } else {
                    try {
                        item.source = await decodeImage(bytes, item.mimeType);
                        imageCache.set(imageIndex, item.source);
                    } catch (error) {
                        item.source = null;
                    }
                }
            }
        }
        textures.push(item);
        if (onProgress) onProgress("贴图", index + 1, sources.length);
    }
    return textures;
}

function composeMatrix(translation, rotation, scale) {
    const t = translation || [0, 0, 0];
    const q = rotation || [0, 0, 0, 1];
    const s = scale || [1, 1, 1];
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    return [
        (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
        (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
        (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
        t[0], t[1], t[2], 1
    ];
}

export function multiplyMatrix(a, b) {
    const out = new Array(16);
    for (let col = 0; col < 4; col += 1) {
        for (let row = 0; row < 4; row += 1) {
            out[col * 4 + row] =
                a[row] * b[col * 4] +
                a[4 + row] * b[col * 4 + 1] +
                a[8 + row] * b[col * 4 + 2] +
                a[12 + row] * b[col * 4 + 3];
        }
    }
    return out;
}

export function nodeMatrix(node) {
    if (node.matrix && node.matrix.length === 16) return node.matrix.slice();
    return composeMatrix(node.translation, node.rotation, node.scale);
}

export function transformPoint(matrix, point) {
    const x = point[0], y = point[1], z = point[2];
    const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15] || 1;
    return [
        (matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w,
        (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w,
        (matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]) / w
    ];
}

export function transformNormal(matrix, normal) {
    const a00 = matrix[0], a10 = matrix[1], a20 = matrix[2];
    const a01 = matrix[4], a11 = matrix[5], a21 = matrix[6];
    const a02 = matrix[8], a12 = matrix[9], a22 = matrix[10];
    const x = normal[0], y = normal[1], z = normal[2];
    const nx = (a11 * a22 - a12 * a21) * x + (a12 * a20 - a10 * a22) * y + (a10 * a21 - a11 * a20) * z;
    const ny = (a02 * a21 - a01 * a22) * x + (a00 * a22 - a02 * a20) * y + (a01 * a20 - a00 * a21) * z;
    const nz = (a01 * a12 - a02 * a11) * x + (a02 * a10 - a00 * a12) * y + (a00 * a11 - a01 * a10) * z;
    const length = Math.hypot(nx, ny, nz) || 1;
    return [nx / length, ny / length, nz / length];
}

export function matrixDeterminant(matrix) {
    const a00 = matrix[0], a10 = matrix[1], a20 = matrix[2];
    const a01 = matrix[4], a11 = matrix[5], a21 = matrix[6];
    const a02 = matrix[8], a12 = matrix[9], a22 = matrix[10];
    return a00 * (a11 * a22 - a12 * a21) - a01 * (a10 * a22 - a12 * a20) + a02 * (a10 * a21 - a11 * a20);
}

function identityMatrix() {
    return [
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        0, 0, 0, 1
    ];
}

function materialFromGltf(materialDef) {
    const pbr = materialDef.pbrMetallicRoughness || {};
    const normalTexture = materialDef.normalTexture || {};
    const occlusionTexture = materialDef.occlusionTexture || {};
    return {
        id: materialDef.name ? `material-${materialDef.name}` : undefined,
        name: materialDef.name || "",
        baseColorFactor: pbr.baseColorFactor || [1, 1, 1, 1],
        baseColorTexture: pbr.baseColorTexture ? pbr.baseColorTexture.index : undefined,
        metallicFactor: pbr.metallicFactor === undefined ? 1 : pbr.metallicFactor,
        roughnessFactor: pbr.roughnessFactor === undefined ? 1 : pbr.roughnessFactor,
        metallicRoughnessTexture: pbr.metallicRoughnessTexture ? pbr.metallicRoughnessTexture.index : undefined,
        emissiveFactor: materialDef.emissiveFactor || [0, 0, 0],
        emissiveTexture: materialDef.emissiveTexture ? materialDef.emissiveTexture.index : undefined,
        normalTexture: normalTexture.index,
        normalTextureScale: normalTexture.scale,
        occlusionTexture: occlusionTexture.index,
        occlusionTextureStrength: occlusionTexture.strength,
        alphaMode: materialDef.alphaMode || "OPAQUE",
        alphaCutoff: materialDef.alphaCutoff,
        doubleSided: Boolean(materialDef.doubleSided)
    };
}

async function parseGltf(json, bytes, externalReader, sourceFormat, onProgress) {
    if (!json.asset || json.asset.version !== "2.0") throw new Error("只支持 glTF 2.0");
    const buffers = [bytes || null];
    const gltfBuffers = json.buffers || [];
    for (let i = bytes ? 1 : 0; i < gltfBuffers.length; i += 1) {
        readBuffer(json, buffers, i, externalReader);
    }
    const progress = (stage, index, total) => onProgress && onProgress(stage, index, total);

    const textures = await loadTextures(json, buffers, externalReader, onProgress);
    const materials = (json.materials || []).map(materialFromGltf);
    const rawNodes = json.nodes || [];
    const idByIndex = [];
    const usedIds = new Set();
    rawNodes.forEach((node, index) => {
        let id = (node.extras && node.extras.id) || node.name || `node-${index}`;
        if (usedIds.has(id)) id = `${id}#${index}`;
        usedIds.add(id);
        idByIndex[index] = id;
    });
    const parentByIndex = new Map();
    rawNodes.forEach((node, index) => {
        (node.children || []).forEach((childIndex) => parentByIndex.set(childIndex, index));
    });
    const nodes = rawNodes.map((node, index) => ({
        id: idByIndex[index],
        name: node.name || "",
        parent: parentByIndex.has(index) ? idByIndex[parentByIndex.get(index)] : undefined,
        translation: node.translation,
        rotation: node.rotation,
        scale: node.scale,
        matrix: node.matrix,
        mesh: node.mesh,
        skin: node.skin,
        weights: Array.isArray(node.weights) ? node.weights.slice() : undefined,
        extras: node.extras
    }));
    const meshes = [];
    let triangleCount = 0;
    let lineCount = 0;
    let pointCount = 0;
    const gltfMeshes = json.meshes || [];
    gltfMeshes.forEach((meshDef, meshIndex) => {
        const primitives = [];
        (meshDef.primitives || []).forEach((primitive, primitiveIndex) => {
            const mode = primitive.mode === undefined ? 4 : primitive.mode;
            const position = readAccessor(json, buffers, primitive.attributes.POSITION);
            if (!position || !position.count) return;
            const normal = primitive.attributes.NORMAL !== undefined ? readAccessor(json, buffers, primitive.attributes.NORMAL) : null;
            const uv = primitive.attributes.TEXCOORD_0 !== undefined ? readAccessor(json, buffers, primitive.attributes.TEXCOORD_0) : null;
            const indices = primitive.indices !== undefined
                ? new Uint32Array(readAccessor(json, buffers, primitive.indices, { indices: true }).values)
                : new Uint32Array(Array.from({ length: position.count }, (_, i) => i));
            const source = Array.from(indices);
            const attributes = {
                POSITION: position.values,
                NORMAL: normal ? normal.values : undefined,
                TEXCOORD_0: uv ? uv.values : undefined
            };
            ["JOINTS_0", "JOINTS_1"].forEach((name) => {
                if (primitive.attributes[name] !== undefined) {
                    attributes[name] = new Uint16Array(readAccessor(json, buffers, primitive.attributes[name]).values);
                }
            });
            ["WEIGHTS_0", "WEIGHTS_1", "COLOR_0"].forEach((name) => {
                if (primitive.attributes[name] !== undefined) {
                    attributes[name] = readAccessor(json, buffers, primitive.attributes[name]).values;
                }
            });
            const targets = (primitive.targets || []).map((target) => {
                const positionTarget = target.POSITION !== undefined
                    ? readAccessor(json, buffers, target.POSITION)
                    : null;
                const normalTarget = target.NORMAL !== undefined
                    ? readAccessor(json, buffers, target.NORMAL)
                    : null;
                return {
                    POSITION: positionTarget ? positionTarget.values : undefined,
                    NORMAL: normalTarget ? normalTarget.values : undefined
                };
            });
            const base = { attributes, material: primitive.material, primitiveIndex, targets: targets.length ? targets : undefined };

            if (mode === 4 || mode === 5 || mode === 6) {
                const triangles = [];
                if (mode === 4) {
                    for (let i = 0; i + 2 < source.length; i += 3) triangles.push(source[i], source[i + 1], source[i + 2]);
                } else if (mode === 5) {
                    for (let i = 2; i < source.length; i += 1) {
                        if (i % 2 === 0) triangles.push(source[i - 2], source[i - 1], source[i]);
                        else triangles.push(source[i - 1], source[i - 2], source[i]);
                    }
                } else if (mode === 6) {
                    for (let i = 1; i + 1 < source.length; i += 1) triangles.push(source[0], source[i], source[i + 1]);
                }
                if (!triangles.length) return;
                triangleCount += triangles.length / 3;
                primitives.push({ ...base, indices: new Uint32Array(triangles), mode: "triangles" });
                return;
            }

            if (mode === 0) {
                if (!source.length) return;
                pointCount += source.length;
                primitives.push({ ...base, indices: new Uint32Array(source), mode: "points" });
                return;
            }

            if (mode === 1) {
                const pairs = [];
                for (let i = 0; i + 1 < source.length; i += 2) pairs.push(source[i], source[i + 1]);
                if (!pairs.length) return;
                lineCount += pairs.length / 2;
                primitives.push({ ...base, indices: new Uint32Array(pairs), mode: "lines" });
                return;
            }

            if (mode === 2 || mode === 3) {
                const pairs = [];
                if (mode === 2) {
                    for (let i = 0; i < source.length; i += 1) pairs.push(source[i], source[(i + 1) % source.length]);
                } else {
                    for (let i = 0; i + 1 < source.length; i += 1) pairs.push(source[i], source[i + 1]);
                }
                if (!pairs.length) return;
                lineCount += pairs.length / 2;
                primitives.push({ ...base, indices: new Uint32Array(pairs), mode: "lines" });
                return;
            }

            // 未知 primitive mode：跳过，不让单个坏图元阻断整个文件。
        });
        meshes.push({
            id: `mesh-${meshIndex}`,
            name: meshDef.name || `mesh-${meshIndex}`,
            primitives,
            weights: Array.isArray(meshDef.weights) ? meshDef.weights.slice() : undefined
        });
        progress("网格", meshIndex + 1, gltfMeshes.length);
    });

    const skins = (json.skins || []).map((skin, skinIndex) => {
        const sourceJoints = Array.isArray(skin.joints) ? skin.joints : [];
        const joints = [];
        const inverseBindMatrices = [];
        const hasInverseBind = skin.inverseBindMatrices !== undefined;
        const inverseBindValues = hasInverseBind
            ? readAccessor(json, buffers, skin.inverseBindMatrices).values
            : null;
        sourceJoints.forEach((index, jointIndex) => {
            const id = idByIndex[index];
            if (id === undefined) return;
            joints.push(id);
            if (hasInverseBind) {
                const offset = jointIndex * 16;
                inverseBindMatrices.push(
                    inverseBindValues && inverseBindValues.length >= offset + 16
                        ? Array.from(inverseBindValues.slice(offset, offset + 16))
                        : identityMatrix()
                );
            }
        });
        return {
            id: skin.name ? `skin-${skin.name}` : `skin-${skinIndex}`,
            name: skin.name || "",
            joints,
            inverseBindMatrices: hasInverseBind ? inverseBindMatrices : undefined,
            skeleton: skin.skeleton !== undefined ? idByIndex[skin.skeleton] : undefined
        };
    });
    const animations = (json.animations || []).map((animation, animationIndex) => ({
        id: animation.name ? `animation-${animation.name}` : `animation-${animationIndex}`,
        name: animation.name || `动画 ${animationIndex + 1}`,
        duration: Number(animation.extras && animation.extras.duration) || undefined,
        channels: (animation.channels || []).map((channel) => {
            const sampler = (animation.samplers || [])[channel.sampler];
            const target = channel.target || {};
            if (!sampler || sampler.input === undefined || sampler.output === undefined) return null;
            let path = target.path;
            let nodeIndex = target.node;
            const pointer = target.extensions && target.extensions.KHR_animation_pointer
                ? target.extensions.KHR_animation_pointer.pointer
                : undefined;
            if ((path === "pointer" || (!path && pointer)) && pointer) {
                const match = /^\/nodes\/(\d+)\/?(translation|rotation|scale|weights)$/.exec(pointer);
                if (!match) return null;
                nodeIndex = Number(match[1]);
                path = match[2];
            }
            if (nodeIndex === undefined || idByIndex[nodeIndex] === undefined) return null;
            if (!["translation", "rotation", "scale", "weights"].includes(path)) return null;
            const input = readAccessor(json, buffers, sampler.input);
            const output = readAccessor(json, buffers, sampler.output);
            return {
                node: idByIndex[nodeIndex],
                path,
                input: Array.from(input.values),
                output: Array.from(output.values),
                interpolation: sampler.interpolation || "LINEAR"
            };
        }).filter(Boolean)
    })).filter((animation) => animation.channels.length);

    return {
        model: {
            assetVersion: "1.0",
            nodes,
            meshes,
            materials,
            textures,
            skins,
            animations,
            metadata: {
                upAxis: "Y",
                unit: "meter",
                generator: `glTF 2.0 · ${sourceFormat}`,
                sourceFormat,
                warnings: []
            }
        },
        triangleCount,
        lineCount,
        pointCount
    };
}

export async function loadModelAssetJson(json, onProgress) {
    const textures = [];
    for (let index = 0; index < (json.textures || []).length; index += 1) {
        const texture = json.textures[index] || {};
        let bytes = null;
        if (typeof texture.source === "string" && texture.source.startsWith("data:")) {
            bytes = dataUriToBytes(texture.source).bytes;
        }
        let source = null;
        if (bytes) {
            try {
                source = await decodeImage(bytes, texture.mimeType || "image/png");
            } catch (error) {
                source = null;
            }
        }
        textures.push({
            id: texture.id || `texture-${index}`,
            name: texture.name || `texture-${index}`,
            mimeType: texture.mimeType || "",
            bytes,
            source
        });
        if (onProgress) onProgress("贴图", index + 1, (json.textures || []).length);
    }

    const nodes = (json.nodes || []).map((node) => ({ ...node }));
    const meshes = (json.meshes || []).map((mesh) => ({
        ...mesh,
        primitives: (mesh.primitives || []).map((primitive) => {
            const attributes = {};
            Object.keys(primitive.attributes || {}).forEach((name) => {
                const values = primitive.attributes[name] || [];
                attributes[name] = name.startsWith("JOINTS_")
                    ? new Uint16Array(values)
                    : new Float32Array(values);
            });
            return {
                ...primitive,
                attributes,
                indices: primitive.indices && primitive.indices.length ? new Uint32Array(primitive.indices) : null
            };
        })
    }));
    const model = {
        assetVersion: json.assetVersion || "1.0",
        nodes,
        meshes,
        materials: (json.materials || []).map((material) => ({ ...material })),
        textures,
        skins: (json.skins || []).map((skin) => ({
            ...skin,
            joints: Array.isArray(skin.joints) ? skin.joints.slice() : [],
            inverseBindMatrices: Array.isArray(skin.inverseBindMatrices)
                ? skin.inverseBindMatrices.map((matrix) => Array.from(matrix))
                : undefined
        })),
        animations: (json.animations || []).map((animation) => ({
            ...animation,
            channels: (animation.channels || []).map((channel) => ({
                ...channel,
                input: Array.from(channel.input || []),
                output: Array.from(channel.output || [])
            }))
        })),
        metadata: { ...(json.metadata || {}), generator: (json.metadata && json.metadata.generator) || "Scene JSON" }
    };
    let triangleCount = 0;
    let lineCount = 0;
    let pointCount = 0;
    meshes.forEach((mesh) => {
        mesh.primitives.forEach((primitive) => {
            if (primitive.mode === "lines") lineCount += (primitive.indices && primitive.indices.length ? primitive.indices.length : 0) / 2;
            else if (primitive.mode === "points") pointCount += primitive.attributes.POSITION ? primitive.attributes.POSITION.length / 3 : 0;
            else if (!primitive.mode || primitive.mode === "triangles") {
                triangleCount += (primitive.indices && primitive.indices.length ? primitive.indices.length : (primitive.attributes.POSITION || []).length) / 3;
            }
        });
    });
    return { model, triangleCount, lineCount, pointCount, json, bin: null, warnings: [] };
}

function resultFromAsset(asset, primary, bytes, sourceFormat) {
    let triangleCount = 0;
    let lineCount = 0;
    let pointCount = 0;
    (asset.meshes || []).forEach((mesh) => {
        (mesh.primitives || []).forEach((primitive) => {
            const indices = primitive.indices && primitive.indices.length
                ? primitive.indices.length
                : (primitive.attributes && primitive.attributes.POSITION ? primitive.attributes.POSITION.length / 3 : 0);
            if (primitive.mode === "lines") lineCount += indices / 2;
            else if (primitive.mode === "points") pointCount += indices;
            else triangleCount += indices / 3;
        });
    });
    return {
        model: asset,
        triangleCount,
        lineCount,
        pointCount,
        json: null,
        bin: null,
        warnings: (asset.metadata && asset.metadata.warnings) || [],
        sourceBytes: bytes,
        primaryName: primary.name,
        sourceFormat
    };
}

export async function loadModelFiles(files, onProgress) {
    const list = Array.from(files || []);
    if (!list.length) throw new Error("没有选择文件");
    const primary = list.find((file) => ["glb", "gltf", "obj", "stl", "ply"].includes(extensionOf(file.name)))
        || list.find((file) => /\.(scene|modelasset)\.json$/i.test(file.name))
        || list.find((file) => extensionOf(file.name) === "json");
    if (!primary) throw new Error("请选择 .glb / .gltf / .obj / .stl / .ply 或编辑器保存的 .scene.json 文件");
    const sourceFormat = extensionOf(primary.name);
    const fileMap = new Map();
    list.forEach((file) => {
        fileMap.set(file.name.toLowerCase(), file);
        fileMap.set(baseName(file.name), file);
    });
    // 外部资源在浏览器侧没有目录上下文，统一按文件名预读。
    const externalCache = new Map();
    for (const file of list) {
        if (["bin", "png", "jpg", "jpeg", "webp", "gif"].includes(extensionOf(file.name))) {
            const buffer = await file.arrayBuffer();
            externalCache.set(baseName(file.name), new Uint8Array(buffer));
        }
    }
    const syncExternalReader = (uri) => {
        if (!uri || uri.startsWith("data:")) return null;
        return externalCache.get(baseName(uri)) || null;
    };

    const arrayBuffer = await primary.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (["obj", "stl", "ply"].includes(sourceFormat)) {
        const loader = sourceFormat === "obj" ? loadOBJ : sourceFormat === "stl" ? loadSTL : loadPLY;
        const asset = await loader(primary, {
            files: list,
            onProgress: (stage, index, total) => onProgress && onProgress(stage, index, total)
        });
        return resultFromAsset(asset, primary, bytes, sourceFormat);
    }

    let json;
    let bin = null;
    if (sourceFormat === "glb") {
        const view = new DataView(arrayBuffer);
        if (view.getUint32(0, true) !== GLB_MAGIC) throw new Error("不是有效的 GLB 文件");
        const version = view.getUint32(4, true);
        if (version !== 2) throw new Error(`暂不支持 GLB ${version}`);
        const total = view.getUint32(8, true);
        let offset = 12;
        while (offset + 8 <= total) {
            const length = view.getUint32(offset, true);
            const type = view.getUint32(offset + 4, true);
            const data = new Uint8Array(arrayBuffer, offset + 8, length);
            if (type === CHUNK_JSON) json = JSON.parse(new TextDecoder().decode(data).trim());
            else if (type === CHUNK_BIN) bin = data;
            offset += 8 + length;
            if (length % 4) offset += 4 - length % 4;
        }
    } else {
        json = JSON.parse(new TextDecoder().decode(bytes).trim());
    }
    if (!json) throw new Error("模型里没有 glTF JSON");
    if (!json.asset && json.format === SCENE_FORMAT) {
        if (json.version !== SCENE_VERSION) {
            throw new Error(`工程版本 ${json.version || "未知"} 不受支持，请重新保存为 v${SCENE_VERSION}`);
        }
        if (!json.model) throw new Error("工程文件缺少 model 字段");
        const result = await loadModelAssetJson(json.model, onProgress);
        result.editor = { ...(json.editor || {}) };
        result.document = json;
        result.sourceBytes = bytes;
        result.primaryName = primary.name;
        result.sourceFormat = "scene";
        return result;
    }
    if (!json.asset && (json.assetVersion || json.nodes || json.meshes)) {
        const result = await loadModelAssetJson(json, onProgress);
        result.sourceBytes = bytes;
        result.primaryName = primary.name;
        result.sourceFormat = "scene";
        return result;
    }
    const result = await parseGltf(json, bin, syncExternalReader, sourceFormat, onProgress);
    result.sourceBytes = bytes;
    result.primaryName = primary.name;
    result.sourceFormat = sourceFormat;
    return result;
}

function hexColor(rgba) {
    const clamp = (value) => Math.max(0, Math.min(255, Math.round(value * 255)));
    return `#${[clamp(rgba[0]), clamp(rgba[1]), clamp(rgba[2])].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function materialColor(material) {
    return hexColor((material && material.baseColorFactor) || [1, 1, 1, 1]);
}

export function materialOpacity(material) {
    const alpha = material && material.baseColorFactor ? material.baseColorFactor[3] : 1;
    return material && material.alphaMode === "BLEND" ? alpha : 1;
}

/* ------------------------------- exporter ------------------------------- */

class GlbBuilder {
    constructor() {
        this.chunks = [];
        this.length = 0;
    }
    align() {
        const pad = (4 - (this.length % 4)) % 4;
        if (pad) {
            this.chunks.push(new Uint8Array(pad));
            this.length += pad;
        }
    }
    add(data) {
        this.align();
        let bytes;
        if (data instanceof Uint8Array) bytes = data;
        else if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        else bytes = new Uint8Array(data);
        const offset = this.length;
        this.chunks.push(bytes);
        this.length += bytes.length;
        return offset;
    }
    bytes() {
        this.align();
        const out = new Uint8Array(this.length);
        let offset = 0;
        this.chunks.forEach((chunk) => { out.set(chunk, offset); offset += chunk.length; });
        return out;
    }
}

function accessorFor(builder, gltf, data, componentType, type, target, minMax) {
    const offset = builder.add(data);
    const byteLength = data.byteLength;
    gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength, target });
    const viewIndex = gltf.bufferViews.length - 1;
    const accessor = { bufferView: viewIndex, componentType, count: data.length / COMPONENTS[type], type };
    if (minMax) {
        accessor.min = minMax.min;
        accessor.max = minMax.max;
    }
    gltf.accessors.push(accessor);
    return gltf.accessors.length - 1;
}

function glbFromModel(model) {
    const gltf = {
        asset: { version: "2.0", generator: "Renderer3D Model Editor" },
        scene: 0,
        scenes: [{ nodes: [] }],
        nodes: [],
        meshes: [],
        materials: [],
        accessors: [],
        bufferViews: [],
        buffers: []
    };
    const builder = new GlbBuilder();
    const imageMap = new Map();
    const textureMap = new Map();

    function textureIndex(modelIndex) {
        if (textureMap.has(modelIndex)) return textureMap.get(modelIndex);
        const texture = model.textures && model.textures[modelIndex];
        if (!texture || !texture.bytes) return undefined;
        let imageIndex = imageMap.get(texture.bytes);
        if (imageIndex === undefined) {
            const offset = builder.add(texture.bytes);
            gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: texture.bytes.length });
            gltf.images = gltf.images || [];
            gltf.images.push({ bufferView: gltf.bufferViews.length - 1, mimeType: texture.mimeType || "image/png", name: texture.name });
            imageIndex = gltf.images.length - 1;
            imageMap.set(texture.bytes, imageIndex);
        }
        gltf.textures = gltf.textures || [];
        gltf.textures.push({ source: imageIndex });
        const index = gltf.textures.length - 1;
        textureMap.set(modelIndex, index);
        return index;
    }

    (model.materials || []).forEach((material) => {
        const baseColorFactor = material.baseColorFactor || [1, 1, 1, 1];
        const pbr = {
            baseColorFactor,
            metallicFactor: material.metallicFactor === undefined ? 1 : material.metallicFactor,
            roughnessFactor: material.roughnessFactor === undefined ? 1 : material.roughnessFactor
        };
        const baseTexture = material.baseColorTexture !== undefined ? textureIndex(material.baseColorTexture) : undefined;
        if (baseTexture !== undefined) pbr.baseColorTexture = { index: baseTexture };
        const metallicRoughnessTexture = material.metallicRoughnessTexture !== undefined
            ? textureIndex(material.metallicRoughnessTexture)
            : undefined;
        if (metallicRoughnessTexture !== undefined) pbr.metallicRoughnessTexture = { index: metallicRoughnessTexture };
        const def = { name: material.name || "", pbrMetallicRoughness: pbr };
        if (material.emissiveFactor && material.emissiveFactor.some((value) => value > 0)) def.emissiveFactor = material.emissiveFactor;
        const emissiveTexture = material.emissiveTexture !== undefined
            ? textureIndex(material.emissiveTexture)
            : undefined;
        if (emissiveTexture !== undefined) def.emissiveTexture = { index: emissiveTexture };
        const normalTexture = material.normalTexture !== undefined
            ? textureIndex(material.normalTexture)
            : undefined;
        if (normalTexture !== undefined) {
            def.normalTexture = { index: normalTexture };
            if (material.normalTextureScale !== undefined) def.normalTexture.scale = material.normalTextureScale;
        }
        const occlusionTexture = material.occlusionTexture !== undefined
            ? textureIndex(material.occlusionTexture)
            : undefined;
        if (occlusionTexture !== undefined) {
            def.occlusionTexture = { index: occlusionTexture };
            if (material.occlusionTextureStrength !== undefined) def.occlusionTexture.strength = material.occlusionTextureStrength;
        }
        if (material.alphaMode) def.alphaMode = material.alphaMode;
        if (material.alphaCutoff !== undefined) def.alphaCutoff = material.alphaCutoff;
        if (material.doubleSided) def.doubleSided = true;
        gltf.materials.push(def);
    });

    (model.meshes || []).forEach((mesh) => {
        const primitives = [];
        (mesh.primitives || []).forEach((primitive) => {
            const attributes = primitive.attributes;
            const position = attributes.POSITION;
            if (!position || !position.length) return;
            let min = [Infinity, Infinity, Infinity];
            let max = [-Infinity, -Infinity, -Infinity];
            for (let i = 0; i < position.length; i += 3) {
                for (let c = 0; c < 3; c += 1) {
                    min[c] = Math.min(min[c], position[i + c]);
                    max[c] = Math.max(max[c], position[i + c]);
                }
            }
            const positionAccessor = accessorFor(builder, gltf, new Float32Array(position), 5126, "VEC3", 34962, { min, max });
            const attrs = { POSITION: positionAccessor };
            const targets = (primitive.targets || []).map((target) => {
                const def = {};
                if (target.POSITION && target.POSITION.length) {
                    let targetMin = [Infinity, Infinity, Infinity];
                    let targetMax = [-Infinity, -Infinity, -Infinity];
                    for (let i = 0; i < target.POSITION.length; i += 3) {
                        for (let c = 0; c < 3; c += 1) {
                            targetMin[c] = Math.min(targetMin[c], target.POSITION[i + c]);
                            targetMax[c] = Math.max(targetMax[c], target.POSITION[i + c]);
                        }
                    }
                    def.POSITION = accessorFor(builder, gltf, new Float32Array(target.POSITION), 5126, "VEC3", 34962, { min: targetMin, max: targetMax });
                }
                if (target.NORMAL && target.NORMAL.length) {
                    def.NORMAL = accessorFor(builder, gltf, new Float32Array(target.NORMAL), 5126, "VEC3", 34962);
                }
                return def;
            });
            if (attributes.NORMAL && attributes.NORMAL.length) {
                attrs.NORMAL = accessorFor(builder, gltf, new Float32Array(attributes.NORMAL), 5126, "VEC3", 34962);
            }
            if (attributes.TEXCOORD_0 && attributes.TEXCOORD_0.length) {
                attrs.TEXCOORD_0 = accessorFor(builder, gltf, new Float32Array(attributes.TEXCOORD_0), 5126, "VEC2", 34962);
            }
            ["JOINTS_0", "JOINTS_1"].forEach((name) => {
                if (attributes[name] && attributes[name].length) {
                    attrs[name] = accessorFor(builder, gltf, new Uint16Array(Array.from(attributes[name], (value) => Math.max(0, Math.round(value)))), 5123, "VEC4", 34962);
                }
            });
            ["WEIGHTS_0", "WEIGHTS_1"].forEach((name) => {
                if (attributes[name] && attributes[name].length) {
                    attrs[name] = accessorFor(builder, gltf, new Float32Array(attributes[name]), 5126, "VEC4", 34962);
                }
            });
            if (attributes.COLOR_0 && attributes.COLOR_0.length) {
                const colorType = attributes.COLOR_0.length / (position.length / 3) === 4 ? "VEC4" : "VEC3";
                attrs.COLOR_0 = accessorFor(builder, gltf, new Float32Array(attributes.COLOR_0), 5126, colorType, 34962);
            }
            const indexData = primitive.indices && primitive.indices.length
                ? new Uint32Array(primitive.indices)
                : new Uint32Array(Array.from({ length: position.length / 3 }, (_, i) => i));
            const indexAccessor = accessorFor(builder, gltf, indexData, 5125, "SCALAR", 34963);
            const mode = primitive.mode === "lines" ? 1 : primitive.mode === "points" ? 0 : 4;
            const def = { attributes: attrs, indices: indexAccessor, mode };
            if (targets.length) def.targets = targets;
            if (Number.isInteger(primitive.material) && (model.materials || [])[primitive.material]) def.material = primitive.material;
            primitives.push(def);
        });
        const gltfMesh = { name: mesh.name || mesh.id || "", primitives };
        if (mesh.weights && mesh.weights.length) gltfMesh.weights = mesh.weights.slice();
        gltf.meshes.push(gltfMesh);
    });

    const children = new Map();
    // 先建全量 id -> index，避免 glTF 的父节点排在子节点之后时被当成根节点。
    const nodeIds = new Map((model.nodes || []).map((node, index) => [node.id, index]));
    (model.nodes || []).forEach((node, index) => {
        const parent = node.parent ? nodeIds.get(node.parent) : undefined;
        if (parent !== undefined && parent !== index) {
            if (!children.has(parent)) children.set(parent, []);
            children.get(parent).push(index);
        }
    });
    const skinMap = new Map();
    if (model.skins && model.skins.length) {
        gltf.skins = [];
        model.skins.forEach((skin, oldIndex) => {
            const joints = [];
            const inverseBindMatrices = [];
            const hasInverseBind = Array.isArray(skin.inverseBindMatrices);
            (skin.joints || []).forEach((id, jointIndex) => {
                const index = nodeIds.get(id);
                if (index === undefined) return;
                joints.push(index);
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
            let inverseBindAccessor;
            if (hasInverseBind) {
                const flat = new Float32Array(inverseBindMatrices.length * 16);
                inverseBindMatrices.forEach((matrix, index) => flat.set(matrix, index * 16));
                inverseBindAccessor = accessorFor(builder, gltf, flat, 5126, "MAT4");
            }
            skinMap.set(oldIndex, gltf.skins.length);
            const def = { joints };
            if (inverseBindAccessor !== undefined) def.inverseBindMatrices = inverseBindAccessor;
            if (skin.skeleton !== undefined) {
                const skeleton = nodeIds.get(skin.skeleton);
                if (skeleton !== undefined) def.skeleton = skeleton;
            }
            gltf.skins.push(def);
        });
    }

    const roots = [];
    (model.nodes || []).forEach((node, index) => {
        const def = {};
        if (node.name) def.name = node.name;
        if (Number.isInteger(node.mesh) && (model.meshes || [])[node.mesh]) def.mesh = node.mesh;
        if (Number.isInteger(node.skin) && skinMap.has(node.skin)) def.skin = skinMap.get(node.skin);
        if (node.matrix) def.matrix = node.matrix;
        else {
            if (node.translation) def.translation = node.translation;
            if (node.rotation) def.rotation = node.rotation;
            if (node.scale) def.scale = node.scale;
        }
        if (node.weights && node.weights.length) def.weights = node.weights.slice();
        if (node.extras) def.extras = node.extras;
        if (children.has(index)) def.children = children.get(index);
        gltf.nodes.push(def);
        const parent = node.parent ? nodeIds.get(node.parent) : undefined;
        if (parent === undefined || parent === index) roots.push(index);
    });
    if (model.animations && model.animations.length) {
        gltf.animations = [];
        model.animations.forEach((animation, animationIndex) => {
            const samplers = [];
            const channels = [];
            (animation.channels || []).forEach((channel) => {
                const node = nodeIds.get(channel.node);
                if (node === undefined || !channel.input || !channel.output) return;
                const samplerIndex = samplers.length;
                const input = accessorFor(builder, gltf, new Float32Array(channel.input), 5126, "SCALAR");
                const outputType = channel.path === "rotation" ? "VEC4" : (channel.path === "weights" ? "SCALAR" : "VEC3");
                const output = accessorFor(builder, gltf, new Float32Array(channel.output), 5126, outputType);
                samplers.push({
                    input,
                    output,
                    interpolation: channel.interpolation || "LINEAR"
                });
                channels.push({ sampler: samplerIndex, target: { node, path: channel.path } });
            });
            if (channels.length) {
                const duration = Number(animation.duration);
                gltf.animations.push({
                    name: animation.name || `动画 ${animationIndex + 1}`,
                    samplers,
                    channels,
                    ...(duration > 0 ? { extras: { duration } } : {})
                });
            }
        });
    }
    gltf.scenes[0].nodes = roots;
    if (gltf.nodes.length === 0) delete gltf.scene;
    gltf.buffers.push({ byteLength: builder.length });

    const bin = builder.bytes();
    gltf.buffers[0].byteLength = bin.length;
    const jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
    const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
    const jsonPadded = new Uint8Array(jsonBytes.length + jsonPad);
    jsonPadded.set(jsonBytes);
    jsonPadded.fill(0x20, jsonBytes.length);
    const binPad = (4 - (bin.length % 4)) % 4;
    const binPadded = new Uint8Array(bin.length + binPad);
    binPadded.set(bin);

    const total = 12 + 8 + jsonPadded.length + 8 + binPadded.length;
    const out = new Uint8Array(total);
    const view = new DataView(out.buffer);
    view.setUint32(0, GLB_MAGIC, true);
    view.setUint32(4, 2, true);
    view.setUint32(8, total, true);
    view.setUint32(12, jsonPadded.length, true);
    view.setUint32(16, CHUNK_JSON, true);
    out.set(jsonPadded, 20);
    view.setUint32(20 + jsonPadded.length, binPadded.length, true);
    view.setUint32(24 + jsonPadded.length, CHUNK_BIN, true);
    out.set(binPadded, 28 + jsonPadded.length);
    return out;
}

function bytesToDataUri(bytes, mimeType) {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return `data:${mimeType || "application/octet-stream"};base64,${btoa(binary)}`;
}

export function modelToGlb(model) {
    if (!model) throw new Error("没有模型可导出");
    return glbFromModel(model);
}

function plainArray(value) {
    if (value === undefined || value === null) return value;
    return Array.from(value);
}

function plainMatrixRows(value) {
    if (value === undefined || value === null) return value;
    if (Array.isArray(value) && (value.length === 0 || Array.isArray(value[0]))) {
        return value.map((row) => Array.from(row).slice(0, 16));
    }
    const flat = Array.from(value);
    const rows = [];
    for (let offset = 0; offset < flat.length; offset += 16) {
        rows.push(flat.slice(offset, offset + 16));
    }
    return rows;
}

/** 把运行时 ModelAsset 转成可 JSON 序列化的普通对象。 */
export function modelToPlainObject(model) {
    if (!model) throw new Error("没有模型可导出");
    return {
        ...model,
        nodes: (model.nodes || []).map((node) => ({
            ...node,
            translation: plainArray(node.translation),
            rotation: plainArray(node.rotation),
            scale: plainArray(node.scale),
            matrix: plainArray(node.matrix),
            weights: plainArray(node.weights)
        })),
        meshes: (model.meshes || []).map((mesh) => ({
            ...mesh,
            weights: plainArray(mesh.weights),
            primitives: (mesh.primitives || []).map((primitive) => ({
                ...primitive,
                attributes: Object.fromEntries(Object.keys(primitive.attributes || {}).map((name) => [
                    name,
                    plainArray(primitive.attributes[name] || [])
                ])),
                targets: (primitive.targets || []).map((target) => ({
                    POSITION: target.POSITION ? plainArray(target.POSITION) : undefined,
                    NORMAL: target.NORMAL ? plainArray(target.NORMAL) : undefined
                })),
                indices: primitive.indices ? plainArray(primitive.indices) : null
            }))
        })),
        materials: (model.materials || []).map((material) => ({
            ...material,
            baseColorFactor: plainArray(material.baseColorFactor),
            emissiveFactor: plainArray(material.emissiveFactor)
        })),
        textures: (model.textures || []).map((texture) => ({
            id: texture.id,
            name: texture.name,
            mimeType: texture.mimeType,
            source: texture.bytes ? bytesToDataUri(texture.bytes, texture.mimeType) : null
        })),
        skins: (model.skins || []).map((skin) => ({
            ...skin,
            joints: plainArray(skin.joints),
            inverseBindMatrices: plainMatrixRows(skin.inverseBindMatrices)
        })),
        animations: (model.animations || []).map((animation) => ({
            ...animation,
            channels: (animation.channels || []).map((channel) => ({
                ...channel,
                input: plainArray(channel.input),
                output: plainArray(channel.output)
            }))
        }))
    };
}

export function modelToJson(model) {
    return JSON.stringify(modelToPlainObject(model), null, 2);
}

/** .scene.json v2：模型数据 + 编辑器状态，动画通道始终是普通数组。 */
export function sceneDocumentToJson(model, editor = {}) {
    return JSON.stringify({
        format: SCENE_FORMAT,
        version: SCENE_VERSION,
        model: modelToPlainObject(model),
        editor
    }, null, 2);
}

export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
