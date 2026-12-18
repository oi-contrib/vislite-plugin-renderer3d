/* 搜索：首次打开时按 manifest 拉取所有片段，动态生成索引。 */
import { allSearchPages } from "./data/docs-manifest.js?v=20261218docs19";

const MAX_RESULTS = 18;

function normalize(text) {
    return (text || "").replace(/\s+/g, " ").trim();
}

function stripHtml(html) {
    return normalize(html.replace(/<[^>]*>/g, " "));
}

function parsePage(html, page) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const root = doc.querySelector("article") || doc.body;
    const headings = Array.from(root.querySelectorAll("h1[id], h2[id], h3[id]")).map((heading) => ({
        id: heading.id,
        title: normalize(heading.textContent),
        level: heading.tagName.toLowerCase()
    }));
    return {
        id: page.id,
        title: page.title,
        meta: page.group ? `文档 · ${page.group}` : "示例",
        summary: page.summary || "",
        keywords: page.keywords || "",
        text: stripHtml(root.textContent || ""),
        headings
    };
}

async function buildIndex() {
    const pages = allSearchPages();
    const loaded = await Promise.all(pages.map(async (page) => {
        try {
            const response = await fetch(page.src);
            if (!response.ok) throw new Error(String(response.status));
            return parsePage(await response.text(), page);
        } catch (error) {
            return {
                id: page.id,
                title: page.title,
                meta: page.group ? `文档 · ${page.group}` : "示例",
                summary: page.summary || "",
                keywords: page.keywords || "",
                text: "",
                headings: []
            };
        }
    }));

    const items = [];
    for (const page of loaded) {
        items.push({
            title: page.title,
            meta: page.meta,
            href: `./index.html?doc=${encodeURIComponent(page.id)}`,
            searchText: `${page.title} ${page.summary} ${page.keywords} ${page.text}`.toLowerCase(),
            titleText: page.title.toLowerCase(),
            headingText: page.headings.map((heading) => heading.title.toLowerCase()).join(" ")
        });

        for (const heading of page.headings) {
            if (heading.level === "h1") continue;
            items.push({
                title: heading.title,
                meta: `${page.meta} · ${page.title}`,
                href: `./index.html?doc=${encodeURIComponent(page.id)}#${heading.id}`,
                searchText: `${heading.title} ${page.searchText}`.toLowerCase(),
                titleText: heading.title.toLowerCase(),
                headingText: heading.title.toLowerCase()
            });
        }
    }
    return items;
}

export function initSearch() {
    const overlay = document.getElementById("search-overlay");
    const input = document.getElementById("search-input");
    const list = document.getElementById("search-results");
    const empty = document.getElementById("search-empty");
    if (!overlay || !input || !list) return { open: () => {}, close: () => {} };

    let current = -1;
    let cache = null;
    let loading = null;

    const ensureIndex = () => {
        if (cache) return Promise.resolve(cache);
        if (!loading) {
            loading = buildIndex().then((items) => {
                cache = items;
                loading = null;
                return items;
            }).catch(() => {
                cache = [];
                loading = null;
                return cache;
            });
        }
        return loading;
    };

    const open = () => {
        overlay.hidden = false;
        document.body.classList.add("is-locked");
        input.value = "";
        setTimeout(() => input.focus(), 0);
        ensureIndex().then(() => render(input.value));
    };

    const close = () => {
        overlay.hidden = true;
        document.body.classList.remove("is-locked");
        current = -1;
    };

    const score = (item, q) => {
        if (!q) return 1;
        if (item.titleText === q) return 100;
        if (item.titleText.startsWith(q)) return 60;
        if (item.titleText.includes(q)) return 40;
        if (item.headingText.includes(q)) return 22;
        if (item.searchText.includes(q)) return 8;
        return 0;
    };

    const render = (query) => {
        const q = normalize(query).toLowerCase();
        list.innerHTML = "";
        current = -1;

        if (!cache) {
            empty.hidden = false;
            empty.textContent = "正在建立索引…";
            return;
        }

        const results = cache
            .map((item) => ({ item, score: score(item, q) }))
            .filter((entry) => entry.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, MAX_RESULTS);

        if (!results.length) {
            empty.hidden = false;
            empty.textContent = "没有匹配的条目，试试 “曲面” 或 “正交”。";
            return;
        }
        empty.hidden = true;

        results.forEach((entry, index) => {
            const link = document.createElement("a");
            link.className = "search-result";
            link.href = entry.item.href;
            link.dataset.index = String(index);

            const title = document.createElement("span");
            title.className = "search-result-title";
            title.textContent = entry.item.title;

            const meta = document.createElement("span");
            meta.className = "search-result-meta";
            meta.textContent = entry.item.meta;

            link.append(title, meta);
            list.appendChild(link);
        });
        highlight(0);
    };

    const highlight = (index) => {
        const links = list.querySelectorAll(".search-result");
        if (!links.length) return;
        let next = index;
        if (next < 0) next = 0;
        if (next >= links.length) next = links.length - 1;
        current = next;
        links.forEach((link, i) => link.classList.toggle("is-current", i === next));
        links[next].scrollIntoView({ block: "nearest" });
    };

    const jump = () => {
        const links = list.querySelectorAll(".search-result");
        if (!links.length) return;
        const link = links[current < 0 ? 0 : current];
        if (link) {
            close();
            window.location.href = link.href;
        }
    };

    document.addEventListener("click", (event) => {
        const trigger = event.target.closest ? event.target.closest("[data-open-search]") : null;
        if (trigger) {
            event.preventDefault();
            open();
            return;
        }
        if (event.target.closest && event.target.closest(".search-result")) {
            close();
            return;
        }
        if (event.target === overlay) close();
    });

    const closeBtn = overlay.querySelector("[data-close-search]");
    if (closeBtn) closeBtn.addEventListener("click", close);

    input.addEventListener("input", () => {
        const query = input.value;
        if (!cache) {
            ensureIndex().then(() => render(query));
        } else {
            render(query);
        }
    });

    input.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            close();
        } else if (event.key === "ArrowDown") {
            event.preventDefault();
            highlight(current + 1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            highlight(current - 1);
        } else if (event.key === "Enter") {
            event.preventDefault();
            jump();
        }
    });

    document.addEventListener("keydown", (event) => {
        const key = event.key.toLowerCase();
        if ((event.metaKey || event.ctrlKey) && key === "k") {
            event.preventDefault();
            if (overlay.hidden) open();
            else close();
        } else if (event.key === "Escape" && !overlay.hidden) {
            close();
        }
    });


    return { open, close, reload: () => { cache = null; } };
}
