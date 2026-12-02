import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CREATOR_FILES_LABEL, PREVIEW_MESH_WARNING, filesNotice, filesSourceMarkup } from "../js/files-source.js";

const desk = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function record(id) {
  return JSON.parse(fs.readFileSync(path.join(desk, id, "import.json"), "utf8"));
}

test("preview imports warn, including imports saved before filesSource existed", () => {
  for (const id of ["spherical-airless-basketball", "portable-cable-organizer-winder"]) {
    const imported = record(id);
    assert.equal(imported.filesSource, undefined);
    assert.equal(filesNotice(imported).kind, "preview");
    assert.equal(filesNotice(imported).text, PREVIEW_MESH_WARNING);
    assert.match(filesSourceMarkup(imported), /data-files-source="preview"/);
    assert.match(filesSourceMarkup(imported), /Preview mesh only/);
  }
});

test("the katana shows the creator chip from filesSource and from the older creator marker", () => {
  const imported = record("stainless-katana-sword-print-in-place");
  assert.equal(imported.filesSource, "creator");
  assert.equal(filesNotice(imported).text, CREATOR_FILES_LABEL);
  assert.match(filesSourceMarkup(imported), /data-files-source="creator"/);
  const legacy = { ...imported };
  delete legacy.filesSource;
  assert.equal(filesNotice(legacy).kind, "creator");
});

test("an explicit filesSource wins over older download notes", () => {
  const preview = {
    filesSource: "preview",
    filesSourceReason: "Creator files failed to parse.",
    creatorFiles: { threeMf: "plate.3mf" },
    downloads: [{ requiresLogin: true, used: true, label: "public instance GLB" }],
  };
  assert.equal(filesNotice(preview).kind, "preview");
  const creator = {
    filesSource: "creator",
    downloads: [
      { requiresLogin: true, message: "Please log in to download models." },
      { label: "public instance GLB", used: true, compressType: "low_compression_glb" },
    ],
  };
  assert.equal(filesNotice(creator).kind, "creator");
});

test("other projects get neither the warning nor the chip", () => {
  assert.equal(filesNotice(null), null);
  assert.equal(filesNotice({}), null);
  assert.equal(filesSourceMarkup({ source: "makerworld" }), "");
});
