/* 示例库筛选。 */
const LABELS = { all: "全部示例", "柱体": "柱体", "散点": "散点", "交互": "交互", "曲面": "曲面", "折线": "折线", "曲线": "曲线", "球体": "球体" };

export function initGallery() {
    const filters = document.getElementById("examples-filters");
    const heading = document.getElementById("examples-heading");
    if (!filters || !heading) return;

    const buttons = Array.from(filters.querySelectorAll("[data-filter]"));
    const cards = Array.from(document.querySelectorAll(".example-card"));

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
        if (!button) return;
        applyFilter(button.getAttribute("data-filter"));
    });
}
