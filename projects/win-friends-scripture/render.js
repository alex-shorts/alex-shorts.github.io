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
    var html = '<div class="lines" aria-hidden="true">';
    for (var i = 0; i < n; i++) html += "<span></span>";
    return html + "</div>";
  }

  if (!chapter) {
    app.innerHTML = "<p>This chapter file did not load. Check that chapter.js sits next to this page.</p>";
    return;
  }

  document.title = "Chapter " + chapter.chapter + " · " + chapter.title;

  function questions(list) {
    return (list || []).map(function (item, i) {
      return '<article class="q"><p><span class="qn">' + (i + 1) + ".</span> " + esc(item.q) + "</p>" +
        blanks(item.lines || 2) +
        (item.practice ? '<p class="practice"><strong>This week.</strong> ' + esc(item.practice) + "</p>" : "") +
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
          "</div>";
      }).join("");
      return '<article class="beat">' +
        '<div class="beat-story">' +
          "<h3>" + esc(seg.heading) + "</h3>" +
          '<p class="look">Look for <span>' + esc(seg.lookFor) + "</span></p>" +
          paras +
          (seg.takeaway ? '<p class="takeaway">' + esc(seg.takeaway) + "</p>" : "") +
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

  var challenge = chapter.challenge || {};
  var memory = chapter.memory || {};

  app.innerHTML =
    '<article class="sheet">' +
      '<header class="mast">' +
        '<p class="kicker">Win Friends &amp; Scripture</p>' +
        '<p class="where">' + esc(chapter.partName) + " · Chapter " + esc(chapter.chapter) +
          " · Week " + esc(chapter.week) + " of " + esc(chapter.weeks || "") + "</p>" +
        "<h1>" + esc(chapter.title) + "</h1>" +
        '<p class="principle-line"><strong>Principle.</strong> ' + esc(chapter.principle) + "</p>" +
        '<p class="lede">' + esc(chapter.lede || "") + "</p>" +
      "</header>" +
      "<section>" +
        "<h2>The chapter, in brief</h2>" +
        '<div class="summary">' + summary + "</div>" +
        '<p class="source-note">' + esc(chapter.sourceNote || "") + "</p>" +
      "</section>" +
      retellingHtml(chapter.retelling) +
      (chapter.fence ? (
        '<section class="fence"><h2>' + esc(chapter.fence.title) + "</h2>" +
        (chapter.fence.paragraphs || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") +
        "</section>"
      ) : "") +
      "<section>" +
        "<h2>Questions</h2>" +
        '<p class="ask-note">Talk these through. The lines are only for a few words you want to keep.</p>' +
        questions(chapter.questions) +
      "</section>" +
      '<section class="challenge">' +
        "<h2>This week's challenge</h2>" +
        "<p><strong>" + esc(challenge.title || "") + "</strong></p>" +
        "<p>" + esc(challenge.intro || "") + "</p>" +
        (steps ? '<ol class="steps">' + steps + "</ol>" : "") +
        (challenge.close ? "<p>" + esc(challenge.close) + "</p>" : "") +
      "</section>" +
      '<section class="memory">' +
        "<h2>Memory verse</h2>" +
        '<p class="ref">' + esc(memory.ref || "") + ' <span class="tr">' + esc(memory.translation || "ESV") + "</span></p>" +
        "<blockquote>" + esc(memory.text || "") + "</blockquote>" +
        (memory.note ? "<p>" + esc(memory.note) + "</p>" : "") +
      "</section>" +
      '<p class="end-note">How to Win Friends and Influence People, revised edition · Week ' + esc(chapter.week) + "</p>" +
      (chapter.copyright ? '<p class="end-note copyright">' + esc(chapter.copyright) + "</p>" : "") +
    "</article>";

  var printBtn = document.getElementById("print-btn");
  if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
})();
