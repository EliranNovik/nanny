const IMAGE_MD_RE = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;
const BARE_IMAGE_LINE_RE =
  /^(https?:\/\/\S+\.(?:png|jpe?g|gif|webp)(?:\?\S*)?)$/i;
const VIDEO_BLOCK_RE =
  /\[\[video:(https?:\/\/[^\]|\s]+)(?:\|([^\]|]*))?(?:\|(left|center|right))?\]\]/gi;
const BARE_VIDEO_LINE_RE =
  /^(https?:\/\/\S+\.(?:mp4|webm|mov)(?:\?\S*)?)$/i;

export type MediaAlign = "left" | "center" | "right";

export function escapeEditorText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeAlign(value?: string | null): MediaAlign {
  if (value === "left" || value === "right" || value === "center") return value;
  return "center";
}

export function videoMarkdown(
  url: string,
  label?: string,
  align: MediaAlign = "center",
): string {
  const clean = url.trim();
  const title = (label?.trim() || "Watch video").replace(/\|/g, " ");
  const alignment = normalizeAlign(align);
  if (alignment === "center" && title === "Watch video") {
    return `[[video:${clean}]]`;
  }
  if (alignment === "center") {
    return `[[video:${clean}|${title}]]`;
  }
  return `[[video:${clean}|${title}|${alignment}]]`;
}

export function buttonMarkdown(url: string, title: string): string {
  const cleanUrl = url.trim();
  const cleanTitle = (title.trim() || "Learn more").replace(/[\]|]/g, " ");
  return `[[button:${cleanUrl}|${cleanTitle}]]`;
}

function buttonEditorHtml(url: string, title: string): string {
  const safeUrl = escapeEditorText(url.trim());
  const cleanTitle = title.trim() || "Learn more";
  const safeTitle = escapeEditorText(cleanTitle);
  const inputSize = Math.max(cleanTitle.length, 8);
  return `<div contenteditable="false" draggable="true" data-tebnu-button-url="${safeUrl}" data-tebnu-button-title="${safeTitle}" class="tebnu-button-block tebnu-media-block"><div class="tebnu-media-toolbar" contenteditable="false"><span class="tebnu-media-kind" draggable="false">Button · ${safeUrl}</span><button type="button" data-tebnu-media-move="up" contenteditable="false" tabindex="-1" title="Move up" aria-label="Move up" class="tebnu-media-btn">↑</button><button type="button" data-tebnu-media-move="down" contenteditable="false" tabindex="-1" title="Move down" aria-label="Move down" class="tebnu-media-btn">↓</button><button type="button" data-tebnu-remove-media="1" contenteditable="false" tabindex="-1" title="Remove" aria-label="Remove button" class="tebnu-media-btn tebnu-media-remove">×</button></div><div class="tebnu-button-preview"><span class="tebnu-cta-pill"><input type="text" class="tebnu-cta-pill-input" data-tebnu-button-title-input="1" value="${safeTitle}" size="${inputSize}" maxlength="80" spellcheck="false" autocomplete="off" title="Click to edit button title" aria-label="Button title" draggable="false" /><span aria-hidden="true">→</span></span></div></div>`;
}

function mediaControlsHtml(kind: "image" | "video", align: MediaAlign = "center"): string {
  const label = kind === "video" ? "Video" : "Image";
  const alignBtns =
    kind === "video"
      ? `
  <button type="button" data-tebnu-media-align="left" contenteditable="false" tabindex="-1" title="Align left" aria-label="Align left" class="tebnu-media-btn tebnu-align-btn${align === "left" ? " is-active" : ""}">L</button>
  <button type="button" data-tebnu-media-align="center" contenteditable="false" tabindex="-1" title="Align center" aria-label="Align center" class="tebnu-media-btn tebnu-align-btn${align === "center" ? " is-active" : ""}">C</button>
  <button type="button" data-tebnu-media-align="right" contenteditable="false" tabindex="-1" title="Align right" aria-label="Align right" class="tebnu-media-btn tebnu-align-btn${align === "right" ? " is-active" : ""}">R</button>
  <span class="tebnu-media-sep" draggable="false"></span>`
      : "";
  return `
<div class="tebnu-media-toolbar" contenteditable="false">
  <span class="tebnu-media-kind" draggable="false">${label}</span>
  ${alignBtns}
  <button type="button" data-tebnu-media-move="up" contenteditable="false" tabindex="-1" title="Move up" aria-label="Move up" class="tebnu-media-btn">↑</button>
  <button type="button" data-tebnu-media-move="down" contenteditable="false" tabindex="-1" title="Move down" aria-label="Move down" class="tebnu-media-btn">↓</button>
  <button type="button" data-tebnu-remove-media="1" contenteditable="false" tabindex="-1" title="Remove" aria-label="Remove media" class="tebnu-media-btn tebnu-media-remove">×</button>
</div>`.trim();
}

function imageEditorHtml(src: string, alt = "Email image"): string {
  const safeSrc = escapeEditorText(src);
  const safeAlt = escapeEditorText(alt || "Email image");
  return `<div contenteditable="false" draggable="true" data-tebnu-image="${safeSrc}" data-tebnu-image-alt="${safeAlt}" class="tebnu-image-block tebnu-media-block">${mediaControlsHtml("image")}<img src="${safeSrc}" alt="${safeAlt}" draggable="false" /></div>`;
}

function youtubeThumbFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    let id: string | null = null;
    if (u.hostname.includes("youtu.be")) {
      id = u.pathname.replace(/^\//, "").split("/")[0] || null;
    } else if (u.hostname.includes("youtube.com")) {
      id =
        u.searchParams.get("v") ||
        u.pathname.match(/\/(?:embed|shorts)\/([^/]+)/)?.[1] ||
        null;
    }
    return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
  } catch {
    return null;
  }
}

const SHORTS_PLAY_ICON = `<svg class="tebnu-shorts-play-svg" viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M8.2 4.9c-.9-.55-2.05.08-2.05 1.12v12c0 1.04 1.15 1.67 2.05 1.12l10.4-6c.86-.5.86-1.74 0-2.24l-10.4-6z"/></svg>`;

type VideoItem = { url: string; label: string };

/** Still image next to uploaded videos (`.jpg` legacy + `.frame.jpg` newer). */
function fileVideoPosterCandidates(url: string): string[] {
  if (!/\.(mp4|webm|mov)(\?|$)/i.test(url)) return [];
  let base: string;
  try {
    const u = new URL(url);
    u.search = "";
    u.hash = "";
    base = u.toString();
  } catch {
    base = url.split("?")[0].split("#")[0];
  }
  // Prefer `.jpg` first — contenteditable strips onerror, so primary must exist
  return [`${base}.jpg`, `${base}.frame.jpg`];
}

