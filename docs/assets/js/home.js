/* 营销首页：主题、移动导航、复制、搜索。 */
import { initTheme } from "./theme.js?v=20261218docs19";
import { initCopy } from "./content-tools.js";
import { initMobileNav } from "./mobile-nav.js";
import { initSearch } from "./search.js";
import { initHeroScene } from "./hero-scene.js?v=20261217hero4";

initTheme();
initCopy();
initMobileNav();
initSearch();
initHeroScene();
document.documentElement.classList.add("docs-ready");
