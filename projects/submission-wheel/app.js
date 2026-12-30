(function () {
  const data = window.SUBMISSION_DATA;
  const cats = data.categories;
  const accents = {
    "christ-god": "#8a4b1f",
    "marriage-women": "#8a3d4d",
    "parents-children": "#3f5d45",
    "masters-servants": "#3d4f63",
    "government-rulers": "#3c4a78",
    "elders-leaders": "#6d3b32",
    "one-another": "#2f5d58",
    "creation-powers": "#4a3f6b",
    "instruction-correction": "#8a6230",
  };

  const els = {
    app: document.getElementById("app"),
    drum: document.getElementById("drum"),
    paneA: document.getElementById("pane-a"),
    paneB: document.getElementById("pane-b"),
    sheet: document.getElementById("sheet"),
    sheetTitle: document.getElementById("sheet-title"),
    sheetBody: document.getElementById("sheet-body"),
    compareBtn: document.getElementById("compare-btn"),
    matchBar: document.getElementById("match-bar"),
    matchText: document.getElementById("match-text"),
  };

  const state = {
    cat: 0,
    verse: cats.map(() => 0),
    compare: false,
    catB: 1,
    verseB: 0,
    highlight: null,
  };

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

  function escapeHtml(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function haptic() {
    if (reduceMotion) return;
    if (navigator.vibrate) navigator.vibrate(8);
  }

  function renderDrum() {
    els.drum.innerHTML = cats.map((cat, i) =>
      `<button type="button" class="drum-item" data-cat="${i}">${escapeHtml(cat.name)}</button>`
    ).join("");
    els.drum.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => goCat(Number(btn.dataset.cat)));
    });
  }

  function paintDrum() {
    const items = [...els.drum.querySelectorAll(".drum-item")];
    items.forEach((item, i) => {
      const d = i - state.cat;
      const y = d * 28;
      const rot = reduceMotion ? 0 : d * -28;
      const scale = d === 0 ? 1 : 0.86;
      const opacity = Math.abs(d) > 2 ? 0 : d === 0 ? 1 : 0.38;
      item.style.transform = `translateY(calc(-50% + ${y}px)) rotateX(${rot}deg) scale(${scale})`;
      item.style.opacity = String(opacity);
      item.style.pointerEvents = Math.abs(d) > 2 ? "none" : "auto";
      item.classList.toggle("is-on", d === 0);
      item.setAttribute("aria-current", d === 0 ? "true" : "false");
    });
  }

  function cardHtml(cat, vi, pane) {
    const v = cat.verses[vi];
    const words = v.words.map((w) =>
      `<button type="button" class="word${state.highlight === w.id ? " is-on" : ""}" data-word="${escapeHtml(w.id)}">
        <strong>${escapeHtml(w.label)}</strong> ${escapeHtml(w.display)}
        <span> · ${escapeHtml(w.gloss)}</span>
      </button>`
    ).join("");
    const note = v.note ? `<p class="card-note">${escapeHtml(v.note)}</p>` : "";
    const match = state.highlight && v.words.some((w) => w.id === state.highlight);
    return `<article class="card${match ? " is-match" : ""}" data-pane="${pane}" data-vi="${vi}">
      <div class="card-inner">
        <p class="ref">${escapeHtml(v.ref)} · ESV</p>
        <p class="verse">${escapeHtml(v.text)}</p>
        <div class="words">${words}</div>
        ${note}
      </div>
    </article>`;
  }

  function renderPane(paneEl, catIndex, verseIndex, pane) {
    const cat = cats[catIndex];
    const pick = pane === "b"
      ? `<select class="compare-pick" id="compare-pick" aria-label="Second category">${cats.map((c, i) =>
          `<option value="${i}" ${i === catIndex ? "selected" : ""}>${escapeHtml(c.name)}</option>`
        ).join("")}</select>`
      : `<p class="note">${escapeHtml(cat.note)}</p>`;
    paneEl.innerHTML = `
      <div class="meta">
        <p class="where">${escapeHtml(cat.short)} · ${verseIndex + 1} of ${cat.verses.length}</p>
      </div>
      ${pick}
      <p class="parallels">${escapeHtml(cat.parallels)}</p>
      <div class="deck" data-deck="${pane}">
        <div class="track">${cat.verses.map((_, i) => cardHtml(cat, i, pane)).join("")}</div>
      </div>
      <div class="pane-nav">
        <button type="button" data-step="${pane}" data-dir="-1" aria-label="Previous verse">‹</button>
        <button type="button" data-step="${pane}" data-dir="1" aria-label="Next verse">›</button>
      </div>`;
  }

  function paintPanes() {
    const cat = cats[state.cat];
    els.app.style.setProperty("--cat", accents[cat.id] || "#8a4b1f");
    renderPane(els.paneA, state.cat, state.verse[state.cat], "a");
    if (state.compare) {
      els.paneB.hidden = false;
      renderPane(els.paneB, state.catB, state.verseB, "b");
    } else {
      els.paneB.hidden = true;
      els.paneB.innerHTML = "";
    }
    bindPane(els.paneA, "a");
    if (state.compare) bindPane(els.paneB, "b");
    placeTrack("a");
    if (state.compare) placeTrack("b");
    paintMatch();
  }

  function paintMatch() {
    if (!state.highlight) {
      els.matchBar.classList.remove("is-on");
      return;
    }
    let n = 0;
    let label = state.highlight;
    cats.forEach((cat) => cat.verses.forEach((v) => {
      const word = v.words.find((w) => w.id === state.highlight);
      if (word) {
        n += 1;
        label = word.label;
      }
    }));
    els.matchText.textContent = `${label} · ${n} verses`;
    els.matchBar.classList.add("is-on");
  }

  function placeTrack(pane) {
    const deck = document.querySelector(`[data-deck="${pane}"]`);
    if (!deck) return;
    const track = deck.querySelector(".track");
    const vi = pane === "a" ? state.verse[state.cat] : state.verseB;
    const w = deck.clientWidth;
    track.style.transform = `translateX(${-vi * w}px)`;
    track.querySelectorAll(".card").forEach((card) => {
      card.style.flexBasis = `${w}px`;
      card.style.width = `${w}px`;
      card.classList.toggle("is-center", Number(card.dataset.vi) === vi);
    });
  }

  function bindPane(paneEl, pane) {
    paneEl.querySelectorAll("[data-step]").forEach((btn) => {
      btn.addEventListener("click", () => stepVerse(pane, Number(btn.dataset.dir)));
    });
    paneEl.querySelectorAll(".word").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openWord(btn.dataset.word);
      });
    });
    const pick = paneEl.querySelector("#compare-pick");
    if (pick) {
      pick.addEventListener("change", () => {
        state.catB = Number(pick.value);
        state.verseB = 0;
        paintPanes();
      });
    }
    bindSwipe(paneEl.querySelector(".deck"), pane);
  }

  function stepVerse(pane, dir) {
    if (pane === "a") {
      const max = cats[state.cat].verses.length - 1;
      state.verse[state.cat] = clamp(state.verse[state.cat] + dir, 0, max);
    } else {
      const max = cats[state.catB].verses.length - 1;
      state.verseB = clamp(state.verseB + dir, 0, max);
    }
    haptic();
    placeTrack(pane);
    const cat = pane === "a" ? cats[state.cat] : cats[state.catB];
    const vi = pane === "a" ? state.verse[state.cat] : state.verseB;
    const where = (pane === "a" ? els.paneA : els.paneB).querySelector(".where");
    if (where) where.textContent = `${cat.short} · ${vi + 1} of ${cat.verses.length}`;
    const deck = document.querySelector(`[data-deck="${pane}"]`);
    deck.querySelectorAll(".card").forEach((card) => {
      card.classList.toggle("is-center", Number(card.dataset.vi) === vi);
    });
    writeHash();
  }

  function goCat(i) {
    const next = clamp(i, 0, cats.length - 1);
    if (next === state.cat) return;
    state.cat = next;
    haptic();
    paintDrum();
    paintPanes();
    writeHash();
  }

  function bindSwipe(deck, pane) {
    if (!deck) return;
    let x0 = 0, y0 = 0, tracking = false;
    const start = (x, y) => { tracking = true; x0 = x; y0 = y; };
    const end = (x, y) => {
      if (!tracking) return;
      tracking = false;
      const dx = x - x0;
      const dy = y - y0;
      if (Math.abs(dx) < 36 && Math.abs(dy) < 36) return;
      if (Math.abs(dx) > Math.abs(dy)) stepVerse(pane, dx < 0 ? 1 : -1);
      else if (pane === "a") goCat(state.cat + (dy < 0 ? 1 : -1));
    };
    deck.addEventListener("touchstart", (e) => {
      const t = e.changedTouches[0];
      start(t.clientX, t.clientY);
    }, { passive: true });
    deck.addEventListener("touchmove", (e) => {
      if (!tracking) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) e.preventDefault();
    }, { passive: false });
    deck.addEventListener("touchend", (e) => {
      const t = e.changedTouches[0];
      end(t.clientX, t.clientY);
    });
    deck.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      start(e.clientX, e.clientY);
    });
    deck.addEventListener("pointerup", (e) => {
      if (e.pointerType === "touch") return;
      end(e.clientX, e.clientY);
    });
  }

  function bindDrumSwipe() {
    let y0 = 0, tracking = false;
    els.drum.addEventListener("touchstart", (e) => {
      tracking = true;
      y0 = e.changedTouches[0].clientY;
    }, { passive: true });
    els.drum.addEventListener("touchend", (e) => {
      if (!tracking) return;
      tracking = false;
      const dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dy) > 24) goCat(state.cat + (dy < 0 ? 1 : -1));
    });
    els.drum.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (Math.abs(e.deltaY) < 8) return;
      goCat(state.cat + (e.deltaY > 0 ? 1 : -1));
    }, { passive: false });
  }

  function openSheet(title, html) {
    els.sheetTitle.textContent = title;
    els.sheetBody.innerHTML = html;
    els.sheet.classList.add("is-open");
  }

  function closeSheet() { els.sheet.classList.remove("is-open"); }

  function openIndex() {
    const jumps = cats.map((cat, i) =>
      `<button type="button" data-jump="${i}">${escapeHtml(cat.name)} · ${cat.verses.length}</button>`
    ).join("");
    const left = (data.leftOut || []).map((item) =>
      `<li><strong>${escapeHtml(item.ref)}</strong> — ${escapeHtml(item.reason)}</li>`
    ).join("");
    openSheet("Categories", `<div class="jump">${jumps}</div>
      <h2 style="margin-top:1rem">Left out</h2>
      <ul class="left-out">${left}</ul>
      <p style="margin-top:0.8rem"><a href="../proverbs-link/order.html">The Order</a> · <a href="../../">Projects</a></p>`);
    els.sheetBody.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        goCat(Number(btn.dataset.jump));
        closeSheet();
      });
    });
  }

  function openWord(id) {
    state.highlight = id;
    const hits = [];
    cats.forEach((cat, ci) => {
      cat.verses.forEach((v, vi) => {
        if (v.words.some((w) => w.id === id)) hits.push({ cat, ci, v, vi });
      });
    });
    const label = hits[0]?.v.words.find((w) => w.id === id)?.label || id;
    const stars = cats.map((cat) => {
      const n = cat.verses.filter((v) => v.words.some((w) => w.id === id)).length;
      return n ? `<span class="star">${escapeHtml(cat.short)} · ${n}</span>` : "";
    }).join("");
    const list = hits.map((hit) =>
      `<button type="button" data-ci="${hit.ci}" data-vi="${hit.vi}">${escapeHtml(hit.v.ref)} · ${escapeHtml(hit.cat.short)}</button>`
    ).join("");
    openSheet(`${label} · ${hits.length} verses`, `<div class="constellation">${stars}</div><div class="hits">${list}</div>`);
    els.sheetBody.querySelectorAll("[data-ci]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.cat = Number(btn.dataset.ci);
        state.verse[state.cat] = Number(btn.dataset.vi);
        closeSheet();
        paintDrum();
        paintPanes();
        writeHash();
      });
    });
    paintPanes();
  }

  function writeHash() {
    const hash = `#${cats[state.cat].id}/${state.verse[state.cat] + 1}`;
    if (location.hash !== hash) history.replaceState(null, "", hash);
  }

  function readHash() {
    const raw = location.hash.replace(/^#/, "");
    if (!raw) return;
    const [id, num] = raw.split("/");
    const i = cats.findIndex((c) => c.id === id);
    if (i >= 0) {
      state.cat = i;
      const n = Number(num);
      if (n >= 1) state.verse[i] = clamp(n - 1, 0, cats[i].verses.length - 1);
    }
  }

  document.getElementById("open-index").addEventListener("click", openIndex);
  document.getElementById("close-sheet").addEventListener("click", closeSheet);
  document.getElementById("clear-match").addEventListener("click", () => {
    state.highlight = null;
    paintPanes();
  });
  els.sheet.addEventListener("click", (e) => { if (e.target === els.sheet) closeSheet(); });
  els.compareBtn.addEventListener("click", () => {
    state.compare = !state.compare;
    els.compareBtn.setAttribute("aria-pressed", state.compare ? "true" : "false");
    els.app.classList.toggle("is-compare", state.compare);
    if (state.compare && state.catB === state.cat) state.catB = (state.cat + 1) % cats.length;
    paintPanes();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") stepVerse("a", 1);
    if (e.key === "ArrowLeft") stepVerse("a", -1);
    if (e.key === "ArrowDown") goCat(state.cat + 1);
    if (e.key === "ArrowUp") goCat(state.cat - 1);
    if (e.key === "Escape") closeSheet();
  });
  window.addEventListener("resize", () => {
    placeTrack("a");
    if (state.compare) placeTrack("b");
  });

  readHash();
  renderDrum();
  bindDrumSwipe();
  paintDrum();
  paintPanes();
})();
