/* 编辑器静态壳缓存；不缓存用户导入的模型与工程数据。 */
const CACHE = "renderer3d-editor-v79";
const ASSETS = [
    "./",
    "./index.html",
    "./editor.css",
    "./editor-main.js",
    "./editor-scene.js",
    "../assets/js/theme.js",
    "./model-io.js",
    "./vendor/vislite.umd.min.js",
    "./vendor/renderer3d.min.js",
    "./vendor/obj.esm.min.mjs",
    "./vendor/stl.esm.min.mjs",
    "./vendor/ply.esm.min.mjs",
    "./manifest.webmanifest",
    "./icons/icon.svg",
    "./icons/icon-192.png",
    "./icons/icon-512.png",
    "./icons/apple-touch-icon.png",
    "../assets/logo.svg",
    "./icons/favicon.svg"
];

self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    const scopePath = new URL("./", self.location).pathname;
    const sharedAssetsPath = new URL("../assets/", self.location).pathname;
    if (!url.pathname.startsWith(scopePath) && !url.pathname.startsWith(sharedAssetsPath)) return;

    // 静态壳走网络优先，避免改完脚本/样式后仍被旧缓存覆盖；离线时再回退缓存。
    event.respondWith(
        fetch(request).then((response) => {
            if (response.ok) {
                const copy = response.clone();
                caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
        }).catch(() => caches.match(request, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            if (request.mode === "navigate") return caches.match("./index.html");
            return Response.error();
        }))
    );
});
