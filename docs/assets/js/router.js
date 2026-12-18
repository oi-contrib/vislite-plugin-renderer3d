/* 单页路由：?doc=id[#anchor]，内容按需 fetch，片段只含 <article>。 */
import { DOC_PAGES, SHOWCASE_PAGES } from "./data/docs-manifest.js?v=20261218docs19";

const cache = new Map();
const FETCH_TIMEOUT = 12000;

function skeletonHTML() {
    const template = document.getElementById("doc-skeleton-template");
    if (template) return template.innerHTML;
    return '<p class="doc-placeholder">正在加载文档…</p>';
}

function showSkeleton(body) {
    body.setAttribute("aria-busy", "true");
    body.innerHTML = skeletonHTML();
}

function finishLoading(body) {
    body.setAttribute("aria-busy", "false");
}

function resolvePage(id) {
    const doc = DOC_PAGES.find((item) => item.id === id);
    if (doc) return Object.assign({}, doc, { showcase: false });
    if (SHOWCASE_PAGES[id]) return Object.assign({}, SHOWCASE_PAGES[id], { showcase: true });
    return null;
}

function currentRoute() {
    const params = new URLSearchParams(window.location.search);
    return {
        id: params.get("doc") || "overview",
        hash: window.location.hash || ""
    };
}

async function fetchPage(page) {
    if (cache.has(page.id)) return cache.get(page.id);
    // no-cache：页面片段不带版本号，改完文档刷新就能看到，不会被浏览器启发式缓存挡住
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
    try {
        const response = await fetch(page.src, { cache: "no-cache", signal: controller.signal });
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        const html = await response.text();
        cache.set(page.id, html);
        return html;
    } catch (error) {
        if (error && error.name === "AbortError") {
            throw new Error(`请求超过 ${FETCH_TIMEOUT / 1000} 秒未完成`);
        }
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

function setChrome(page) {
    document.title = `${page.title} · @vislite/renderer3d`;
    document.documentElement.classList.toggle("doc-showcase-boot", !!page.showcase);

    const body = document.body;
    for (const cls of ["examples-page", "playground-page"]) body.classList.remove(cls);
    if (page.id === "examples") body.classList.add("examples-page");
    if (page.id === "playground") body.classList.add("playground-page");

    const layout = document.getElementById("doc-layout");
    if (layout) layout.classList.toggle("is-showcase", !!page.showcase);

    const footer = document.getElementById("site-footer");
    if (footer) footer.hidden = !!page.showcase;

    const breadcrumb = document.getElementById("doc-breadcrumb");
    if (breadcrumb) {
        if (page.showcase) {
            breadcrumb.hidden = true;
        } else {
            breadcrumb.hidden = false;
            breadcrumb.innerHTML = "";
            const home = document.createElement("a");
            home.href = "./home.html";
            home.textContent = "首页";
            const sep = document.createElement("span");
            sep.className = "sep";
            sep.textContent = "/";
            const group = document.createElement("span");
            group.textContent = page.group || "指南";
            const sep2 = document.createElement("span");
            sep2.className = "sep";
            sep2.textContent = "/";
            const title = document.createElement("span");
            title.textContent = page.title;
            breadcrumb.append(home, sep, group, sep2, title);
        }
    }

    const route = page.route || (page.showcase ? "examples" : "guide");
    for (const link of document.querySelectorAll("[data-route]")) {
        const active = link.dataset.route === route;
        link.classList.toggle("is-active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
}

function scrollToHash(hash) {
    if (!hash) {
        window.scrollTo({ top: 0, behavior: "auto" });
        return;
    }
    const target = document.getElementById(hash.replace(/^#/, ""));
    if (target) {
        requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
    }
}

async function render(id) {
    const page = resolvePage(id);
    const body = document.getElementById("doc-body");
    if (!body) return;

    if (!page) {
        finishLoading(body);
        body.innerHTML = `<div class="doc-error"><h1>页面不存在</h1><p>没有找到 <code>${id}</code> 对应的文档。</p><p><a class="text-link" href="./index.html?doc=overview">返回概览</a></p></div>`;
        document.title = "页面不存在 · @vislite/renderer3d";
        return;
    }

    // 先切到目标页的壳（示例页全宽、隐藏页脚），再显示骨架，避免加载中先闪一下三栏和页脚
    setChrome(page);
    showSkeleton(body);

    try {
        const html = await fetchPage(page);
        body.innerHTML = html;
        finishLoading(body);
        setChrome(page);
        document.dispatchEvent(new CustomEvent("doc:loaded", {
            detail: { page, hash: window.location.hash }
        }));
        scrollToHash(window.location.hash);
    } catch (error) {
        finishLoading(body);
        body.innerHTML = `<div class="doc-error"><h1>文档加载失败</h1><p class="error-detail">${error.message}</p><p>请确认通过本地 HTTP 服务访问，并检查 <code>${page.src}</code> 是否存在。</p><p><a class="text-link" href="./index.html?doc=overview">返回概览</a></p></div>`;
    }
}

export function navigate(id, hash = "", { replace = false, search = "" } = {}) {
    const params = new URLSearchParams(search || "");
    params.set("doc", id);
    const url = `./index.html?${params.toString()}${hash || ""}`;
    if (replace) history.replaceState({ doc: id }, "", url);
    else history.pushState({ doc: id }, "", url);
    render(id);
}

export function startRouter() {
    const route = currentRoute();
    if (!route.id) route.id = "overview";

    if (!new URLSearchParams(window.location.search).get("doc")) {
        history.replaceState({ doc: route.id }, "", `./index.html?doc=${route.id}${route.hash}`);
    }

    document.addEventListener("click", (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest ? event.target.closest("a[href]") : null;
        if (!link || link.target === "_blank" || link.hasAttribute("download")) return;

        const url = new URL(link.href, window.location.href);
        if (url.origin !== window.location.origin) return;
        if (url.pathname !== window.location.pathname) return;
        const doc = url.searchParams.get("doc");
        if (!doc) return;

        event.preventDefault();
        if (doc === currentRoute().id) {
            history.pushState({ doc }, "", url.href);
            if (url.search !== window.location.search) render(doc);
            else scrollToHash(url.hash);
        } else {
            navigate(doc, url.hash, { search: url.search });
        }
    });

    window.addEventListener("popstate", () => {
        const next = currentRoute();
        render(next.id || "overview");
    });

    render(route.id);
}
