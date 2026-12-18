/* 示例库筛选。卡片由 EXAMPLES 数据生成：标题、说明、分类只有 examples.js 一处来源。 */
import { EXAMPLES } from "./data/examples.js";

const LABELS = { all: "全部示例", "场景": "场景", "柱体": "柱体", "散点": "散点", "交互": "交互", "曲面": "曲面", "折线": "折线", "曲线": "曲线", "球体": "球体" };

const CARD_ARROW = '<span class="example-go"><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" stroke="currentColor" stroke-width="1.4"/></svg></span>';

function cardHTML(id, item, index) {
    const imageLoading = index < 6 ? "eager" : "lazy";
    return [
        `<article class="example-card" data-category="${item.category}">`,
        '    <div class="example-thumb">',
        `        <img src="./assets/examples/thumbs/${id}.webp" alt="${item.title}预览" width="512" height="320" loading="${imageLoading}" fetchpriority="${index < 2 ? "high" : "auto"}" decoding="async">`,
        '        <span class="example-thumb-link"><span>打开示例 →</span></span>',
        '    </div>',
        '    <div class="example-body">',
        '        <div class="example-name">',
        `            ${item.title}`,
        `            ${CARD_ARROW}`,
        '        </div>',
        `        <div class="example-meta">${item.meta}</div>`,
        '    </div>',
        `    <a class="example-title-link" target="_blank" rel="noopener" href="./index.html?doc=playground&example=${id}" aria-label="打开${item.title}示例"></a>`,
        '</article>'
    ].join("\n");
}

function renderCards(grid) {
    const ids = Object.keys(EXAMPLES);
    grid.innerHTML = ids.map((id, index) => cardHTML(id, EXAMPLES[id], index)).join("\n                ");
    return Array.from(grid.querySelectorAll(".example-card"));
}

export function initGallery() {
    const filters = document.getElementById("examples-filters");
    const heading = document.getElementById("examples-heading");
    const grid = document.getElementById("example-grid");
    if (!filters || !heading || !grid) return;

    const cards = renderCards(grid);

    // 分类数量按真实卡片统计，不会和卡片对不上
    const counts = { all: cards.length };
    for (const card of cards) {
        const category = card.getAttribute("data-category");
        counts[category] = (counts[category] || 0) + 1;
    }

    const buttons = Array.from(filters.querySelectorAll("[data-filter]"));

    for (const button of buttons) {
        const filter = button.getAttribute("data-filter");
        const countEl = button.querySelector(".filter-count");
        const count = counts[filter] || 0;
        if (countEl) countEl.textContent = String(count);
        // 没有示例的分类不显示，点进去不会是一片空白
        if (filter !== "all" && count === 0) button.hidden = true;
    }

    const applyFilter = (filter) => {
        let visible = 0;
        for (const button of buttons) {
            const active = button.getAttribute("data-filter") === filter;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", active ? "true" : "false");
        }
        for (const card of cards) {
            const show = filter === "all" || card.getAttribute("data-category") === filter;
            card.hidden = !show;
            if (show) visible += 1;
        }
        heading.textContent = LABELS[filter] || "全部示例";
    };

    filters.addEventListener("click", (event) => {
        const button = event.target.closest ? event.target.closest("[data-filter]") : null;
        if (!button || button.hidden) return;
        applyFilter(button.getAttribute("data-filter"));
    });
}
