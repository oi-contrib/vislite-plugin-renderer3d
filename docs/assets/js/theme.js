/* 主题与代码着色。拆自原 docs.js，供文档壳与首页共用。 */
const THEME_KEY = "renderer3d-docs-theme";
const root = document.documentElement;

const LIGHT = {
    text: "#24324a",
    annotation: "#7a8799",
    insign: "#5f6f86",
    key: "#0b5ed7",
    string: "#0b7a53",
    funName: "#155fc4",
    execName: "#0f766e",
    type: "#0e7490",
    tag: "#155fc4",
    node: "#155fc4",
    attrKey: "#9a5b00",
    attrValue: "#0b7a53",
    selector: "#155fc4",
    number: "#b45309",
    keyword: "#7135d6",
    command: "#155fc4",
    option: "#9a5b00",
    argument: "#0b7a53",
    variable: "#a21caf"
};

const DARK = {
    text: "#d7e1f0",
    annotation: "#72849c",
    insign: "#8b9bb4",
    key: "#79b8ff",
    string: "#7ee2b8",
    funName: "#79b8ff",
    execName: "#5eead4",
    type: "#67e8f9",
    tag: "#7dd3fc",
    node: "#7dd3fc",
    attrKey: "#fbbf24",
    attrValue: "#7ee2b8",
    selector: "#7dd3fc",
    number: "#fbbf24",
    keyword: "#c4b5fd",
    command: "#7dd3fc",
    option: "#fbbf24",
    argument: "#7ee2b8",
    variable: "#f0abfc"
};

export function currentTheme() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

export function codeColors(theme = currentTheme()) {
    return theme === "dark" ? DARK : LIGHT;
}

export function paintCode(theme = currentTheme(), scope = document) {
    const blocks = scope.querySelectorAll("pre[tag]");
    for (const block of blocks) {
        if (!block.hasAttribute("data-code")) {
            block.setAttribute("data-code", block.textContent);
        } else {
            block.textContent = block.getAttribute("data-code");
        }
    }
    if (window.Shader) {
        window.Shader.shader(scope.querySelector("main") || scope.body || scope, {
            colors: theme === "dark" ? DARK : LIGHT
        });
    }
}

export function setTheme(theme, repaint = true, scope = document, storageKey = THEME_KEY) {
    const isDark = theme === "dark";
    root.setAttribute("data-theme", isDark ? "dark" : "light");
    try {
        localStorage.setItem(storageKey, isDark ? "dark" : "light");
    } catch (error) { /* 本地存储不可用时忽略 */ }

    const btn = document.querySelector("[data-theme-toggle]");
    if (btn) {
        btn.setAttribute("aria-label", isDark ? "切换到浅色主题" : "切换到深色主题");
        btn.setAttribute("title", isDark ? "切换到浅色主题" : "切换到深色主题");
    }

    if (repaint) paintCode(isDark ? "dark" : "light", scope);
    window.dispatchEvent(new CustomEvent("theme:change", { detail: { theme: isDark ? "dark" : "light" } }));
}

export function initTheme({ onChange, storageKey = THEME_KEY, defaultTheme } = {}) {
    let theme = currentTheme();
    try {
        const stored = localStorage.getItem(storageKey);
        if (stored === "dark" || stored === "light") theme = stored;
        else if (defaultTheme === "dark" || defaultTheme === "light") theme = defaultTheme;
    } catch (error) { /* 忽略 */ }
    setTheme(theme, false, document, storageKey);

    const btn = document.querySelector("[data-theme-toggle]");
    if (!btn) return;
    btn.addEventListener("click", () => {
        const next = currentTheme() === "dark" ? "light" : "dark";
        setTheme(next, true, document, storageKey);
        if (onChange) onChange(next);
    });
}
