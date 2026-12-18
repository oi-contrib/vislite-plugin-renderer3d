/* 左栏只列页面级大类；每组可折叠。 */
import { DOC_GROUPS, DOC_PAGES } from "./data/docs-manifest.js?v=20261218docs19";

function buildGroup(group, activeId) {
    const groupEl = document.createElement("div");
    groupEl.className = "side-group";

    const title = document.createElement("button");
    title.type = "button";
    title.className = "side-group-title";
    title.setAttribute("aria-expanded", "true");
    title.innerHTML = '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m2 4 4 4 4-4" stroke="currentColor" stroke-width="1.3"/></svg>';
    title.append(document.createTextNode(group.label));

    const links = document.createElement("div");
    links.className = "side-links";

    for (const item of group.items) {
        const link = document.createElement("a");
        link.className = "side-link" + (item.id === activeId ? " is-active" : "");
        link.href = item.href || `./index.html?doc=${encodeURIComponent(item.id)}`;
        link.textContent = item.title;
        link.dataset.doc = item.id;
        links.appendChild(link);

        if (item.children && item.children.length) {
            const subnav = document.createElement("div");
            subnav.className = "side-subnav";
            for (const child of item.children) {
                const childLink = document.createElement("a");
                childLink.className = "side-link is-sub tutorial-sub-link";
                childLink.href = `./index.html?doc=${encodeURIComponent(item.id)}#${encodeURIComponent(child.id)}`;
                childLink.textContent = child.title;
                childLink.dataset.target = child.id;
                if (child.sub) childLink.classList.add("is-child");
                subnav.appendChild(childLink);
            }
            links.appendChild(subnav);
        }
    }

    title.addEventListener("click", () => {
        const collapsed = groupEl.classList.toggle("is-collapsed");
        title.setAttribute("aria-expanded", collapsed ? "false" : "true");
    });

    groupEl.append(title, links);
    return groupEl;
}

function renderNav(nav, groups, activeId) {
    if (!nav) return;
    nav.innerHTML = "";
    for (const group of groups) nav.appendChild(buildGroup(group, activeId));
}

export function renderSidebar(activeId) {
    renderNav(document.getElementById("doc-sidebar"), DOC_GROUPS, activeId);
}

export function renderMobileNav(activeId) {
    renderNav(document.getElementById("mobile-doc-nav"), DOC_GROUPS, activeId);
}

export function setActivePage(activeId) {
    const links = document.querySelectorAll("#doc-sidebar .side-link, #mobile-doc-nav .side-link, #mobile-nav .docs-mobile-global a[data-doc]");
    for (const link of links) link.classList.toggle("is-active", link.dataset.doc === activeId);
}

export function currentPage(id) {
    return DOC_PAGES.find((item) => item.id === id) || null;
}
