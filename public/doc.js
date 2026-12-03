// Progressive enhancement for the exported documentation pages. The HTML is a
// generated export, so nothing here changes its content — it only restores
// structure the export lost and adds reading affordances on top.
(() => {
  // 1. Outline depth. The export writes nested list items as plain <p> whose
  //    indentation is leading spaces ("    1. ..."), which HTML collapses to
  //    nothing — so every level rendered flush left. Measure the spaces and
  //    hand the depth to CSS.
  const INDENT_UNIT = 4; // spaces per level, as emitted by the exporter
  for (const p of document.querySelectorAll(".wrap > p")) {
    const leading = /^([ \t]+)/.exec(p.textContent || "");
    if (!leading) continue;
    const depth = Math.min(Math.floor(leading[1].replace(/\t/g, "    ").length / INDENT_UNIT), 6);
    if (depth > 0) p.style.setProperty("--depth", String(depth));
  }

  // 2. Screenshots are the substance of these docs but have to be capped to
  //    stay readable inline, so make them open full size.
  const lightbox = document.createElement("div");
  lightbox.className = "lightbox";
  lightbox.innerHTML = '<img alt="" />';
  const lightboxImg = lightbox.querySelector("img");
  document.body.appendChild(lightbox);

  const closeLightbox = () => {
    lightbox.classList.remove("open");
    lightboxImg.removeAttribute("src");
  };

  document.addEventListener("click", (e) => {
    const img = e.target.closest(".img-wrap img");
    if (!img) return;
    lightboxImg.src = img.currentSrc || img.src;
    lightboxImg.alt = img.alt || "";
    lightbox.classList.add("open");
  });

  lightbox.addEventListener("click", closeLightbox);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lightbox.classList.contains("open")) closeLightbox();
  });

  // 3. Reading progress — these pages are long, so show how far down you are.
  const progress = document.querySelector(".doc-progress");
  if (progress) {
    const update = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const pct = scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0;
      progress.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  }
})();
