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

  function blanks(n, sonOnly) {
    var html = '<div class="lines' + (sonOnly ? " son-only" : "") + '" aria-hidden="true">';
    for (var i = 0; i < n; i++) html += "<span></span>";
    return html + "</div>";
  }

  if (!chapter) {
    app.innerHTML = "<p>This chapter file did not load. Check that chapter.js sits next to this page.</p>";
    return;
  }

  document.title = "Chapter " + chapter.chapter + " · " + chapter.title;

  var copyMode = !!(chapter.groups || (chapter.questions && chapter.questions.dad) || chapter.memory);

  function questions(list, withLines) {
    return (list || []).map(function (item, i) {
      var q = typeof item === "string" ? item : item.q;
      var lead = typeof item === "object" && item.lead
        ? '<p class="for-dad dad-only"><strong>For Dad.</strong> ' + esc(item.lead) + "</p>"
        : "";
      return '<article class="q"><p><span class="qn">' + (i + 1) + ".</span> " + esc(q) + "</p>" +
        lead +
        (withLines ? blanks(item.lines || 2, true) : "") +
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
          '<p class="ref">' + esc(v.ref) + ' <span class="tr">' + esc(v.translation || "ESV") + "</span></p>" +
          '<p class="text">' + lines(v.text) + "</p>" +
          (copyMode && v.note ? '<p class="beat-note dad-only">' + esc(v.note) + "</p>" : "") +
          "</div>";
      }).join("");
      return '<article class="beat">' +
        '<aside class="beat-verses">' + verses + "</aside>" +
        '<div class="beat-story">' +
          "<h3>" + esc(seg.heading) + "</h3>" +
          '<p class="look">Look for <span>' + esc(seg.lookFor) + "</span></p>" +
          paras +
          (seg.takeaway ? '<p class="takeaway">' + esc(seg.takeaway) + "</p>" : "") +
          (copyMode ? '<p class="thought-label son-only">A thought</p>' + blanks(1, true) : "") +
        "</div>" +
      "</article>";
    }).join("");
    return '<section class="retelling">' +
      "<h2>The Chapter, Retold</h2>" +
      '<p class="section-lead">' + esc(block.note || "") + "</p>" +
      segs +
    "</section>";
  }

  function verseMapHtml() {
    if (!chapter.groups || !chapter.groups.length) return "";
    var dadRows = "";
    var sonBlocks = "";
    chapter.groups.forEach(function (group) {
      dadRows += '<tr class="group"><th colspan="4">' + esc(group.title) + "</th></tr>";
      sonBlocks += "<h3>" + esc(group.title) + "</h3>";
      (group.rows || []).forEach(function (row) {
        dadRows += "<tr>" +
          '<td class="col-idea" data-label="Idea">' + esc(row.idea) + "</td>" +
          '<td class="col-ref" data-label="Scripture"><span class="ref">' + esc(row.ref) + '</span> <span class="tr">' + esc(row.translation || "ESV") + "</span></td>" +
          '<td class="col-text" data-label="Verse">' + lines(row.text) + "</td>" +
          '<td class="col-note" data-label="How they connect">' + esc(row.note) + "</td>" +
          "</tr>";
        sonBlocks += '<article><p class="ref">' + esc(row.ref) + ' <span class="tr">' + esc(row.translation || "ESV") + "</span></p>" +
          '<p class="text">' + lines(row.text) + "</p></article>";
      });
    });
    return "<section>" +
      "<h2>Verse map</h2>" +
      '<p class="section-lead">Verse text is the English Standard Version (ESV).</p>' +
      '<p class="section-lead dad-only">The last column is our note on how the verse meets the chapter. It is not part of the verse.</p>' +
      '<div class="dad-only">' +
        '<table class="map">' +
          "<caption class=\"no-print\">Verse map for this chapter</caption>" +
          "<thead><tr>" +
            '<th class="col-idea">Idea</th>' +
            '<th class="col-ref">Scripture</th>' +
            '<th class="col-text">Verse (ESV)</th>' +
            '<th class="col-note">How they connect</th>' +
          "</tr></thead><tbody>" + dadRows + "</tbody></table>" +
      "</div>" +
      '<div class="verse-list son-only">' + sonBlocks + "</div>" +
    "</section>";
  }

  function questionsHtml() {
    var q = chapter.questions;
    if (q && q.dad && q.son) {
      return "<section>" +
        "<h2>Questions</h2>" +
        '<div class="dad-only">' +
          '<p class="ask-note">The line under each question is for you, not for him to read.</p>' +
          questions(q.dad, false) +
        "</div>" +
        '<div class="son-only">' +
          '<p class="ask-note">A sentence or two on the lines is enough.</p>' +
          questions(q.son, true) +
        "</div>" +
      "</section>";
    }
    return "<section>" +
      "<h2>Questions</h2>" +
      questions(q) +
    "</section>";
  }

  function pagerHtml() {
    if (!chapter.prev && !chapter.next) return "";
    var prev = chapter.prev
      ? '<a class="pager-link" href="' + esc(chapter.prev.href) + '">← ' + esc(chapter.prev.label) + "</a>"
      : "<span></span>";
    var next = chapter.next
      ? '<a class="pager-link" href="' + esc(chapter.next.href) + '">' + esc(chapter.next.label) + " →</a>"
      : "<span></span>";
    return '<nav class="pager no-print" aria-label="Chapters">' + prev + next + "</nav>";
  }

  var challenge = chapter.challenge || {};
  var copyFlag = copyMode
    ? '<p class="copy-flag">Copy: <span id="copy-name">Dad\'s copy</span></p>'
    : "";

  app.innerHTML =
    '<article class="sheet">' +
      '<header class="mast">' +
        '<p class="kicker">Win Friends &amp; Scripture</p>' +
        '<p class="where">' + esc(chapter.partName) + " · Chapter " + esc(chapter.chapter) +
          " · Week " + esc(chapter.week) + " of " + esc(chapter.weeks || "") + "</p>" +
        "<h1>" + esc(chapter.title) + "</h1>" +
        '<p class="principle-line"><strong>Principle.</strong> ' + esc(chapter.principle) + "</p>" +
        copyFlag +
        '<p class="lede">' + esc(chapter.lede || "") + "</p>" +
      "</header>" +
      "<section>" +
        "<h2>The chapter, in brief</h2>" +
        '<div class="summary">' + summary + "</div>" +
        '<p class="source-note">' + esc(chapter.sourceNote || "") + "</p>" +
      "</section>" +
      retellingHtml(chapter.retelling) +
      verseMapHtml() +
      (chapter.fence ? (
        '<section class="fence dad-only"><h2>' + esc(chapter.fence.title) + "</h2>" +
        (chapter.fence.paragraphs || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") +
        "</section>"
      ) : "") +
      questionsHtml() +
      '<section class="challenge">' +
        "<h2>" + esc(challenge.title || "This week") + "</h2>" +
        (challenge.paragraphs || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") +
        (challenge.intro ? "<p>" + esc(challenge.intro) + "</p>" : "") +
        (steps ? '<ol class="steps">' + steps + "</ol>" : "") +
        (challenge.close ? "<p>" + esc(challenge.close) + "</p>" : "") +
        (challenge.lead ? '<p class="for-dad dad-only"><strong>For Dad.</strong> ' + esc(challenge.lead) + "</p>" : "") +
      "</section>" +
      (chapter.memory ? (
        '<section class="memory">' +
          "<h2>Memory verse</h2>" +
          '<p class="ref">' + esc(chapter.memory.ref) + ' <span class="tr">' + esc(chapter.memory.translation || "ESV") + "</span></p>" +
          "<blockquote>" + esc(chapter.memory.text) + "</blockquote>" +
          (chapter.memory.note ? "<p>" + esc(chapter.memory.note) + "</p>" : "") +
        "</section>"
      ) : "") +
      pagerHtml() +
      '<p class="end-note">How to Win Friends and Influence People, revised edition · Week ' + esc(chapter.week) + "</p>" +
      (chapter.copyright ? '<p class="end-note copyright">' + esc(chapter.copyright) + "</p>" : "") +
    "</article>";

  var printBtn = document.getElementById("print-btn");
  var dadBtn = document.getElementById("copy-dad");
  var sonBtn = document.getElementById("copy-son");
  var copyName = document.getElementById("copy-name");

  function applyCopy(copy) {
    var which = copy === "son" ? "son" : "dad";
    document.body.dataset.copy = which;
    if (copyName) copyName.textContent = which === "son" ? "Son's copy" : "Dad's copy";
    if (dadBtn) dadBtn.setAttribute("aria-pressed", which === "dad" ? "true" : "false");
    if (sonBtn) sonBtn.setAttribute("aria-pressed", which === "son" ? "true" : "false");
    if (printBtn && copyMode) printBtn.textContent = which === "son" ? "Print son's copy" : "Print dad's copy";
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

  if (copyMode) {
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
  }

  if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
})();
