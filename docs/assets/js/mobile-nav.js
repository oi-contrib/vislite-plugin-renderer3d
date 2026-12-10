/* 移动端侧栏菜单：复用桌面侧栏的组件结构，保证交互和视觉一致。 */
export function initMobileNav() {
    const toggle = document.querySelector("[data-mobile-toggle]");
    const panel = document.getElementById("mobile-nav");
    if (!toggle || !panel) return;

    const close = () => {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "打开导航");
        document.body.classList.remove("is-mobile-menu-open");
    };

    const open = () => {
        panel.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
        toggle.setAttribute("aria-label", "关闭导航");
        document.body.classList.add("is-mobile-menu-open");
    };

    toggle.addEventListener("click", () => {
        if (panel.hidden) open();
        else close();
    });

    panel.addEventListener("click", (event) => {
        if (event.target.closest("a")) close();
    });

    document.addEventListener("pointerdown", (event) => {
        if (panel.hidden) return;
        if (panel.contains(event.target) || toggle.contains(event.target)) return;
        close();
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") close();
    });

    window.addEventListener("resize", () => {
        if (window.innerWidth > 900) close();
    });
}
