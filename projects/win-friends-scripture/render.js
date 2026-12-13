/* Renders window.CHAPTER into #app. Shared by every chapter folder. */
(function () {
  var chapter = window.CHAPTER;
  var app = document.getElementById("app");

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function lines(text) {
    return String(text ?? "")
      .split("\n")
      .map(function (line) { return '<span class="vline">' + esc(line) + "</span>"; })
      .join("");
  }

  function blanks(n) {
    var html = '<div class="lines son-only" aria-hidden="true">';
    for (var i = 0; i < n; i++) html += "<span></span>";
    return html + "</div>";
  }

  if (!chapter) {
    app.innerHTML = "<p>This chapter file did not load. Check that chapter.js sits next to this page.</p>";
    return;
  }

  document.title = "Chapter " + chapter.chapter + " · " + chapter.title;

  var dadRows = "";
  var sonBlocks = "";
  (chapter.groups || []).forEach(function (group) {
    dadRows += '<tr class="group"><th colspan="4">' + esc(group.title) + "</th></tr>";
    sonBlocks += "<h3>" + esc(group.title) + "</h3>";
    (group.rows || []).forEach(function (row) {
      dadRows += "<tr>" +
        '<td class="col-idea" data-label="Idea">' + esc(row.idea) + "</td>" +
        '<td class="col-ref" data-label="Scripture"><span class="ref">' + esc(row.ref) + '</span> <span class="tr">' + esc(row.translation || "KJV") + "</span></td>" +
        '<td class="col-text" data-label="Verse">' + lines(row.text) + "</td>" +
        '<td class="col-note" data-label="How they connect">' + esc(row.note) + "</td>" +
        "</tr>";
      sonBlocks += '<article><p class="ref">' + esc(row.ref) + ' <span class="tr">' + esc(row.translation || "KJV") + "</span></p>" +
        '<p class="text">' + lines(row.text) + "</p></article>";
    });
  });

  function questions(list) {
    return (list || []).map(function (item, i) {
      return '<article class="q"><p><span class="qn">' + (i + 1) + ".</span> " + esc(item.q) + "</p>" +
        (item.lead ? '<p class="for-dad dad-only"><strong>For Dad.</strong> ' + esc(item.lead) + "</p>" : "") +
        blanks(item.lines || 3) +
        "</article>";
    }).join("");
  }

  var summary = (chapter.summary || []).map(function (p) {
    return "<p>" + esc(p) + "</p>";
  }).join("");

  var steps = (chapter.challenge && chapter.challenge.steps || []).map(function (step) {
    return "<li>" + esc(step) + "</li>";
  }).join("");

  function retellingHtml(block) {
    if (!block || !block.segments || !block.segments.length) return "";
    var segs = block.segments.map(function (seg) {
      var paras = (seg.paragraphs || []).map(function (p) {
        return "<p>" + esc(p) + "</p>";
      }).join("");
      var verses = (seg.verses || []).map(function (v) {
        return '<div class="beat-verse">' +
          '<p class="ref">' + esc(v.ref) + ' <span class="tr">' + esc(v.translation || "KJV") + "</span></p>" +
          '<p class="text">' + lines(v.text) + "</p>" +
          (v.note ? '<p class="beat-note dad-only">' + esc(v.note) + "</p>" : "") +
          "</div>";
      }).join("");
      return '<article class="beat">' +
        '<div class="beat-story">' +
          "<h3>" + esc(seg.heading) + "</h3>" +
          '<p class="look">Look for <span>' + esc(seg.lookFor) + "</span></p>" +
          paras +
          (seg.takeaway ? '<p class="takeaway">' + esc(seg.takeaway) + "</p>" : "") +
          '<p class="thought-label son-only">A thought</p>' +
          blanks(1) +
        "</div>" +
        '<aside class="beat-verses">' + verses + "</aside>" +
      "</article>";
    }).join("");
    return '<section class="retelling">' +
      "<h2>The Chapter, Retold</h2>" +
      '<p class="section-lead">' + esc(block.note || "") + "</p>" +
      segs +
    "</section>";
  }

  app.innerHTML =
    '<article class="sheet">' +
      '<header class="mast">' +
        '<p class="kicker">Win Friends &amp; Scripture</p>' +
        '<p class="where">' + esc(chapter.partName) + " · Chapter " + esc(chapter.chapter) +
          " · Week " + esc(chapter.week) + " of " + esc(chapter.weeks || "") + "</p>" +
        "<h1>" + esc(chapter.title) + "</h1>" +
        '<p class="principle-line"><strong>Principle.</strong> ' + esc(chapter.principle) + "</p>" +
        '<p class="copy-flag">Copy: <span id="copy-name">Dad\'s copy</span></p>' +
        '<p class="lede">' + esc(chapter.lede || "") + "</p>" +
      "</header>" +
      "<section>" +
        "<h2>The chapter, in brief</h2>" +
        '<div class="summary">' + summary + "</div>" +
        '<p class="source-note">' + esc(chapter.sourceNote || "") + "</p>" +
      "</section>" +
      retellingHtml(chapter.retelling) +
      "<section>" +
        "<h2>Verse map</h2>" +
        '<p class="section-lead">Verse text is the King James Version, public domain.</p>' +
        '<p class="section-lead dad-only">The last column is our note on how the verse meets the chapter. It is not part of the verse.</p>' +
        '<div class="dad-only">' +
          '<table class="map">' +
            "<caption class=\"no-print\">Verse map for this chapter</caption>" +
            "<thead><tr>" +
              '<th class="col-idea">Idea</th>' +
              '<th class="col-ref">Scripture</th>' +
              '<th class="col-text">Verse (KJV)</th>' +
              '<th class="col-note">How they connect</th>' +
            "</tr></thead><tbody>" + dadRows + "</tbody></table>" +
        "</div>" +
        '<div class="verse-list son-only">' + sonBlocks + "</div>" +
      "</section>" +
      (chapter.fence ? (
        '<section class="fence dad-only"><h2>' + esc(chapter.fence.title) + "</h2>" +
        (chapter.fence.paragraphs || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") +
        "</section>"
      ) : "") +
      "<section>" +
        "<h2>Version A · Dinner table</h2>" +
        '<p class="ask-note dad-only">Short and conversational. The line under each question is for you, not for him to read.</p>' +
        '<p class="ask-note son-only">Quick questions. A sentence or two on the lines is enough.</p>' +
        questions(chapter.dinner) +
      "</section>" +
      "<section>" +
        "<h2>Version B · Go deeper</h2>" +
        '<p class="ask-note dad-only">Scripture first. Read the verse, then the question. Same rule: the note is for you.</p>' +
        '<p class="ask-note son-only">Read the verse out loud, then answer.</p>' +
        questions(chapter.deeper) +
      "</section>" +
      '<section class="challenge">' +
        "<h2>This week's challenge</h2>" +
        "<p><strong>" + esc(chapter.challenge.title) + "</strong></p>" +
        "<p>" + esc(chapter.challenge.intro) + "</p>" +
        (steps ? '<ol class="steps">' + steps + "</ol>" : "") +
        (chapter.challenge.close ? "<p>" + esc(chapter.challenge.close) + "</p>" : "") +
        (chapter.challenge.lead ? '<p class="for-dad dad-only"><strong>For Dad.</strong> ' + esc(chapter.challenge.lead) + "</p>" : "") +
      "</section>" +
      '<section class="memory">' +
        "<h2>Memory verse</h2>" +
        '<p class="ref">' + esc(chapter.memory.ref) + ' <span class="tr">' + esc(chapter.memory.translation || "KJV") + "</span></p>" +
        "<blockquote>" + esc(chapter.memory.text) + "</blockquote>" +
        (chapter.memory.note ? "<p>" + esc(chapter.memory.note) + "</p>" : "") +
      "</section>" +
      '<p class="end-note">How to Win Friends and Influence People, revised edition · Week ' + esc(chapter.week) + "</p>" +
    "</article>";

  var copyName = document.getElementById("copy-name");
  var printBtn = document.getElementById("print-btn");
  var dadBtn = document.getElementById("copy-dad");
  var sonBtn = document.getElementById("copy-son");

  function applyCopy(copy) {
    var which = copy === "son" ? "son" : "dad";
    document.body.dataset.copy = which;
    if (copyName) copyName.textContent = which === "son" ? "Son's copy" : "Dad's copy";
    if (dadBtn) dadBtn.setAttribute("aria-pressed", which === "dad" ? "true" : "false");
    if (sonBtn) sonBtn.setAttribute("aria-pressed", which === "son" ? "true" : "false");
    if (printBtn) printBtn.textContent = which === "son" ? "Print son's copy" : "Print dad's copy";
  }

  function setCopy(copy, updateUrl) {
    applyCopy(copy);
    try { localStorage.setItem("wfs-copy", copy === "son" ? "son" : "dad"); } catch (e) {}
    if (updateUrl) {
      var url = new URL(location.href);
      url.searchParams.set("copy", copy === "son" ? "son" : "dad");
      history.replaceState(null, "", url);
    }
  }

  var initial = "dad";
  var q = new URLSearchParams(location.search).get("copy");
  if (q === "son" || q === "dad") initial = q;
  else {
    try {
      var saved = localStorage.getItem("wfs-copy");
      if (saved === "son" || saved === "dad") initial = saved;
    } catch (e) {}
  }
  setCopy(initial, false);

  if (dadBtn) dadBtn.addEventListener("click", function () { setCopy("dad", true); });
  if (sonBtn) sonBtn.addEventListener("click", function () { setCopy("son", true); });
  if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
})();
