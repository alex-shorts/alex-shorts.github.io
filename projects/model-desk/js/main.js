const app = document.getElementById("app");
let current = null;
const v = "13";

function highlight(hash) {
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const on = (a.dataset.nav === "edit" && hash.startsWith("#/edit"))
      || (a.dataset.nav === "mold" && hash.startsWith("#/mold"))
      || (a.dataset.nav === "comments" && hash.startsWith("#/comments"))
      || (a.dataset.nav === "home" && !hash.startsWith("#/edit") && !hash.startsWith("#/p/") && !hash.startsWith("#/comments") && !hash.startsWith("#/mold"));
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

async function render() {
  const hash = location.hash || "#/";
  highlight(hash);
  if (current?.destroy) current.destroy();
  current = null;
  app.innerHTML = `<p class="page">Loading the desk…</p>`;
  try {
    if (hash.startsWith("#/edit")) {
      const { showEditor } = await import(`./editor.js?v=${v}`);
      current = await showEditor(app, hash);
    } else if (hash.startsWith("#/mold")) {
      const { showMoldPage } = await import(`./mold-page.js?v=${v}`);
      current = await showMoldPage(app);
    } else if (hash.startsWith("#/comments")) {
      const { showAllComments } = await import(`./gallery.js?v=${v}`);
      current = await showAllComments(app);
    } else if (hash.startsWith("#/p/")) {
      const { showViewer } = await import(`./viewer.js?v=${v}`);
      current = await showViewer(app, hash.slice(4));
    } else {
      const { showGallery } = await import(`./gallery.js?v=${v}`);
      current = await showGallery(app);
    }
  } catch (err) {
    console.error(err);
    app.innerHTML = `<p class="page">The desk did not start. ${String(err.message || err)}</p>`;
  }
}

addEventListener("hashchange", render);
render();
