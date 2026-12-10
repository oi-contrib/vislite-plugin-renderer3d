import type {
    LoaderInputType,
    LoaderOptionsType
} from "../../types/Loader"
import type { ModelTextureType } from "../../types/ModelAsset"

export function extensionOf(name: string) {
    const clean = String(name || "").split("?")[0].split("#")[0]
    const dot = clean.lastIndexOf(".")
    return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : ""
}

export function baseName(uri: string) {
    return decodeURIComponent(String(uri || "").split("?")[0].split("#")[0])
        .replace(/\\/g, "/").split("/").pop()!.toLowerCase()
}

export function mimeFromName(name: string) {
    return ({
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp",
        gif: "image/gif",
        obj: "text/plain",
        mtl: "text/plain",
        stl: "model/stl",
        ply: "model/ply"
    } as { [key: string]: string })[extensionOf(name)] || "application/octet-stream"
}

export function dataUriToBytes(uri: string) {
    const comma = uri.indexOf(",")
    if (comma < 0) throw new Error("无效的 data URI")
    const header = uri.slice(5, comma)
    const body = uri.slice(comma + 1)
    const mimeType = header.split(";")[0] || "application/octet-stream"
    if (header.includes(";base64")) {
        const binary = atob(body)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
        return { bytes, mimeType }
    }
    return { bytes: new TextEncoder().encode(decodeURIComponent(body)), mimeType }
}

export function toBytes(source: ArrayBuffer | ArrayBufferView) {
    if (source instanceof ArrayBuffer) return new Uint8Array(source)
    if (ArrayBuffer.isView(source)) {
        return new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    }
    throw new Error("不支持的二进制输入")
}

export function resolveUrl(uri: string, baseUrl?: string) {
    const base = baseUrl || (typeof location !== "undefined" ? location.href : "http://localhost/")
    return new URL(uri, base).href
}

export function fileMapOf(files?: File[]) {
    const map = new Map<string, File>()
    for (const file of files || []) {
        if (!file || !file.name) continue
        map.set(file.name.toLowerCase(), file)
        map.set(baseName(file.name), file)
    }
    return map
}

async function fetchBytes(url: string) {
    if (typeof fetch !== "function") throw new Error("当前环境不支持 fetch，无法读取外部资源")
    const response = await fetch(url)
    if (!response.ok) throw new Error(`读取外部资源失败：${response.status} ${url}`)
    return new Uint8Array(await response.arrayBuffer())
}

export interface SourceContextType {
    bytes: Uint8Array
    name: string
    baseUrl?: string
    files: Map<string, File>
}

/**
 * 统一 URL / ArrayBuffer / File / Blob 输入，返回文件内容与相对路径上下文。
 */
export async function readSource(
    input: LoaderInputType,
    options: LoaderOptionsType,
    fallbackName: string
): Promise<SourceContextType> {
    const merged = { ...options }
    const files = fileMapOf(merged.files)

    if (typeof input === "string") {
        const url = resolveUrl(input)
        const bytes = await fetchBytes(url)
        const baseUrl = merged.baseUrl || new URL(".", url).href
        return { bytes, name: baseName(url), baseUrl, files }
    }

    if (input && typeof input === "object" && "url" in input && (input as any).url) {
        const typed = input as any
        const url = resolveUrl(typed.url)
        if (!merged.baseUrl) merged.baseUrl = typed.baseUrl || new URL(".", url).href
        if (typed.files) return readObject({ ...typed, url }, merged, url, fallbackName)
        const bytes = await fetchBytes(url)
        return { bytes, name: baseName(url), baseUrl: merged.baseUrl, files }
    }

    if (input && typeof input === "object" && "file" in input && (input as any).file) {
        const typed = input as any
        return readObject(typed, merged, undefined, fallbackName)
    }

    if (input && typeof input === "object" && "buffer" in input && (input as any).buffer) {
        const typed = input as any
        if (!merged.baseUrl && typed.baseUrl) merged.baseUrl = typed.baseUrl
        if (typed.files) Object.assign(files, fileMapOf(typed.files))
        return {
            bytes: toBytes(typed.buffer),
            name: typed.name || fallbackName,
            baseUrl: merged.baseUrl,
            files: fileMapOf(typed.files || merged.files)
        }
    }

    if (input instanceof ArrayBuffer || ArrayBuffer.isView(input)) {
        return { bytes: toBytes(input as ArrayBuffer | ArrayBufferView), name: fallbackName, baseUrl: merged.baseUrl, files }
    }

    if (input && typeof input === "object" && typeof (input as Blob).arrayBuffer === "function") {
        const blob = input as File
        return {
            bytes: new Uint8Array(await blob.arrayBuffer()),
            name: blob.name || fallbackName,
            baseUrl: merged.baseUrl,
            files
        }
    }

    throw new Error("无法识别的模型输入")
}

