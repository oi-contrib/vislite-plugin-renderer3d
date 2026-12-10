/* 右栏只显示当前片段的 h2 / h3。 */
function headingText(el) {
    return (el.textContent || "").replace(/\s+/g, " ").trim();
}

export function buildToc(scope = document.getElementById("doc-body")) {
    const list = document.getElementById("toc-list");
    const panel = document.getElementById("page-toc");
    if (!list || !panel) return [];

    list.innerHTML = "";
    const headings = scope
        ? Array.from(scope.querySelectorAll("h2[id], h3[id]"))
        : [];

    if (!headings.length) {
        panel.hidden = true;
        return [];
    }

    panel.hidden = false;
    for (const heading of headings) {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.className = "toc-link";
        link.href = `#${heading.id}`;
        link.textContent = headingText(heading);
        link.dataset.target = heading.id;
        if (heading.tagName === "H3") link.classList.add("is-sub");
        li.appendChild(link);
        list.appendChild(li);
    }

    return headings;
}

export function initScrollSpy(headings = []) {
    if (!headings.length) return;

    const links = Array.from(document.querySelectorAll("#toc-list .toc-link"));
    let ticking = false;

    const setActive = (id) => {
        for (const link of links) {
            link.classList.toggle("is-active", link.dataset.target === id);
        }
    };

    const measure = () => {
        ticking = false;
        const line = 100;
        let id = headings[0].id;

        for (const heading of headings) {
            if (heading.getBoundingClientRect().top - line <= 0) id = heading.id;
            else break;
        }

        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
            id = headings[headings.length - 1].id;
        }
        setActive(id);
        const tutorialTarget = ["three-things", "lesson-1", "camera"].includes(id) ? "three-things" : id;
        for (const link of document.querySelectorAll(".tutorial-sub-link")) {
            link.classList.toggle("is-active", link.dataset.target === tutorialTarget);
        }
    };

    const schedule = () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(measure);
    };

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    measure();
}
