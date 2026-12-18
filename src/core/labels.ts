import type Camera3D from "./camera"

export interface LabelItem {
    text: string
    x: number
    y: number
    z: number
    color?: string
    fontSize?: number
    background?: string
    /** 相对投影点的像素偏移 [dx, dy]，默认 [0, 0] */
    offset?: number[]
    /** 是否在进入画布边缘时淡出，默认 true */
    clip?: boolean
    userData?: any
}

/**
 * 文字标签层（billboard 文字）
 * WebGL 里画文字要么生成纹理、要么做 SDF，成本都不低；
 * 这里沿用坐标轴文字的做法：用绝对定位的 DOM 节点跟着投影点走，
 * 无论相机怎么转，文字始终正对屏幕，而且永远是矢量清晰度。
 */
export default class LabelOverlay {

    el: HTMLElement
    overlay: HTMLElement | null = null

    private __width: number = 1
    private __height: number = 1
    private __labels: LabelItem[] = []

    constructor(el: HTMLElement, width: number, height: number) {
        this.el = el
        this.__width = width
        this.__height = height
    }

    set(labels: LabelItem[]) {
        this.__labels = labels.slice()
        this.ensure()

        const overlay = this.overlay
        if (!overlay) return

        // 节点数量对齐，多退少补
        while (overlay.children.length > this.__labels.length) {
            overlay.removeChild(overlay.lastChild as Node)
        }
        while (overlay.children.length < this.__labels.length) {
            const node = document.createElement("span")
            node.style.position = "absolute"
            node.style.left = "0"
            node.style.top = "0"
            node.style.whiteSpace = "nowrap"
            node.style.pointerEvents = "none"
            node.style.borderRadius = "4px"
            node.style.padding = "1px 5px"
            overlay.appendChild(node)
        }
    }

    add(label: LabelItem) {
        this.__labels.push(label)
        this.set(this.__labels)
    }

    clear() {
        this.__labels = []
        if (this.overlay) this.overlay.innerHTML = ""
    }

    resize(width: number, height: number) {
        this.__width = width
        this.__height = height
        if (this.overlay) {
            this.overlay.style.width = width + "px"
            this.overlay.style.height = height + "px"
        }
    }

    update(camera: Camera3D) {
        const overlay = this.overlay
        if (!overlay) return

        for (let i = 0; i < this.__labels.length; i++) {
            const item = this.__labels[i]
            const node = overlay.children[i] as HTMLElement
            if (!node) continue

            node.textContent = item.text
            node.style.font = "500 " + (item.fontSize || 12) + "px/1.35 -apple-system, BlinkMacSystemFont, \"Segoe UI\", \"PingFang SC\", sans-serif"
            node.style.color = item.color || "#e5eaf2"
            node.style.background = item.background || "transparent"
            node.style.textShadow = item.background ? "none" : "0 1px 3px rgba(0, 0, 0, .7)"

            const point = camera.project(item.x, item.y, item.z)
            const clip = item.clip !== false

            if (point[2] < -1 || point[2] > 1 ||
                (clip && (point[0] < -40 || point[0] > this.__width + 40 || point[1] < -40 || point[1] > this.__height + 40))) {
                node.style.display = "none"
                continue
            }

            const offset = item.offset || [0, 0]
            node.style.display = "block"
            node.style.left = (point[0] + offset[0]) + "px"
            node.style.top = (point[1] + offset[1]) + "px"
            node.style.transform = "translate(-50%, -50%)"
        }
    }

    dispose() {
        if (this.overlay && this.overlay.parentNode) {
            this.overlay.parentNode.removeChild(this.overlay)
        }
        this.overlay = null
        this.__labels = []
    }

    private ensure() {
        if (this.overlay) return

        try {
            if (typeof window !== "undefined" && window.getComputedStyle &&
                window.getComputedStyle(this.el).position === "static") {
                this.el.style.position = "relative"
            }
        } catch (e) {
            // 测试或自定义挂载点没有布局信息，不影响 overlay 创建。
        }

        const overlay = document.createElement("div")
        overlay.setAttribute("aria-hidden", "true")
        overlay.style.position = "absolute"
        overlay.style.left = "0"
        overlay.style.top = "0"
        overlay.style.width = this.__width + "px"
        overlay.style.height = this.__height + "px"
        overlay.style.pointerEvents = "none"
        overlay.style.overflow = "hidden"
        overlay.style.zIndex = "11"

        this.el.appendChild(overlay)
        this.overlay = overlay
    }
}