async function readObject(input: any, options: LoaderOptionsType, url: string | undefined, fallbackName: string) {
    const file = input.file as File
    if (file) {
        return {
            bytes: new Uint8Array(await file.arrayBuffer()),
            name: file.name || fallbackName,
            baseUrl: options.baseUrl || input.baseUrl,
            files: fileMapOf(input.files || options.files)
        }
    }
    if (input.buffer) {
        return {
            bytes: toBytes(input.buffer),
            name: input.name || fallbackName,
            baseUrl: options.baseUrl || input.baseUrl,
            files: fileMapOf(input.files || options.files)
        }
    }
    if (url) {
        const bytes = await fetchBytes(url)
        return { bytes, name: baseName(url), baseUrl: options.baseUrl || input.baseUrl, files: fileMapOf(input.files || options.files) }
    }
    throw new Error("文件输入缺少 file / buffer / url")
}

export async function readRelative(
    uri: string,
    context: SourceContextType,
    options: LoaderOptionsType
): Promise<Uint8Array | null> {
    if (!uri) return null
    if (uri.startsWith("data:")) return dataUriToBytes(uri).bytes
    const file = context.files.get(baseName(uri))
    if (file) return new Uint8Array(await file.arrayBuffer())
    const baseUrl = options.baseUrl || context.baseUrl
    if (!baseUrl) return null
    try {
        return await fetchBytes(resolveUrl(uri, baseUrl))
    } catch (error) {
        return null
    }
}

export function textOf(bytes: Uint8Array) {
    return new TextDecoder().decode(bytes)
}

export async function decodeTexture(
    bytes: Uint8Array,
    mimeType: string,
    options: LoaderOptionsType
): Promise<TexImageSource | null> {
    if (options.textures === false) return null
    const blob = new Blob([new Uint8Array(bytes)], { type: mimeType || "application/octet-stream" })
    if (typeof createImageBitmap === "function") {
        try {
            return await createImageBitmap(blob)
        } catch (error) {
            // 某些浏览器不支持 ImageBitmap 的图片格式，退回 HTMLImageElement。
        }
    }
    if (typeof Image === "undefined") return null

    const url = URL.createObjectURL(blob)
    try {
        return await new Promise<TexImageSource>((resolve, reject) => {
            const image = new Image()
            image.onload = () => resolve(image)
            image.onerror = () => reject(new Error("贴图解码失败"))
            image.src = url
        })
    } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
}

export async function textureFromUri(
    uri: string,
    context: SourceContextType,
    options: LoaderOptionsType
): Promise<ModelTextureType | null> {
    const bytes = await readRelative(uri, context, options)
    if (!bytes) return null
    const mimeType = mimeFromName(uri)
    let source: TexImageSource | null = null
    try {
        source = await decodeTexture(bytes, mimeType, options)
    } catch (error) {
        source = null
    }
    return {
        id: `texture-${baseName(uri)}`,
        name: baseName(uri),
        mimeType,
        bytes,
        source
    }
}

export function colorText(r: number, g: number, b: number, a = 1) {
    const to = (value: number) => Math.max(0, Math.min(255, Math.round(value)))
    return `rgba(${to(r)},${to(g)},${to(b)},${Math.max(0, Math.min(1, a))})`
}
