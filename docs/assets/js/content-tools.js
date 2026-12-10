/* 代码复制与打印。 */
function legacyCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
        document.execCommand("copy");
    } catch (error) { /* 忽略 */ }
    document.body.removeChild(ta);
    return Promise.resolve();
}

function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
    }
    return legacyCopy(text);
}

export function initCopy() {
    document.addEventListener("click", (event) => {
        const btn = event.target.closest ? event.target.closest("[data-copy]") : null;
        if (!btn) return;

        const card = btn.closest(".code-card");
        const pre = card ? card.querySelector("pre") : null;
        const text = pre ? (pre.getAttribute("data-code") || pre.textContent) : "";
        if (!text) return;

        copyText(text).then(() => {
            const label = btn.getAttribute("data-label") || btn.textContent;
            btn.setAttribute("data-label", label);
            btn.textContent = "已复制";
            setTimeout(() => { btn.textContent = label; }, 1400);
        });
    });
}

export function initPrint() {
    document.addEventListener("click", (event) => {
        const btn = event.target.closest ? event.target.closest("[data-print]") : null;
        if (!btn) return;
        window.print();
    });
}
