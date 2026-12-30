(function () {
  const data = window.SUBMISSION_DATA;
  const cats = data.categories;

  const els = {
    y: document.getElementById("track-y"),
    rail: document.getElementById("rail"),
    where: document.getElementById("where"),
    dots: document.getElementById("dots"),
    sheet: document.getElementById("sheet"),
    jump: document.getElementById("jump"),
    match: document.getElementById("match-bar"),
    matchText: document.getElementById("match-text"),
    wheel: document.getElementById("wheel"),
  };

  let catIndex = 0;
  let verseIndex = cats.map(() => 0);
  let highlight = null;

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function currentCat() {
    return cats[catIndex];
  }

  function render() {
    els.y.innerHTML = cats.map((cat, ci) => {
      const cards = cat.verses.map((v, vi) => cardHtml(v, ci, vi)).join("");
      return `<section class="panel" data-cat="${ci}">
        <div class="cat-head">
          <p class="cat-kicker">Category ${ci + 1} of ${cats.length}</p>
          <h2>${escapeHtml(cat.name)}</h2>
          <p class="where" data-where="${ci}"></p>
          <p class="note">${escapeHtml(cat.note)}</p>
          <p class="parallels">${escapeHtml(cat.parallels)}</p>
        </div>
        <div class="track-x-wrap">
          <div class="track-x" data-x="${ci}">${cards}</div>
        </div>
      </section>`;
    }).join("");

    els.rail.innerHTML = cats.map((cat, i) =>
      `<button type="button" data-jump="${i}"><span class="n">${String(i + 1).padStart(2, "0")}</span>${escapeHtml(cat.name)}</button>`
    ).join("");

    els.jump.innerHTML = cats.map((cat, i) =>
      `<button type="button" data-jump="${i}">${escapeHtml(cat.name)} · ${cat.verses.length}</button>`
    ).join("");

    bindWordButtons();
    bindJumps();
    paint();
  }

  function cardHtml(v, ci, vi) {
    const words = v.words.map((w) =>
      `<button type="button" class="word" data-word="${escapeHtml(w.id)}" data-label="${escapeHtml(w.label)}">
        <strong>${escapeHtml(w.label)}</strong> ${escapeHtml(w.display)}
        <span> · ${escapeHtml(w.gloss)}</span>
      </button>`
    ).join("");
    const note = v.note ? `<p class="card-note">${escapeHtml(v.note)}</p>` : "";
    return `<article class="card" data-card="${ci}-${vi}">
      <div class="card-inner">
        <p class="ref">${escapeHtml(v.ref)} · ${escapeHtml(data.translation)}</p>
        <p class="verse">${escapeHtml(v.text)}</p>
        <div class="words">${words}</div>
        ${note}
      </div>
    </article>`;
  }

  function sizePanels() {
    const h = els.wheel.clientHeight;
    const w = els.wheel.clientWidth;
    els.y.querySelectorAll(".panel").forEach((panel) => {
      panel.style.height = `${h}px`;
    });
    els.y.querySelectorAll(".card").forEach((card) => {
      card.style.flexBasis = `${w}px`;
      card.style.width = `${w}px`;
    });
    return { h, w };
  }

  let painting = false;

  function paint() {
    if (painting) return;
    painting = true;
    const cat = currentCat();
    const vi = verseIndex[catIndex];
    const { h, w } = sizePanels();
    els.y.style.transform = `translateY(${-catIndex * h}px)`;
    cats.forEach((_, i) => {
      const track = els.y.querySelector(`[data-x="${i}"]`);
      if (track) track.style.transform = `translateX(${-verseIndex[i] * w}px)`;
      const where = els.y.querySelector(`[data-where="${i}"]`);
      if (where) {
        where.textContent = `${cats[i].short} · ${verseIndex[i] + 1} of ${cats[i].verses.length}`;
      }
    });

    els.where.textContent = `${cat.short} · ${vi + 1} of ${cat.verses.length}`;

    els.dots.innerHTML = cat.verses.map((_, i) =>
      `<button type="button" class="dot${i === vi ? " is-on" : ""}" data-verse="${i}" aria-label="Verse ${i + 1}"></button>`
    ).join("");
    els.dots.querySelectorAll("[data-verse]").forEach((btn) => {
      btn.addEventListener("click", () => goVerse(Number(btn.dataset.verse)));
    });

    els.rail.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.classList.toggle("is-on", Number(btn.dataset.jump) === catIndex);
    });
    els.jump.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.classList.toggle("is-on", Number(btn.dataset.jump) === catIndex);
    });

    document.querySelectorAll(".card").forEach((card) => {
      const [ci, viCard] = card.dataset.card.split("-").map(Number);
      const verse = cats[ci].verses[viCard];
      const match = highlight && verse.words.some((w) => w.id === highlight);
      card.classList.toggle("is-match", Boolean(match));
    });
    document.querySelectorAll(".word").forEach((btn) => {
      btn.classList.toggle("is-on", highlight === btn.dataset.word);
    });

    const barWasOn = els.match.classList.contains("is-on");
    if (highlight) {
      const hits = countWord(highlight);
      const label = findLabel(highlight);
      els.match.classList.add("is-on");
      els.matchText.textContent = `${label} · ${hits} verses`;
    } else {
      els.match.classList.remove("is-on");
    }
    const barIsOn = els.match.classList.contains("is-on");
    if (barWasOn !== barIsOn) {
      requestAnimationFrame(() => {
        const sized = sizePanels();
        els.y.style.transform = `translateY(${-catIndex * sized.h}px)`;
        cats.forEach((_, i) => {
          const track = els.y.querySelector(`[data-x="${i}"]`);
          if (track) track.style.transform = `translateX(${-verseIndex[i] * sized.w}px)`;
        });
      });
    }

    const hash = `#${cat.id}/${vi + 1}`;
    if (location.hash !== hash) history.replaceState(null, "", hash);
    painting = false;
  }

  function countWord(id) {
    let n = 0;
    cats.forEach((c) => c.verses.forEach((v) => {
      if (v.words.some((w) => w.id === id)) n += 1;
    }));
    return n;
  }

  function findLabel(id) {
    for (const c of cats) {
      for (const v of c.verses) {
        const w = v.words.find((x) => x.id === id);
        if (w) return w.label;
      }
    }
    return id;
  }

  function goCat(i) {
    catIndex = clamp(i, 0, cats.length - 1);
    paint();
  }

  function goVerse(i) {
    const max = currentCat().verses.length - 1;
    verseIndex[catIndex] = clamp(i, 0, max);
    paint();
  }

  function bindWordButtons() {
    els.y.querySelectorAll(".word").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (suppressWordClick) return;
        const id = btn.dataset.word;
        highlight = highlight === id ? null : id;
        paint();
      });
    });
  }

  function bindJumps() {
    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        goCat(Number(btn.dataset.jump));
        closeSheet();
      });
    });
  }

  function openSheet() { els.sheet.classList.add("is-open"); }
  function closeSheet() { els.sheet.classList.remove("is-open"); }

  function escapeHtml(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  // Swipe with axis lock. Touch events are used because a card can cancel pointer events.
  let startX = 0, startY = 0, tracking = false, axis = null;

  let swipeTarget = null;
  let suppressWordClick = false;

  function beginSwipe(x, y, target) {
    if (target.closest("a, .stepper, .top-actions, .rail")) return false;
    if (target.closest("button") && !target.closest(".word")) return false;
    tracking = true;
    axis = null;
    swipeTarget = target;
    startX = x;
    startY = y;
    return true;
  }

  function moveSwipe(x, y) {
    if (!tracking) return;
    const dx = x - startX;
    const dy = y - startY;
    if (!axis && Math.hypot(dx, dy) > 12) {
      axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
  }

  function endSwipe(x, y) {
    if (!tracking) return;
    tracking = false;
    const dx = x - startX;
    const dy = y - startY;
    const word = swipeTarget && swipeTarget.closest(".word");
    swipeTarget = null;
    if (word && Math.hypot(dx, dy) < 12) {
      const id = word.dataset.word;
      highlight = highlight === id ? null : id;
      suppressWordClick = true;
      paint();
      axis = null;
      setTimeout(() => { suppressWordClick = false; }, 400);
      return;
    }
    const locked = axis || (Math.abs(dx) > Math.abs(dy) ? "x" : "y");
    if (locked === "x" && Math.abs(dx) > 40) goVerse(verseIndex[catIndex] + (dx < 0 ? 1 : -1));
    if (locked === "y" && Math.abs(dy) > 40) goCat(catIndex + (dy < 0 ? 1 : -1));
    axis = null;
  }

  els.wheel.addEventListener("touchstart", (e) => {
    const t = e.changedTouches[0];
    beginSwipe(t.clientX, t.clientY, e.target);
  }, { passive: true });
  els.wheel.addEventListener("touchmove", (e) => {
    const t = e.changedTouches[0];
    moveSwipe(t.clientX, t.clientY);
    if (tracking) e.preventDefault();
  }, { passive: false });
  els.wheel.addEventListener("touchend", (e) => {
    const t = e.changedTouches[0];
    endSwipe(t.clientX, t.clientY);
  });
  els.wheel.addEventListener("touchcancel", () => { tracking = false; axis = null; });

  els.wheel.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return;
    beginSwipe(e.clientX, e.clientY, e.target);
  });
  els.wheel.addEventListener("pointerup", (e) => {
    if (e.pointerType === "touch") return;
    endSwipe(e.clientX, e.clientY);
  });

  let wheelLock = false;
  els.wheel.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (wheelLock) return;
    const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const delta = horizontal ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 12) return;
    wheelLock = true;
    if (horizontal) goVerse(verseIndex[catIndex] + (delta > 0 ? 1 : -1));
    else goCat(catIndex + (delta > 0 ? 1 : -1));
    setTimeout(() => { wheelLock = false; }, 280);
  }, { passive: false });

  window.addEventListener("resize", () => paint());

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") goVerse(verseIndex[catIndex] + 1);
    if (e.key === "ArrowLeft") goVerse(verseIndex[catIndex] - 1);
    if (e.key === "ArrowDown") goCat(catIndex + 1);
    if (e.key === "ArrowUp") goCat(catIndex - 1);
    if (e.key === "Escape") { highlight = null; closeSheet(); paint(); }
  });

  document.getElementById("open-index").addEventListener("click", openSheet);
  document.getElementById("close-sheet").addEventListener("click", closeSheet);
  els.sheet.addEventListener("click", (e) => { if (e.target === els.sheet) closeSheet(); });
  document.getElementById("clear-match").addEventListener("click", () => { highlight = null; paint(); });
  document.getElementById("prev-verse").addEventListener("click", () => goVerse(verseIndex[catIndex] - 1));
  document.getElementById("next-verse").addEventListener("click", () => goVerse(verseIndex[catIndex] + 1));

  if (window.ResizeObserver) {
    new ResizeObserver(() => paint()).observe(els.wheel);
  }

  function readHash() {
    const raw = location.hash.replace(/^#/, "");
    if (!raw) return;
    const [id, num] = raw.split("/");
    const i = cats.findIndex((c) => c.id === id);
    if (i >= 0) {
      catIndex = i;
      const n = Number(num);
      if (n >= 1) verseIndex[i] = clamp(n - 1, 0, cats[i].verses.length - 1);
    }
  }

  readHash();
  render();
})();