function videoItemHtml(url: string, label = "Watch video"): string {
  const safeUrl = escapeEditorText(url);
  const safeLabel = escapeEditorText(label);
  const isFile = /\.(mp4|webm|mov)(\?|$)/i.test(url);
  const ytThumb = youtubeThumbFromUrl(url);
  const posterCandidates = isFile ? fileVideoPosterCandidates(url) : [];
  const primaryPoster = posterCandidates[0]
    ? escapeEditorText(posterCandidates[0])
    : null;
  // Media fragment forces a decoded frame in Chromium when poster 404s
  const videoSrc = isFile
    ? escapeEditorText(url.includes("#") ? url : `${url}#t=0.4`)
    : safeUrl;

  const mediaLayer = isFile
    ? `${
        primaryPoster
          ? `<img class="tebnu-shorts-poster" src="${primaryPoster}" alt="" draggable="false" />`
          : ""
      }<video class="tebnu-shorts-video" src="${videoSrc}"${
        primaryPoster ? ` poster="${primaryPoster}"` : ""
      } muted playsinline preload="auto" draggable="false"></video>`
    : ytThumb
      ? `<img class="tebnu-shorts-poster" src="${escapeEditorText(ytThumb)}" alt="" draggable="false" />`
      : `<div class="tebnu-shorts-fallback" draggable="false"></div>`;

  const playAttr = isFile
    ? `data-tebnu-video-preview="1" title="Preview"`
    : `data-tebnu-video-open="1" title="Open video"`;

  return `<div class="tebnu-video-item" data-tebnu-video="${safeUrl}" data-tebnu-video-label="${safeLabel}" draggable="false">
    <div class="tebnu-video-item-chrome" contenteditable="false" draggable="false">
      <button type="button" class="tebnu-video-item-swap" data-tebnu-swap-video="left" contenteditable="false" tabindex="-1" title="Move left" aria-label="Move video left">‹</button>
      <button type="button" class="tebnu-video-item-swap" data-tebnu-swap-video="right" contenteditable="false" tabindex="-1" title="Move right" aria-label="Move video right">›</button>
      <button type="button" class="tebnu-video-item-remove" data-tebnu-remove-video-item="1" contenteditable="false" tabindex="-1" title="Remove video" aria-label="Remove video">×</button>
    </div>
    <div class="tebnu-shorts-card" draggable="false">
      <div class="tebnu-shorts-stage" draggable="false">
        ${mediaLayer}
        <div class="tebnu-shorts-scrim" draggable="false"></div>
        <button type="button" class="tebnu-shorts-play" ${playAttr} contenteditable="false" tabindex="-1" aria-label="Play video">
          ${SHORTS_PLAY_ICON}
        </button>
        <div class="tebnu-shorts-meta" draggable="false">
          <img class="tebnu-shorts-logo" src="/tebnu-mark.png" alt="Tebnu" draggable="false" />
          <div class="tebnu-shorts-copy">
            <div class="tebnu-shorts-brand">Tebnu</div>
            <input
              type="text"
              class="tebnu-shorts-title"
              data-tebnu-video-title-input="1"
              value="${safeLabel}"
              maxlength="80"
              spellcheck="false"
              autocomplete="off"
              title="Edit video title"
              aria-label="Video title"
              draggable="false"
            />
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

function videoRowHtml(items: VideoItem[], align: MediaAlign = "center"): string {
  const alignment = normalizeAlign(align);
  const cards = items
    .filter((i) => i.url.trim())
    .map((i) => videoItemHtml(i.url, i.label || "Watch video"))
    .join("");
  return `<div contenteditable="false" draggable="true" data-tebnu-video-row="1" data-tebnu-video-align="${alignment}" class="tebnu-video-row tebnu-media-block tebnu-shorts-block tebnu-align-${alignment}">${mediaControlsHtml("video", alignment)}<div class="tebnu-video-row-track">${cards}<button type="button" class="tebnu-video-add" data-tebnu-add-video-beside="1" contenteditable="false" tabindex="-1" title="Add video beside" aria-label="Add video beside"><span aria-hidden="true">+</span></button></div></div>`;
}

function videoEditorHtml(
  url: string,
  label = "Watch video",
  align: MediaAlign = "center",
): string {
  return videoRowHtml([{ url, label }], align);
}

/** Append a video card into an existing row (beside siblings). */
export function appendVideoBesideRow(
  row: HTMLElement,
  url: string,
  label = "Watch video",
): HTMLElement | null {
  const track = row.querySelector(".tebnu-video-row-track");
  const addBtn = track?.querySelector("[data-tebnu-add-video-beside]");
  if (!track || !addBtn) return null;
  const holder = document.createElement("div");
  holder.innerHTML = videoItemHtml(url, label);
  const item = holder.firstElementChild as HTMLElement | null;
  if (!item) return null;
  track.insertBefore(item, addBtn);
  item.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  item.classList.add("tebnu-media-flash");
  window.setTimeout(() => item.classList.remove("tebnu-media-flash"), 1200);
  return item;
}

export function findVideoRow(el: HTMLElement | null): HTMLElement | null {
  return (el?.closest?.("[data-tebnu-video-row]") as HTMLElement | null) || null;
}

/** CSS rules for removable / draggable media blocks inside the visual editor. */
export const EMAIL_EDITOR_MEDIA_CSS = `
  .tebnu-template-editor .tebnu-media-block {
    position: relative;
    margin: 0.85rem 0;
    border: 1px solid rgba(24, 24, 27, 0.12);
    border-radius: 14px;
    overflow: hidden;
    background: #fafafa;
    cursor: grab;
  }
  .tebnu-template-editor .tebnu-media-block.tebnu-media-dragging {
    opacity: 0.45;
    cursor: grabbing;
  }
  .tebnu-template-editor .tebnu-media-drop-before {
    box-shadow: inset 0 3px 0 0 #f97316;
  }
  .tebnu-template-editor .tebnu-media-drop-after {
    box-shadow: inset 0 -3px 0 0 #f97316;
  }
  .tebnu-template-editor .tebnu-image-block img {
    max-width: 100%;
    height: auto;
    border-radius: 0;
    display: block;
    margin: 0;
  }
  .tebnu-template-editor .tebnu-button-preview {
    display: flex;
    justify-content: flex-start;
    padding: 12px 14px;
    background: #ffffff;
  }
  .tebnu-template-editor .tebnu-cta-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 10px 22px;
    border-radius: 9999px;
    background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
    color: #ffffff;
    font-size: 14px;
    font-weight: 700;
    box-shadow: 0 10px 22px -10px rgba(249, 115, 22, 0.75);
  }
  .tebnu-template-editor .tebnu-cta-pill-input {
    border: 0;
    outline: none;
    background: transparent;
    color: #ffffff;
    font: inherit;
    padding: 0;
    margin: 0;
    min-width: 60px;
    cursor: text;
  }
  .tebnu-template-editor .tebnu-cta-pill-input:focus {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .tebnu-template-editor .tebnu-media-toolbar {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 8px;
    background: rgba(24, 24, 27, 0.92);
    color: #fff;
  }
  .tebnu-template-editor .tebnu-media-kind {
    margin-right: auto;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #fdba74;
  }
  .tebnu-template-editor .tebnu-media-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 999px;
    background: rgba(255,255,255,0.12);
    color: #fff;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
  }
  .tebnu-template-editor .tebnu-media-btn:hover {
    background: rgba(255,255,255,0.24);
  }
  .tebnu-template-editor .tebnu-media-remove:hover {
    background: #e11d48;
  }
  .tebnu-template-editor .tebnu-shorts-block {
    background: transparent !important;
    border: 0 !important;
    border-radius: 0 !important;
    overflow: visible !important;
    box-shadow: none !important;
    outline: none !important;
  }
  .tebnu-template-editor .tebnu-video-row.tebnu-align-left .tebnu-video-row-track {
    justify-content: flex-start;
  }
  .tebnu-template-editor .tebnu-video-row.tebnu-align-center .tebnu-video-row-track {
    justify-content: center;
  }
  .tebnu-template-editor .tebnu-video-row.tebnu-align-right .tebnu-video-row-track {
    justify-content: flex-end;
  }
  .tebnu-template-editor .tebnu-video-row-track {
    display: flex;
    flex-wrap: nowrap;
    align-items: stretch;
    gap: 12px;
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    overflow-y: visible;
    padding: 4px 2px 10px;
    box-sizing: border-box;
    -webkit-overflow-scrolling: touch;
  }
  .tebnu-template-editor .tebnu-video-item {
    position: relative;
    flex: 0 0 auto;
    width: 220px;
    min-width: 220px;
    max-width: 220px;
  }
  .tebnu-template-editor .tebnu-video-row-track .tebnu-video-item:only-of-type {
    width: 260px;
    min-width: 260px;
    max-width: 260px;
  }
  .tebnu-template-editor .tebnu-video-item-chrome {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .tebnu-template-editor .tebnu-video-item-swap,
  .tebnu-template-editor .tebnu-video-item-remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 999px;
    background: rgba(24, 24, 27, 0.82);
    color: #fff;
    font-size: 16px;
    line-height: 1;
    cursor: pointer;
  }
  .tebnu-template-editor .tebnu-video-item-swap:hover {
    background: rgba(249, 115, 22, 0.95);
  }
  .tebnu-template-editor .tebnu-video-item-remove:hover {
    background: #e11d48;
  }
  .tebnu-template-editor .tebnu-video-item:first-of-type .tebnu-video-item-swap[data-tebnu-swap-video="left"],
  .tebnu-template-editor .tebnu-video-item:nth-last-child(2) .tebnu-video-item-swap[data-tebnu-swap-video="right"] {
    opacity: 0.35;
    pointer-events: none;
  }
  .tebnu-template-editor .tebnu-video-row-track .tebnu-video-item:only-of-type .tebnu-video-item-swap {
    display: none;
  }
  .tebnu-template-editor .tebnu-video-add {
    flex: 0 0 auto;
    align-self: stretch;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100px;
    min-width: 100px;
    min-height: 360px;
    border: 1.5px dashed rgba(113, 113, 122, 0.55);
    border-radius: 22px;
    background: rgba(244, 244, 245, 0.95);
    color: #52525b;
    font-size: 28px;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
  }
  .tebnu-template-editor .tebnu-video-add:hover {
    border-color: #f97316;
    color: #ea580c;
    background: rgba(255, 247, 237, 0.98);
  }
  .tebnu-template-editor .tebnu-shorts-block .tebnu-media-toolbar {
    border-radius: 12px;
    margin-bottom: 8px;
  }
  .tebnu-template-editor .tebnu-media-sep {
    width: 1px;
    height: 16px;
    margin: 0 2px;
    background: rgba(255,255,255,0.2);
  }
  .tebnu-template-editor .tebnu-media-btn.is-active {
    background: rgba(249, 115, 22, 0.95);
  }
  .tebnu-template-editor .tebnu-align-btn {
    font-size: 10px;
    font-weight: 800;
  }
  .tebnu-template-editor .tebnu-shorts-card {
    width: 100%;
    height: 360px;
    margin: 0;
    border-radius: 22px;
    overflow: hidden;
    isolation: isolate;
    background: #0B1220;
    box-shadow: none !important;
    outline: none !important;
    border: 0 !important;
  }
  .tebnu-template-editor .tebnu-video-row-track .tebnu-video-item:only-of-type .tebnu-shorts-card {
    height: 400px;
  }
  .tebnu-template-editor .tebnu-shorts-stage {
    position: relative;
    width: 100%;
    height: 100%;
    background: #0B1220;
    overflow: hidden;
    border-radius: 22px;
  }
  .tebnu-template-editor .tebnu-shorts-video,
  .tebnu-template-editor .tebnu-shorts-poster,
  .tebnu-template-editor .tebnu-shorts-fallback {
    position: absolute;
    inset: 0;
    width: 100% !important;
    height: 100% !important;
    max-width: none !important;
    margin: 0 !important;
    border-radius: 0 !important;
    object-fit: cover;
    background: #0B1220;
    border: 0;
    outline: none;
    pointer-events: none;
  }
  /* Poster sits above video until play — otherwise a black <video> frame hides the still */
  .tebnu-template-editor .tebnu-shorts-video {
    z-index: 0;
    opacity: 0;
  }
  .tebnu-template-editor .tebnu-shorts-poster,
  .tebnu-template-editor .tebnu-shorts-fallback {
    z-index: 1;
  }
  .tebnu-template-editor .tebnu-video-item.is-playing .tebnu-shorts-video {
    opacity: 1;
    z-index: 2;
  }
  .tebnu-template-editor .tebnu-video-item.is-playing .tebnu-shorts-poster {
    opacity: 0;
  }
  .tebnu-template-editor .tebnu-shorts-fallback {
    background:
      radial-gradient(circle at 30% 20%, rgba(249, 115, 22, 0.35), transparent 45%),
      linear-gradient(160deg, #1f2937 0%, #0B1220 55%, #111827 100%);
  }
  .tebnu-template-editor .tebnu-shorts-video::-webkit-media-controls,
  .tebnu-template-editor .tebnu-shorts-video::-webkit-media-controls-enclosure,
  .tebnu-template-editor .tebnu-shorts-video::-webkit-media-controls-panel {
    display: none !important;
    -webkit-appearance: none;
  }
  .tebnu-template-editor .tebnu-shorts-scrim {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 42%;
    background: linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.28) 45%, transparent 100%);
    pointer-events: none;
    z-index: 1;
  }
  .tebnu-template-editor .tebnu-shorts-play {
    position: absolute;
    left: 50%;
    top: 46%;
    transform: translate(-50%, -50%);
    z-index: 3;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 78px;
    height: 78px;
    padding: 0;
    border: 1.5px solid rgba(255, 255, 255, 0.22);
    border-radius: 999px;
    background: linear-gradient(
      160deg,
      rgba(24, 24, 27, 0.55) 0%,
      rgba(11, 18, 32, 0.62) 55%,
      rgba(9, 14, 26, 0.7) 100%
    );
    -webkit-backdrop-filter: blur(14px) saturate(1.1);
    backdrop-filter: blur(14px) saturate(1.1);
    color: #fff;
    box-shadow: none;
    outline: none;
    cursor: pointer;
    transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease;
  }
  .tebnu-template-editor .tebnu-shorts-play:hover {
    transform: translate(-50%, -50%) scale(1.05);
    border-color: rgba(255, 255, 255, 0.35);
    background: linear-gradient(
      160deg,
      rgba(39, 39, 42, 0.62) 0%,
      rgba(15, 23, 42, 0.72) 100%
    );
  }
  .tebnu-template-editor .tebnu-shorts-play-svg {
    display: block;
    margin-left: 3px;
    filter: drop-shadow(0 1px 2px rgba(0,0,0,0.25));
  }
  .tebnu-template-editor .tebnu-video-item.is-playing .tebnu-shorts-play {
    opacity: 0;
    pointer-events: none;
  }
  .tebnu-template-editor .tebnu-shorts-meta {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 14px 16px;
    background: transparent;
    border: 0;
    box-shadow: none;
  }
  .tebnu-template-editor .tebnu-shorts-logo {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    object-fit: cover;
    flex-shrink: 0;
    border: 0;
    box-shadow: none;
  }
  .tebnu-template-editor .tebnu-shorts-copy {
    min-width: 0;
  }
  .tebnu-template-editor .tebnu-shorts-brand {
    font-size: 13px;
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.15;
    background: linear-gradient(135deg, #fb923c 0%, #f97316 42%, #ea580c 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    -webkit-text-fill-color: transparent;
  }
  .tebnu-template-editor .tebnu-shorts-title {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin-top: 2px;
    padding: 2px 4px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    color: #ffffff;
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-shadow: 0 1px 2px rgba(0,0,0,0.35);
    outline: none;
    cursor: text;
  }
  .tebnu-template-editor .tebnu-shorts-title:hover {
    border-color: rgba(255,255,255,0.22);
    background: rgba(0,0,0,0.18);
  }
  .tebnu-template-editor .tebnu-shorts-title:focus {
    border-color: rgba(249, 115, 22, 0.85);
    background: rgba(0,0,0,0.28);
    box-shadow: 0 0 0 2px rgba(249, 115, 22, 0.25);
  }
  .tebnu-template-editor .tebnu-media-flash {
    filter: brightness(1.04);
  }
`;

function mediaBlockFromEventTarget(target: HTMLElement | null): HTMLElement | null {
  return (
    (target?.closest?.(
      ".tebnu-media-block, .tebnu-image-block, .tebnu-video-block, [data-tebnu-video-row], [data-tebnu-image]",
    ) as HTMLElement | null) || null
  );
}

function moveMediaBlock(block: HTMLElement, direction: "up" | "down") {
  const parent = block.parentElement;
  if (!parent) return;
  if (direction === "up") {
    const prev = block.previousElementSibling;
    if (prev) parent.insertBefore(block, prev);
    return;
  }
  const next = block.nextElementSibling;
  if (next) parent.insertBefore(next, block);
}

/** Handle remove / move-up / move-down clicks on media chrome. */
export function handleEditorMediaClick(
  event: {
    target: EventTarget | null;
    preventDefault: () => void;
    stopPropagation: () => void;
  },
  root: HTMLElement | null,
  onChanged: () => void,
): boolean {
  if (!root) return false;
  const target = event.target as HTMLElement | null;
  const addBesideBtn = target?.closest?.(
    "[data-tebnu-add-video-beside]",
  ) as HTMLElement | null;
  if (addBesideBtn && root.contains(addBesideBtn)) {
    event.preventDefault();
    event.stopPropagation();
    const row = findVideoRow(addBesideBtn);
    if (row) {
      root.dispatchEvent(
        new CustomEvent("tebnu-add-video-beside", {
          bubbles: true,
          detail: { row },
        }),
      );
    }
    return true;
  }

  const swapBtn = target?.closest?.(
    "[data-tebnu-swap-video]",
  ) as HTMLElement | null;
  if (swapBtn && root.contains(swapBtn)) {
    event.preventDefault();
    event.stopPropagation();
    const item = swapBtn.closest(".tebnu-video-item") as HTMLElement | null;
    const direction = swapBtn.getAttribute("data-tebnu-swap-video");
    if (item && (direction === "left" || direction === "right")) {
      if (direction === "left") {
        const prev = item.previousElementSibling as HTMLElement | null;
        if (prev?.classList.contains("tebnu-video-item")) {
          item.parentElement?.insertBefore(item, prev);
        }
      } else {
        const next = item.nextElementSibling as HTMLElement | null;
        if (next?.classList.contains("tebnu-video-item")) {
          item.parentElement?.insertBefore(next, item);
        }
      }
      item.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      onChanged();
    }
    return true;
  }

  const removeItemBtn = target?.closest?.(
    "[data-tebnu-remove-video-item]",
  ) as HTMLElement | null;
  if (removeItemBtn && root.contains(removeItemBtn)) {
    event.preventDefault();
    event.stopPropagation();
    const item = removeItemBtn.closest(".tebnu-video-item") as HTMLElement | null;
    const row = findVideoRow(removeItemBtn);
    item?.remove();
    if (row && !row.querySelector(".tebnu-video-item")) {
      row.remove();
    }
    if (root.childNodes.length === 0) {
      root.innerHTML = "<p><br/></p>";
    }
    onChanged();
    return true;
  }

  const removeBtn = target?.closest?.(
    "[data-tebnu-remove-media]",
  ) as HTMLElement | null;
  if (removeBtn && root.contains(removeBtn)) {
    event.preventDefault();
    event.stopPropagation();
    const block = mediaBlockFromEventTarget(removeBtn);
    block?.remove();
    if (root.childNodes.length === 0) {
      root.innerHTML = "<p><br/></p>";
    }
    onChanged();
    return true;
  }

  const moveBtn = target?.closest?.(
    "[data-tebnu-media-move]",
  ) as HTMLElement | null;
  if (moveBtn && root.contains(moveBtn)) {
    event.preventDefault();
    event.stopPropagation();
    const direction = moveBtn.getAttribute("data-tebnu-media-move") as
      | "up"
      | "down"
      | null;
    const block = mediaBlockFromEventTarget(moveBtn);
    if (block && (direction === "up" || direction === "down")) {
      moveMediaBlock(block, direction);
      block.scrollIntoView({ behavior: "smooth", block: "nearest" });
      onChanged();
    }
    return true;
  }

  const alignBtn = target?.closest?.(
    "[data-tebnu-media-align]",
  ) as HTMLElement | null;
  if (alignBtn && root.contains(alignBtn)) {
    event.preventDefault();
    event.stopPropagation();
    const align = normalizeAlign(alignBtn.getAttribute("data-tebnu-media-align"));
    const block = mediaBlockFromEventTarget(alignBtn);
    if (block?.dataset.tebnuVideoRow != null || block?.dataset.tebnuVideo != null) {
      block.dataset.tebnuVideoAlign = align;
      block.classList.remove(
        "tebnu-align-left",
        "tebnu-align-center",
        "tebnu-align-right",
      );
      block.classList.add(`tebnu-align-${align}`);
      block
        .querySelectorAll("[data-tebnu-media-align]")
        .forEach((btn) => {
          const el = btn as HTMLElement;
          el.classList.toggle(
            "is-active",
            el.getAttribute("data-tebnu-media-align") === align,
          );
        });
      onChanged();
    }
    return true;
  }

  const previewBtn = target?.closest?.(
    "[data-tebnu-video-preview]",
  ) as HTMLElement | null;
  if (previewBtn && root.contains(previewBtn)) {
    event.preventDefault();
    event.stopPropagation();
    const item =
      (previewBtn.closest(".tebnu-video-item") as HTMLElement | null) ||
      mediaBlockFromEventTarget(previewBtn);
    const video = item?.querySelector(
      "video.tebnu-shorts-video",
    ) as HTMLVideoElement | null;
    if (video) {
      if (video.paused) {
        void video.play();
        item?.classList.add("is-playing");
        const onPause = () => {
          item?.classList.remove("is-playing");
          video.removeEventListener("pause", onPause);
          video.removeEventListener("ended", onPause);
        };
        video.addEventListener("pause", onPause);
        video.addEventListener("ended", onPause);
      } else {
        video.pause();
        item?.classList.remove("is-playing");
      }
    }
    return true;
  }

  const openBtn = target?.closest?.(
    "[data-tebnu-video-open]",
  ) as HTMLElement | null;
  if (openBtn && root.contains(openBtn)) {
    event.preventDefault();
    event.stopPropagation();
    const item =
      (openBtn.closest(".tebnu-video-item") as HTMLElement | null) ||
      mediaBlockFromEventTarget(openBtn);
    const href = item?.getAttribute("data-tebnu-video");
    if (href) window.open(href, "_blank", "noopener,noreferrer");
    return true;
  }

  // Title field handles its own editing
  if (target?.closest?.("[data-tebnu-video-title-input]")) {
    return true;
  }

  // Tap playing short to pause
  const stage = target?.closest?.(".tebnu-shorts-stage") as HTMLElement | null;
  if (stage && root.contains(stage)) {
    const item =
      (stage.closest(".tebnu-video-item") as HTMLElement | null) ||
      mediaBlockFromEventTarget(stage);
    const video = item?.querySelector(
      "video.tebnu-shorts-video",
    ) as HTMLVideoElement | null;
    if (video && !video.paused) {
      event.preventDefault();
      event.stopPropagation();
      video.pause();
      item?.classList.remove("is-playing");
      return true;
    }
  }

  return false;
}

/** Insert media HTML into the editor and scroll it into view. */
export function insertEditorMediaHtml(
  root: HTMLElement,
  snippetMarkdown: string,
): HTMLElement | null {
  const html = textBodyToEditorHtml(snippetMarkdown);
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const nodes = Array.from(holder.childNodes).filter((n) => {
    if (n.nodeType === Node.TEXT_NODE) return Boolean(n.textContent?.trim());
    return true;
  });
  if (!nodes.length) return null;

  root.focus();
  const selection = window.getSelection();

  const appendNodes = (before: Node | null = null): HTMLElement | null => {
    let last: HTMLElement | null = null;
    nodes.forEach((node) => {
      const clone = node.cloneNode(true);
      if (before) root.insertBefore(clone, before);
      else root.appendChild(clone);
      if (clone.nodeType === Node.ELEMENT_NODE) {
        last = clone as HTMLElement;
      }
    });
    return last;
  };

  let inserted: HTMLElement | null = null;
  if (
    selection &&
    selection.rangeCount > 0 &&
    root.contains(selection.anchorNode)
  ) {
    const range = selection.getRangeAt(0);
    const block =
      (selection.anchorNode instanceof HTMLElement
        ? selection.anchorNode
        : selection.anchorNode?.parentElement
      )?.closest?.(
        ".tebnu-media-block, p, h1, h2, h3, ul, ol, div",
      ) as HTMLElement | null;

    if (block && root.contains(block) && block !== root) {
      inserted = appendNodes(block.nextSibling);
    } else {
      range.collapse(false);
      nodes.forEach((node) => {
        const clone = node.cloneNode(true);
        range.insertNode(clone);
        range.setStartAfter(clone);
        range.collapse(true);
        if (clone.nodeType === Node.ELEMENT_NODE) {
          inserted = clone as HTMLElement;
        }
      });
    }
  } else {
    inserted = appendNodes();
  }

  // Keep a typing caret after media
  const trailing = root.lastElementChild;
  if (
    !trailing ||
    trailing.classList.contains("tebnu-media-block") ||
    trailing.getAttribute("data-tebnu-image") ||
    trailing.getAttribute("data-tebnu-video")
  ) {
    const p = document.createElement("p");
    p.innerHTML = "<br/>";
    root.appendChild(p);
  }

  if (inserted) {
    inserted.scrollIntoView({ behavior: "smooth", block: "center" });
    inserted.classList.add("tebnu-media-flash");
    const flashEl = inserted;
    window.setTimeout(() => flashEl.classList.remove("tebnu-media-flash"), 1200);
  }
  return inserted;
}

/** Wire drag-and-drop reordering for media blocks. Returns cleanup. */
export function bindEditorMediaDrag(
  root: HTMLElement,
  onChanged: () => void,
): () => void {
  let dragging: HTMLElement | null = null;

  const clearDropHints = () => {
    root
      .querySelectorAll(".tebnu-media-drop-before, .tebnu-media-drop-after")
      .forEach((el) => {
        el.classList.remove("tebnu-media-drop-before", "tebnu-media-drop-after");
      });
  };

  const onDragStart = (e: DragEvent) => {
    const block = mediaBlockFromEventTarget(e.target as HTMLElement);
    if (!block || !root.contains(block)) return;
    // Don't start drag from interactive controls / video scrubber
    const interactive = (e.target as HTMLElement).closest(
      "button, a, video, input, textarea, .tebnu-shorts-play",
    );
    if (interactive && interactive !== block) {
      e.preventDefault();
      return;
    }
    dragging = block;
    block.classList.add("tebnu-media-dragging");
    e.dataTransfer?.setData("text/plain", "tebnu-media");
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
  };

  const onDragEnd = () => {
    dragging?.classList.remove("tebnu-media-dragging");
    dragging = null;
    clearDropHints();
  };

  const onDragOver = (e: DragEvent) => {
    if (!dragging) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    clearDropHints();
    const over = mediaBlockFromEventTarget(e.target as HTMLElement);
    if (!over || over === dragging || !root.contains(over)) return;
    const rect = over.getBoundingClientRect();
    const before = e.clientY < rect.top + rect.height / 2;
    over.classList.add(before ? "tebnu-media-drop-before" : "tebnu-media-drop-after");
  };

  const onDrop = (e: DragEvent) => {
    if (!dragging) return;
    e.preventDefault();
    const over = mediaBlockFromEventTarget(e.target as HTMLElement);
    clearDropHints();
    if (over && over !== dragging && root.contains(over)) {
      const rect = over.getBoundingClientRect();
      const before = e.clientY < rect.top + rect.height / 2;
      if (before) root.insertBefore(dragging, over);
      else root.insertBefore(dragging, over.nextSibling);
    } else if (root.contains(e.target as Node)) {
      // Drop onto text: place after nearest block under cursor
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const host = el?.closest?.(
        ".tebnu-media-block, p, h1, h2, h3, ul, ol",
      ) as HTMLElement | null;
      if (host && root.contains(host) && host !== dragging) {
        root.insertBefore(dragging, host.nextSibling);
      } else {
        root.appendChild(dragging);
      }
    }
    dragging.classList.remove("tebnu-media-dragging");
    dragging.scrollIntoView({ behavior: "smooth", block: "nearest" });
    dragging = null;
    onChanged();
  };

  const syncVideoTitle = (input: HTMLInputElement) => {
    const item = input.closest(".tebnu-video-item") as HTMLElement | null;
    if (!item || !root.contains(item)) return;
    const next = input.value.replace(/\s+/g, " ").replace(/\|/g, " ").trim() || "Watch video";
    if (input.value !== next) input.value = next;
    item.setAttribute("data-tebnu-video-label", next);
    onChanged();
  };

  const syncButtonTitle = (input: HTMLInputElement) => {
    const block = input.closest(".tebnu-button-block") as HTMLElement | null;
    if (!block || !root.contains(block)) return;
    const next = input.value.replace(/\s+/g, " ").replace(/[\]|]/g, " ").trim() || "Learn more";
    if (input.value !== next) input.value = next;
    input.size = Math.max(next.length, 8);
    block.setAttribute("data-tebnu-button-title", next);
    onChanged();
  };

  const onTitleInput = (e: Event) => {
    const target = e.target as HTMLElement | null;
    const btnInput = target?.closest?.("[data-tebnu-button-title-input]") as HTMLInputElement | null;
    if (btnInput && root.contains(btnInput)) {
      const block = btnInput.closest(".tebnu-button-block") as HTMLElement | null;
      btnInput.size = Math.max(btnInput.value.length, 8);
      block?.setAttribute("data-tebnu-button-title", btnInput.value.replace(/[\]|]/g, " "));
      return;
    }
    const input = target?.closest?.(
      "[data-tebnu-video-title-input]",
    ) as HTMLInputElement | null;
    if (!input || !root.contains(input)) return;
    const item = input.closest(".tebnu-video-item") as HTMLElement | null;
    item?.setAttribute(
      "data-tebnu-video-label",
      input.value.replace(/\|/g, " "),
    );
  };

  const onTitleBlur = (e: Event) => {
    const target = e.target as HTMLElement | null;
    const btnInput = target?.closest?.("[data-tebnu-button-title-input]") as HTMLInputElement | null;
    if (btnInput && root.contains(btnInput)) {
      syncButtonTitle(btnInput);
      return;
    }
    const input = target?.closest?.(
      "[data-tebnu-video-title-input]",
    ) as HTMLInputElement | null;
    if (!input || !root.contains(input)) return;
    syncVideoTitle(input);
  };

  const onTitleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const input = (target?.closest?.("[data-tebnu-button-title-input]") ||
      target?.closest?.("[data-tebnu-video-title-input]")) as HTMLInputElement | null;
    if (!input || !root.contains(input)) return;
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      input.blur();
    }
  };

  const onTitleMouseDown = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    const input = (target?.closest?.("[data-tebnu-button-title-input]") ||
      target?.closest?.("[data-tebnu-video-title-input]")) as HTMLInputElement | null;
    if (!input || !root.contains(input)) return;
    // Keep focus in the title field; don't start media drag / play
    e.stopPropagation();
  };

  root.addEventListener("dragstart", onDragStart);
  root.addEventListener("dragend", onDragEnd);
  root.addEventListener("dragover", onDragOver);
  root.addEventListener("drop", onDrop);
  root.addEventListener("input", onTitleInput);
  root.addEventListener("blur", onTitleBlur, true);
  root.addEventListener("keydown", onTitleKeyDown);
  root.addEventListener("mousedown", onTitleMouseDown);

  return () => {
    root.removeEventListener("dragstart", onDragStart);
    root.removeEventListener("dragend", onDragEnd);
    root.removeEventListener("dragover", onDragOver);
    root.removeEventListener("drop", onDrop);
    root.removeEventListener("input", onTitleInput);
    root.removeEventListener("blur", onTitleBlur, true);
    root.removeEventListener("keydown", onTitleKeyDown);
    root.removeEventListener("mousedown", onTitleMouseDown);
  };
}

/** Strip a media URL from stored template text. */
export function removeMediaUrlFromText(text: string, url: string): string {
  const target = url.trim();
  if (!target) return text;
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let next = text.replace(/\r\n/g, "\n");
  next = next.replace(
    new RegExp(`!\\[[^\\]]*\\]\\(${escaped}\\)`, "g"),
    "",
  );
  next = next.replace(
    new RegExp(`\\[\\[video:${escaped}(?:\\|[^\\]]+)?\\]\\]`, "gi"),
    "",
  );
  next = next
    .split("\n")
    .filter((line) => line.trim() !== target)
    .join("\n");

  // Collapse videorows after a line was removed from inside them
  next = next.replace(
    /\[\[videorow(?:\|(left|center|right))?\]\]\n([\s\S]*?)\n\[\[\/videorow\]\]/gi,
    (_m, align: string | undefined, body: string) => {
      const items = body
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map(parseVideoTokenLine)
        .filter((x): x is VideoItem => Boolean(x));
      if (!items.length) return "";
      if (items.length === 1) {
        return videoMarkdown(
          items[0].url,
          items[0].label,
          normalizeAlign(align),
        );
      }
      const lines = items.map((i) => videoMarkdown(i.url, i.label, "center"));
      return `[[videorow|${normalizeAlign(align)}]]\n${lines.join("\n")}\n[[/videorow]]`;
    },
  );

  return next.replace(/\n{3,}/g, "\n\n").trim();
}

function inlineMarkdownToHtml(text: string): string {
  let out = escapeEditorText(text);
  for (let pass = 0; pass < 6; pass++) {
    const prev = out;
    out = out.replace(
      /\[\[(xl|lg|md|sm|xs)\]\]([\s\S]*?)\[\[\/\1\]\]/gi,
      (_m, size: string, inner: string) =>
        `<span data-size="${size.toLowerCase()}" class="tebnu-size-${size.toLowerCase()}">${inner}</span>`,
    );
    out = out.replace(
      /\[\[color:(#[0-9a-fA-F]{3,8})\]\]([\s\S]*?)\[\[\/color\]\]/gi,
      (_m, color: string, inner: string) =>
        `<span data-color="${color}" style="color:${color}">${inner}</span>`,
    );
    if (out === prev) break;
  }
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(
    /(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g,
    "$1<em>$2</em>",
  );
  return out.replace(/\n/g, "<br/>");
}

function parseVideoTokenLine(line: string): VideoItem | null {
  const m = line
    .trim()
    .match(
      /^\[\[video:(https?:\/\/[^\]|\s]+)(?:\|([^\]|]*))?(?:\|(?:left|center|right))?\]\]$/i,
    );
  if (!m) return null;
  return { url: m[1], label: m[2]?.trim() || "Watch video" };
}

/** Convert stored template text into visual HTML for the contentEditable editor. */
export function textBodyToEditorHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "<p><br/></p>";

  return normalized
    .split(/\n{2,}/)
    .map((para) => {
      const trimmed = para.trim();
      if (!trimmed) return "";

      const videoRow = trimmed.match(
        /^\[\[videorow(?:\|(left|center|right))?\]\]\n([\s\S]*?)\n\[\[\/videorow\]\]$/i,
      );
      if (videoRow) {
        const items = videoRow[2]
          .split("\n")
          .map(parseVideoTokenLine)
          .filter((x): x is VideoItem => Boolean(x));
        if (items.length) return videoRowHtml(items, normalizeAlign(videoRow[1]));
      }

      const videoOnly = trimmed.match(
        /^\[\[video:(https?:\/\/[^\]|\s]+)(?:\|([^\]|]*))?(?:\|(left|center|right))?\]\]$/i,
      );
      if (videoOnly) {
        return videoEditorHtml(
          videoOnly[1],
          videoOnly[2]?.trim() || "Watch video",
          normalizeAlign(videoOnly[3]),
        );
      }
      if (BARE_VIDEO_LINE_RE.test(trimmed)) {
        return videoEditorHtml(trimmed, "Watch video", "center");
      }

      if (trimmed === "[[spacer]]") {
        return "<p><br/></p>";
      }

      const buttonOnly = trimmed.match(
        /^\[\[button:(https?:\/\/[^\]|\s]+)\|([^\]]+)\]\]$/i,
      );
      if (buttonOnly) {
        return buttonEditorHtml(buttonOnly[1], buttonOnly[2]);
      }

      const mdOnly = trimmed.match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
      if (mdOnly) {
        return imageEditorHtml(mdOnly[2], mdOnly[1] || "Email image");
      }
      if (BARE_IMAGE_LINE_RE.test(trimmed)) {
        return imageEditorHtml(trimmed, "Email image");
      }

      const heading = trimmed.match(/^(#{1,3})\s+([\s\S]+)$/);
      if (heading) {
        const level = heading[1].length;
        const tag = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
        return `<${tag}>${inlineMarkdownToHtml(heading[2])}</${tag}>`;
      }

      const lines = trimmed.split("\n");
      const bulletLines = lines.filter((l) => l.trim().length > 0);
      if (
        bulletLines.length > 0 &&
        bulletLines.every((l) => /^[-*]\s+/.test(l.trim()))
      ) {
        const items = bulletLines
          .map((l) => {
            const item = l.trim().replace(/^[-*]\s+/, "");
            return `<li>${inlineMarkdownToHtml(item)}</li>`;
          })
          .join("");
        return `<ul>${items}</ul>`;
      }

      let working = trimmed.replace(
        new RegExp(VIDEO_BLOCK_RE.source, "gi"),
        (_m, url: string, label?: string, align?: string) =>
          `\n\n@@VIDEO@@${url}@@${label || "Watch video"}@@${normalizeAlign(align)}@@\n\n`,
      );

      const chunks = working.split(/\n{2,}/).filter((c) => c.trim());
      return chunks
        .map((chunk) => {
          const t = chunk.trim();
          const videoChunk = t.match(
            /^@@VIDEO@@(https?:\/\/\S+?)@@([\s\S]*?)@@(left|center|right)@@$/,
          );
          if (videoChunk) {
            return videoEditorHtml(
              videoChunk[1],
              videoChunk[2],
              normalizeAlign(videoChunk[3]),
            );
          }

          const withImages = t.replace(
            new RegExp(IMAGE_MD_RE.source, "g"),
            (_m, alt: string, src: string) =>
              imageEditorHtml(src, alt || "Email image"),
          );
          const parts = withImages.split(
            /(<div\b[^>]*data-tebnu-image=[^>]*>[\s\S]*?<\/div>)/i,
          );
          const html = parts
            .map((part) => {
              if (/data-tebnu-image=/i.test(part)) return part;
              return inlineMarkdownToHtml(part);
            })
            .join("");
          return `<div>${html}</div>`;
        })
        .join("");
    })
    .filter(Boolean)
    .join("");
}

function serializeInlineNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const inner = Array.from(el.childNodes).map(serializeInlineNode).join("");

  if (tag === "strong" || tag === "b") {
    const onlyChild =
      el.childNodes.length === 1 && el.firstElementChild
        ? (el.firstElementChild as HTMLElement)
        : null;
    const childWeight = onlyChild?.style?.fontWeight;
    if (childWeight === "normal" || childWeight === "400") {
      return inner;
    }
    return inner ? `**${inner}**` : "";
  }
  if (tag === "em" || tag === "i") return inner ? `_${inner}_` : "";
  if (tag === "br") return "\n";
  if (el.dataset.tebnuImage) {
    const src = el.getAttribute("data-tebnu-image") || "";
    const alt = el.getAttribute("data-tebnu-image-alt") || "image";
    return src ? `![${alt}](${src})` : "";
  }
  if (tag === "img") {
    const src = el.getAttribute("src") || "";
    const alt = el.getAttribute("alt") || "image";
    return src ? `![${alt}](${src})` : "";
  }
  if (tag === "button") return "";
  if (tag === "span") {
    let wrapped = inner;
    const fw = el.style?.fontWeight;
    if (fw === "bold" || (fw && Number(fw) >= 600)) {
      wrapped = wrapped ? `**${wrapped}**` : "";
    }
    if (el.dataset.color) {
      wrapped = `[[color:${el.dataset.color}]]${wrapped}[[/color]]`;
    }
    if (el.dataset.size) {
      const size = el.dataset.size;
      wrapped = `[[${size}]]${wrapped}[[/${size}]]`;
    }
    return wrapped;
  }
  return inner;
}

function serializeImageBlock(el: HTMLElement): string {
  const src =
    el.getAttribute("data-tebnu-image") ||
    el.querySelector("img")?.getAttribute("src") ||
    "";
  const alt =
    el.getAttribute("data-tebnu-image-alt") ||
    el.querySelector("img")?.getAttribute("alt") ||
    "image";
  return src ? `![${alt}](${src})` : "";
}

function serializeVideoRow(el: HTMLElement): string {
  const align = normalizeAlign(el.getAttribute("data-tebnu-video-align"));
  const items = Array.from(
    el.querySelectorAll(".tebnu-video-item[data-tebnu-video]"),
  ).map((node) => {
    const item = node as HTMLElement;
    const titleInput = item.querySelector(
      "[data-tebnu-video-title-input]",
    ) as HTMLInputElement | null;
    const label =
      titleInput?.value?.trim() ||
      item.getAttribute("data-tebnu-video-label") ||
      "Watch video";
    return {
      url: item.getAttribute("data-tebnu-video") || "",
      label,
    };
  }).filter((i) => i.url);

  if (!items.length) return "";
  if (items.length === 1) {
    return videoMarkdown(items[0].url, items[0].label, align);
  }
  const lines = items.map((i) => videoMarkdown(i.url, i.label, "center"));
  return `[[videorow|${align}]]\n${lines.join("\n")}\n[[/videorow]]`;
}

function serializeVideoBlock(el: HTMLElement): string {
  if (el.dataset.tebnuVideoRow != null || el.classList.contains("tebnu-video-row")) {
    return serializeVideoRow(el);
  }
  const url = el.getAttribute("data-tebnu-video") || "";
  const label = el.getAttribute("data-tebnu-video-label") || "Watch video";
  const align = normalizeAlign(el.getAttribute("data-tebnu-video-align"));
  if (!url) return "";
  return videoMarkdown(url, label, align);
}

/** Convert visual editor HTML back into stored template text. */
export function editorHtmlToTextBody(root: HTMLElement): string {
  const blocks: string[] = [];

  const pushBlock = (value: string) => {
    const trimmed = value.replace(/\u00a0/g, " ").trim();
    if (trimmed) blocks.push(trimmed);
  };

  const walkBlocks = (nodes: NodeListOf<ChildNode> | ChildNode[]) => {
    Array.from(nodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = (node.textContent || "").trim();
        if (text) pushBlock(text);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (el.dataset.tebnuVideoRow != null || el.classList.contains("tebnu-video-row")) {
        pushBlock(serializeVideoRow(el));
        return;
      }
      if (el.dataset.tebnuVideo && el.classList.contains("tebnu-video-item") === false) {
        pushBlock(serializeVideoBlock(el));
        return;
      }
      if (el.dataset.tebnuButtonUrl || el.classList.contains("tebnu-button-block")) {
        const url = el.getAttribute("data-tebnu-button-url") || "";
        const title = el.getAttribute("data-tebnu-button-title") || "";
        if (url) pushBlock(buttonMarkdown(url, title));
        return;
      }
      if (el.dataset.tebnuImage || el.classList.contains("tebnu-image-block")) {
        pushBlock(serializeImageBlock(el));
        return;
      }

      if (tag === "h1" || tag === "h2" || tag === "h3") {
        const text = Array.from(el.childNodes).map(serializeInlineNode).join("").trim();
        if (text) {
          const prefix = tag === "h1" ? "#" : tag === "h2" ? "##" : "###";
          pushBlock(`${prefix} ${text}`);
        }
        return;
      }
      if (tag === "ul" || tag === "ol") {
        const items = Array.from(el.querySelectorAll(":scope > li"))
          .map((li) => Array.from(li.childNodes).map(serializeInlineNode).join("").trim())
          .filter(Boolean)
          .map((text) => `- ${text}`);
        if (items.length) pushBlock(items.join("\n"));
        return;
      }
      if (tag === "p" || tag === "div") {
        const rawText = (el.textContent || "").replace(/\u00a0/g, "").trim();
        const hasMedia = Boolean(
          el.querySelector(
            "img, video, [data-tebnu-image], [data-tebnu-video], [data-tebnu-video-row], [data-tebnu-button-url]",
          ),
        );
        if (!rawText && !hasMedia) {
          if (blocks.length > 0) {
            blocks.push("[[spacer]]");
          }
          return;
        }
        const videoRowChild = el.querySelector(
          ":scope > [data-tebnu-video-row]",
        ) as HTMLElement | null;
        if (videoRowChild && el.childNodes.length === 1) {
          pushBlock(serializeVideoRow(videoRowChild));
          return;
        }
        const videoChild = el.querySelector(
          ":scope > [data-tebnu-video]:not(.tebnu-video-item)",
        ) as HTMLElement | null;
        if (videoChild && el.childNodes.length === 1) {
          pushBlock(serializeVideoBlock(videoChild));
          return;
        }
        const imageChild = el.querySelector(
          ":scope > [data-tebnu-image], :scope > .tebnu-image-block",
        ) as HTMLElement | null;
        if (imageChild && el.childNodes.length === 1) {
          pushBlock(serializeImageBlock(imageChild));
          return;
        }
        const onlyImg =
          el.childNodes.length === 1 &&
          el.firstElementChild?.tagName.toLowerCase() === "img";
        if (onlyImg) {
          const img = el.firstElementChild as HTMLImageElement;
          const src = img.getAttribute("src") || "";
          const alt = img.getAttribute("alt") || "image";
          if (src) pushBlock(`![${alt}](${src})`);
          return;
        }
        // Mixed: keep inline nodes together in one paragraph, splitting only on block media
        let inlineBuf = "";
        const flushInline = () => {
          const t = inlineBuf.replace(/\u00a0/g, " ").trim();
          if (t) pushBlock(t);
          inlineBuf = "";
        };
        Array.from(el.childNodes).forEach((child) => {
          if (child.nodeType !== Node.ELEMENT_NODE) {
            inlineBuf += serializeInlineNode(child);
            return;
          }
          const childEl = child as HTMLElement;
          if (
            childEl.dataset.tebnuVideoRow != null ||
            childEl.classList.contains("tebnu-video-row")
          ) {
            flushInline();
            const v = serializeVideoRow(childEl);
            if (v) pushBlock(v);
            return;
          }
          if (childEl.dataset.tebnuVideo) {
            flushInline();
            const v = serializeVideoBlock(childEl);
            if (v) pushBlock(v);
            return;
          }
          if (childEl.dataset.tebnuImage || childEl.classList.contains("tebnu-image-block")) {
            flushInline();
            const img = serializeImageBlock(childEl);
            if (img) pushBlock(img);
            return;
          }
          if (childEl.dataset.tebnuButtonUrl || childEl.classList.contains("tebnu-button-block")) {
            flushInline();
            const url = childEl.getAttribute("data-tebnu-button-url") || "";
            const title = childEl.getAttribute("data-tebnu-button-title") || "";
            if (url) pushBlock(buttonMarkdown(url, title));
            return;
          }
          inlineBuf += serializeInlineNode(child);
        });
        flushInline();
        return;
      }
      if (tag === "img") {
        const src = el.getAttribute("src") || "";
        const alt = el.getAttribute("alt") || "image";
        if (src) pushBlock(`![${alt}](${src})`);
        return;
      }
      walkBlocks(el.childNodes);
    });
  };

  walkBlocks(root.childNodes);
  while (blocks.length && blocks[blocks.length - 1] === "[[spacer]]") {
    blocks.pop();
  }
  return blocks.join("\n\n").trim();
}

export function extractBodyImages(text: string): Array<{ alt: string; url: string }> {
  const out: Array<{ alt: string; url: string }> = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(IMAGE_MD_RE)) {
    if (seen.has(match[2])) continue;
    seen.add(match[2]);
    out.push({ alt: match[1] || "image", url: match[2] });
  }
  for (const line of text.split(/\n/)) {
    const t = line.trim();
    if (BARE_IMAGE_LINE_RE.test(t) && !seen.has(t)) {
      seen.add(t);
      out.push({ alt: "image", url: t });
    }
  }
  return out;
}

export function extractBodyVideos(
  text: string,
): Array<{ url: string; label: string }> {
  const out: Array<{ url: string; label: string }> = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(new RegExp(VIDEO_BLOCK_RE.source, "gi"))) {
    if (seen.has(match[1])) continue;
    seen.add(match[1]);
    out.push({ url: match[1], label: match[2] || "Watch video" });
  }
  for (const line of text.split(/\n/)) {
    const t = line.trim();
    if (BARE_VIDEO_LINE_RE.test(t) && !seen.has(t)) {
      seen.add(t);
      out.push({ url: t, label: "Watch video" });
    }
  }
  return out;
}
