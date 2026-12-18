import type Camera3D from "./camera"
import type Scene3D from "./scene"
import type { AxesLabel } from "./axes"
import { isPointOccluded } from "./occlusion"

export interface AxesOverlayStyle {
    color: string
    fontSize: number
}

/**
 * 坐标轴文字层：WebGL 不生成文字纹理，改用绝对定位的 DOM span。
 * 每个 frame 根据世界坐标投影更新 left/top，保持文字清晰。
 */
export default class AxesOverlay {

    el: HTMLElement
    overlay: HTMLElement | null = null

    private __width: number = 1
    private __height: number = 1
    private __labels: AxesLabel[] = []
    private __style: AxesOverlayStyle = { color: "#aeb9c8", fontSize: 11 }

    constructor(el: HTMLElement, width: number, height: number) {
        this.el = el
        this.__width = width
        this.__height = height
    }

    setLabels(labels: AxesLabel[], style: AxesOverlayStyle) {
        this.__labels = labels
        this.__style = style
        this.ensure()
        if (this.overlay) this.overlay.innerHTML = ""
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

    update(camera: Camera3D, scene?: Scene3D) {
        const overlay = this.overlay
        if (!overlay || this.__labels.length === 0) return
        const eye = scene ? camera.eye() as [number, number, number] : null

        while (overlay.children.length < this.__labels.length) {
            const label = document.createElement("span")
            label.style.position = "absolute"
            label.style.left = "0"
            label.style.top = "0"
            label.style.whiteSpace = "nowrap"
            label.style.pointerEvents = "none"
            label.style.textShadow = "0 1px 2px rgba(0, 0, 0, .65)"
            overlay.appendChild(label)
        }

        for (let i = 0; i < this.__labels.length; i++) {
            const item = this.__labels[i]
            const node = overlay.children[i] as HTMLElement

            node.textContent = item.text
            node.style.font = (item.kind === "name" ? "600 " : "500 ") +
                (this.__style.fontSize + (item.kind === "name" ? 1 : 0)) +
                "px/1.2 -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
            node.style.color = item.kind === "name" ? "#e2e8f0" : this.__style.color

            const point = camera.project(item.position[0], item.position[1], item.position[2])
            if (point[2] < -1 || point[2] > 1 ||
                point[0] < -24 || point[0] > this.__width + 24 ||
                point[1] < -24 || point[1] > this.__height + 24) {
                node.style.display = "none"
                continue
            }

            // 文字层始终在画布上方；被不透明模型挡住的刻度要按深度主动隐藏。
            // 原点 (0,0,0) 是坐标系的基准，即使被模型包住也保留，避免原点消失。
            if (eye && !item.origin && isPointOccluded(scene!, eye, item.position as [number, number, number])) {
                node.style.display = "none"
                continue
            }

            node.style.display = "block"
            node.style.left = point[0] + "px"
            node.style.top = point[1] + "px"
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
        overlay.style.zIndex = "10"

        this.el.appendChild(overlay)
        this.overlay = overlay
    }
}
