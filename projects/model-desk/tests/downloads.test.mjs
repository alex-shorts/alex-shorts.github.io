import assert from "node:assert/strict";
import test from "node:test";
import { downloadsMarkup, rebuildLabel } from "../js/downloads.js";

test("rebuild label uses kid-friendly words and the match distance", () => {
  assert.equal(rebuildLabel({ from: "STL", matchMm: 0.32 }), "Rebuilt from STL — matches within 0.32 mm");
  assert.equal(rebuildLabel({ matchMm: 0.2 }), "Rebuilt from STL — matches within 0.2 mm");
  assert.equal(rebuildLabel(null), "");
});

test("downloads list offers STEP when present and labels rebuilds", () => {
  const html = downloadsMarkup("crayon-case", {
    name: "Crayon Case",
    parts: [{ id: "flat", name: "Closed case", file: "stl/closed case v1.stl" }],
    plates: [],
    rebuilds: [
      {
        name: "Closed case rebuild",
        stl: "rebuild/crayon_case_rebuild.stl",
        step: "rebuild/crayon_case_rebuild.step",
        threeMf: "rebuild/crayon_case_rebuild.3mf",
        from: "STL",
        matchMm: 0.32,
      },
    ],
  });
  assert.match(html, /STL · Closed case/);
  assert.match(html, /STEP · Closed case rebuild/);
  assert.match(html, /3MF · Closed case rebuild/);
  assert.match(html, /Rebuilt from STL — matches within 0\.32 mm/);
});

test("part-level STEP links appear beside the STL", () => {
  const html = downloadsMarkup("demo", {
    parts: [{ name: "Box", file: "stl/box.stl", step: "box.step" }],
  });
  assert.match(html, /STL · Box/);
  assert.match(html, /STEP · Box/);
});
