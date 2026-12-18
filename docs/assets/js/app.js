/* 文档壳入口：主题、导航、路由、目录、搜索与页面级工具。 */
import { initTheme, paintCode } from "./theme.js?v=20261218docs19";
import { initCopy, initPrint } from "./content-tools.js";
import { initMobileNav } from "./mobile-nav.js?v=20261127a8";
import { initSearch } from "./search.js?v=20261216layer";
import { renderSidebar, renderMobileNav, setActivePage } from "./docs-nav.js?v=20261216layer";
import { buildToc, initScrollSpy } from "./toc.js?v=20261127a5";
import { startRouter } from "./router.js?v=20261218docs19";
import { initGallery } from "./gallery.js?v=20261218docs19";
import { initPlayground } from "./playground.js?v=20261218docs19";

const params = new URLSearchParams(window.location.search);
const initialId = params.get("doc") || "overview";

initTheme();
initCopy();
initPrint();
initMobileNav();
initSearch();
renderSidebar(initialId);
renderMobileNav(initialId);

document.addEventListener("doc:loaded", (event) => {
    const page = event.detail.page;
    setActivePage(page.id);

    const headings = buildToc(document.getElementById("doc-body"));
    initScrollSpy(headings);
    paintCode();

    if (page.id === "examples") initGallery();
    if (page.id === "playground") initPlayground();
});

startRouter();
document.documentElement.classList.add("docs-ready");
