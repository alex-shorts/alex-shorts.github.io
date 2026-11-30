import { showEditor } from "./editor.js";
import { showGallery } from "./gallery.js";
import { showViewer } from "./viewer.js";

const app = document.getElementById("app");
let current = null;

function highlight(hash) {
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const on = (a.dataset.nav === "edit" && hash.startsWith("#/edit"))
      || (a.dataset.nav === "home" && !hash.startsWith("#/edit") && !hash.startsWith("#/p/"));
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

async function render() {
  const hash = location.hash || "#/";
  highlight(hash);
  if (current?.destroy) current.destroy();
  current = null;
  app.innerHTML = "";
  try {
    if (hash.startsWith("#/edit")) current = await showEditor(app, hash);
    else if (hash.startsWith("#/p/")) current = await showViewer(app, hash.slice(4));
    else current = await showGallery(app);
  } catch (err) {
    console.error(err);
    app.innerHTML = `<p class="page">Something went wrong: ${String(err.message || err)}</p>`;
  }
}

addEventListener("hashchange", render);
render();
