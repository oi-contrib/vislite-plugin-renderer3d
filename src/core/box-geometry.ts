import type { Box3DFaceType, Scene3DBoxPrimitiveType } from "../../types/Renderer3D"

/**
 * 盒子的 5 个可见面，按前、后、左、右、顶的顺序组织顶点。
 * 底面不生成，避免和地面网格重叠。
 */
export function getBoxFaces(primitive: Scene3DBoxPrimitiveType): Box3DFaceType[] {
    const halfWidth = primitive.width / 2
    const halfDepth = primitive.depth / 2

    const x0 = primitive.x - halfWidth
    const x1 = primitive.x + halfWidth
    const y0 = primitive.y
    const y1 = primitive.y + primitive.height
    const z0 = primitive.z - halfDepth
    const z1 = primitive.z + halfDepth

    return [
        {
            normal: [0, 1, 0],
            shade: 1,
            points: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]
        },
        {
            normal: [0, 0, 1],
            shade: 0.9,
            points: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]
        },
        {
            normal: [1, 0, 0],
            shade: 0.78,
            points: [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]
        },
        {
            normal: [-1, 0, 0],
            shade: 0.78,
            points: [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]]
        },
        {
            normal: [0, 0, -1],
            shade: 0.9,
            points: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]
        }
    ]
}
