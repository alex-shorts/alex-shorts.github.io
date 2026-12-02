/** How a MakerWorld import got its mesh. Creator files are the default. */

export const PREVIEW_MESH_WARNING = "Preview mesh only. The creator's files aren't downloaded yet, so details may be lower resolution.";
export const CREATOR_FILES_LABEL = "Creator files";

function usedPublicGlb(item) {
  if (!item || item.used !== true) return false;
  return /glb/i.test(`${item.label || ""} ${item.compressType || ""}`);
}

function legacyPreview(record) {
  const downloads = Array.isArray(record.downloads) ? record.downloads : [];
  return downloads.some((item) => item && item.requiresLogin) && downloads.some(usedPublicGlb);
}

function legacyCreator(record) {
  if (record.creatorFiles && typeof record.creatorFiles === "object") return true;
  return /creator files/i.test(String(record.files || ""));
}

export function filesNotice(record) {
  if (!record || typeof record !== "object") return null;
  if (record.filesSource === "creator") return { kind: "creator", text: CREATOR_FILES_LABEL };
  if (record.filesSource === "preview") return { kind: "preview", text: PREVIEW_MESH_WARNING };
  if (legacyCreator(record)) return { kind: "creator", text: CREATOR_FILES_LABEL };
  if (legacyPreview(record)) return { kind: "preview", text: PREVIEW_MESH_WARNING };
  return null;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function filesSourceMarkup(record) {
  const notice = filesNotice(record);
  if (!notice) return "";
  if (notice.kind === "creator") {
    return `<p class="file-source" data-files-source="creator"><span class="tag creator">${escapeHtml(notice.text)}</span></p>`;
  }
  return `<p class="preview-warning" data-files-source="preview" role="note">${escapeHtml(notice.text)}</p>`;
}
