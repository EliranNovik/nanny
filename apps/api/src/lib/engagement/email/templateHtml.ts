import { getEmailBodyAssetUrls } from "./emailFooterAssets";
import {
  emailVideoPosterUrl,
  resolveEmailVideoCardImages,
  type EmailVideoCardAsset,
} from "./emailVideoPoster";
import {
  buildWatchPageUrl,
  deterministicStorySlug,
  listEngagementWatchLibrary,
  type WatchVideoItem,
} from "./watchLinks";

/** Markdown image: ![alt](https://...) */
const IMAGE_MD_RE = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;

/** A line that is only a bare https image URL (jpg/png/webp/gif). */
const BARE_IMAGE_LINE_RE =
  /^(https?:\/\/\S+\.(?:png|jpe?g|gif|webp)(?:\?\S*)?)$/i;

/** Video block: [[video:url]], [[video:url|title]], [[video:url|title|left|center|right]] */
export const VIDEO_BLOCK_RE =
  /\[\[video:(https?:\/\/[^\]|\s]+)(?:\|([^\]|]*))?(?:\|(left|center|right))?\]\]/gi;

type MediaAlign = "left" | "center" | "right";

function normalizeAlign(value?: string | null): MediaAlign {
  if (value === "left" || value === "right" || value === "center") return value;
  return "center";
}

const SIZE_TAG_RE =
  /\[\[(xl|lg|md|sm|xs)\]\]([\s\S]*?)\[\[\/\1\]\]/gi;

const COLOR_TAG_RE =
  /\[\[color:(#[0-9a-fA-F]{3,8})\]\]([\s\S]*?)\[\[\/color\]\]/gi;

const BARE_VIDEO_LINE_RE =
  /^(https?:\/\/\S+\.(?:mp4|webm|mov)(?:\?\S*)?)$/i;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function imgTag(src: string, alt = ""): string {
  const safeSrc = escapeHtml(src.trim());
  const safeAlt = escapeHtml(alt.trim() || "Email image");
  return (
    `<img src="${safeSrc}" alt="${safeAlt}" ` +
    `style="max-width:100%;height:auto;border-radius:12px;display:block;margin:16px 0;" />`
  );
}

function youtubeIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (
      u.hostname.includes("youtu.be")
    ) {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      return id || null;
    }
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return v;
      const embed = u.pathname.match(/\/embed\/([^/]+)/);
      if (embed) return embed[1];
      const shorts = u.pathname.match(/\/shorts\/([^/]+)/);
      if (shorts) return shorts[1];
    }
  } catch {
    return null;
  }
  return null;
}

type VideoCardAssets = {
  logoUrl: string;
  playUrl: string;
  /** Composed Shorts cards keyed by `${url}\\n${label}` */
  cards?: Map<string, EmailVideoCardAsset>;
  /** Library slug by video URL for /stories/:slug links */
  slugByUrl?: Map<string, string>;
};

function resolveCardAsset(
  url: string,
  label: string,
  assets: VideoCardAssets,
): EmailVideoCardAsset | null {
  const key = `${url.trim()}\n${(label || "Watch video").trim() || "Watch video"}`;
  const composed = assets.cards?.get(key);
  if (composed) return composed;
  const yt = youtubeIdFromUrl(url);
  if (yt) {
    const shorts = /\/shorts\//i.test(url);
    return {
      url: `https://img.youtube.com/vi/${yt}/hqdefault.jpg`,
      width: shorts ? 9 : 16,
      height: shorts ? 16 : 9,
    };
  }
  const poster = emailVideoPosterUrl(url);
  return poster ? { url: poster, width: 9, height: 16 } : null;
}

function cssWidthForCard(
  asset: EmailVideoCardAsset | null,
  baseWidth: number,
): number {
  if (!asset?.width || !asset.height) return baseWidth;
  const ratio = asset.width / asset.height;
  if (ratio > 1.05) return Math.min(520, Math.round(baseWidth * 1.55));
  return baseWidth;
}

/**
 * Gmail-safe Shorts card: one rounded image (chrome baked in) — matches admin look.
 * Links to tebnu.com/stories/:slug (Stories landing).
 * Height follows the media aspect (no forced 2:3 crop).
 */
function videoShortsCardInner(
  url: string,
  label = "Watch video",
  baseWidth = 280,
  assets: VideoCardAssets,
  playlist: WatchVideoItem[],
  startIndex: number,
): string {
  const href = escapeHtml(
    buildWatchPageUrl(playlist, startIndex, { slugByUrl: assets.slugByUrl }),
  );
  const title = escapeHtml(label.trim() || "Watch video");
  const asset = resolveCardAsset(url, label, assets);
  const width = cssWidthForCard(asset, baseWidth);
  const poster = asset?.url ? escapeHtml(asset.url) : null;
  const playSize = width >= 240 ? 72 : 56;
  const fallbackHeight = Math.round(width * 1.5);
  const playControl = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;margin:0 auto;">
          <tr>
            <td align="center" valign="middle" width="${playSize}" height="${playSize}" style="width:${playSize}px;height:${playSize}px;border-radius:${playSize}px;border:2px solid rgba(255,255,255,0.28);background:#18181b;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:${Math.round(playSize * 0.42)}px;line-height:${playSize}px;text-align:center;">
              &#9654;
            </td>
          </tr>
        </table>`;

  const stageContent = poster
    ? `<img src="${poster}" alt="${title}" width="${width}" style="display:block;width:${width}px;max-width:100%;height:auto;border:0;outline:none;border-radius:22px;" />`
    : `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" height="${fallbackHeight}" style="border-collapse:collapse;width:100%;height:${fallbackHeight}px;background:#0B1220;border-radius:22px;">
        <tr>
          <td align="center" valign="middle" height="${fallbackHeight}" style="height:${fallbackHeight}px;background:#0B1220;border-radius:22px;">
            ${playControl}
          </td>
        </tr>
      </table>`;

  return `<a href="${href}" target="_blank" style="display:inline-block;text-decoration:none;max-width:${width}px;width:100%;border-radius:22px;overflow:hidden;">
        ${stageContent}
      </a>`;
}

/** Email-safe YouTube Shorts–style video card (opens Tebnu watch page). */
export function videoCardHtml(
  url: string,
  label = "Watch video",
  align: MediaAlign = "center",
  assets: VideoCardAssets,
): string {
  const alignment = normalizeAlign(align);
  const playlist: WatchVideoItem[] = [
    { url, label: label.trim() || "Watch video" },
  ];
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:20px 0;border-collapse:collapse;">
  <tr>
    <td align="${alignment}" style="padding:0;">
      ${videoShortsCardInner(url, label, 280, assets, playlist, 0)}
    </td>
  </tr>
</table>`.trim();
}

/** Side-by-side Shorts cards for [[videorow]]. */
export function videoRowEmailHtml(
  items: Array<{ url: string; label?: string }>,
  align: MediaAlign = "center",
  assets: VideoCardAssets,
): string {
  const cleaned = items
    .map((i) => ({
      url: i.url.trim(),
      label: (i.label || "Watch video").trim() || "Watch video",
    }))
    .filter((i) => i.url);
  if (!cleaned.length) return "";
  if (cleaned.length === 1) {
    return videoCardHtml(cleaned[0].url, cleaned[0].label, align, assets);
  }

  const alignment = normalizeAlign(align);
  const count = cleaned.length;
  const baseWidth = count >= 3 ? 170 : 220;
  const cells = cleaned
    .map(
      (item, index) =>
        `<td align="center" valign="bottom" style="padding:0 ${index < cleaned.length - 1 ? "8px" : "0"} 0 0;border:0;">${videoShortsCardInner(item.url, item.label, baseWidth, assets, cleaned, index)}</td>`,
    )
    .join("");

  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:20px 0;border-collapse:collapse;">
  <tr>
    <td align="${alignment}" style="padding:0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 auto;">
        <tr>
          ${cells}
        </tr>
      </table>
    </td>
  </tr>
</table>`.trim();
}

function parseVideoTokenLine(
  line: string,
): { url: string; label: string } | null {
  const m = line
    .trim()
    .match(
      /^\[\[video:(https?:\/\/[^\]|\s]+)(?:\|([^\]|]*))?(?:\|(?:left|center|right))?\]\]$/i,
    );
  if (!m) return null;
  return { url: m[1], label: m[2]?.trim() || "Watch video" };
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

const SIZE_STYLES: Record<string, string> = {
  xl: "font-size:28px;line-height:1.25;",
  lg: "font-size:22px;line-height:1.35;",
  md: "font-size:18px;line-height:1.4;",
  sm: "font-size:13px;line-height:1.5;",
  xs: "font-size:11px;line-height:1.5;",
};

function ctaButtonHtml(url: string, title: string): string {
  const safeUrl = escapeHtml(url.trim());
  const safeTitle = escapeHtml(title.trim() || "Learn more");
  return (
    `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:14px 0;">` +
    `<tr><td align="center" bgcolor="#f97316" style="border-radius:999px;background:#f97316;background-image:linear-gradient(135deg,#f97316 0%,#ea580c 100%);">` +
    `<a href="${safeUrl}" target="_blank" style="display:inline-block;padding:12px 26px;font-family:Inter,Arial,sans-serif;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">${safeTitle} &rarr;</a>` +
    `</td></tr></table>`
  );
}

/**
 * Inline formatting after HTML escape:
 * - **bold**
 * - _italic_
 * - [[xl|lg|md|sm|xs]]…[[/…]]
 * - [[color:#hex]]…[[/color]]
 */
function formatInline(escaped: string): string {
  let out = escaped;
  for (let pass = 0; pass < 6; pass++) {
    const prev = out;
    out = out.replace(SIZE_TAG_RE, (_m, size: string, inner: string) => {
      const style = SIZE_STYLES[size.toLowerCase()] || SIZE_STYLES.md;
      return `<span style="${style}">${inner}</span>`;
    });
    out = out.replace(COLOR_TAG_RE, (_m, color: string, inner: string) => {
      return `<span style="color:${color};">${inner}</span>`;
    });
    if (out === prev) break;
  }
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>");
  return out;
}

function paragraphStyle(extra = ""): string {
  return `margin:0 0 12px;line-height:1.55;color:#111827;font-family:Inter,Arial,sans-serif;${extra}`;
}

function renderTextBlock(trimmed: string): string {
  const heading =
    trimmed.match(/^(#{1,3})\s+([\s\S]+)$/) ||
    null;
  if (heading) {
    const level = heading[1].length;
    const fontSize = level === 1 ? 24 : level === 2 ? 20 : 17;
    const weight = level <= 2 ? 800 : 700;
    return (
      `<p style="${paragraphStyle(
        `font-size:${fontSize}px;font-weight:${weight};letter-spacing:-0.01em;`,
      )}">${formatInline(escapeHtml(heading[2]).replace(/\n/g, "<br/>"))}</p>`
    );
  }

  const lines = trimmed.split("\n");
  const bulletLines = lines.filter((l) => l.trim().length > 0);
  if (
    bulletLines.length > 0 &&
    bulletLines.every((l) => /^[-*]\s+/.test(l.trim()))
  ) {
    const items = bulletLines
      .map((l) => {
        const text = l.trim().replace(/^[-*]\s+/, "");
        return `<li style="margin:0 0 6px;">${formatInline(
          escapeHtml(text),
        )}</li>`;
      })
      .join("");
    return (
      `<ul style="margin:0 0 12px;padding-left:22px;color:#111827;font-family:Inter,Arial,sans-serif;line-height:1.55;">` +
      `${items}</ul>`
    );
  }

  const withImages = trimmed.replace(IMAGE_MD_RE, (_m, alt: string, src: string) =>
    imgTag(src, alt),
  );

  const parts = withImages.split(/(<img\b[^>]*>)/i);
  const html = parts
    .map((part) => {
      if (/^<img\b/i.test(part)) return part;
      return formatInline(escapeHtml(part)).replace(/\n/g, "<br/>");
    })
    .join("");

  return `<p style="${paragraphStyle()}">${html}</p>`;
}

function collectVideoItems(
  textBody: string,
): Array<{ url: string; label: string }> {
  const items: Array<{ url: string; label: string }> = [];
  const seen = new Set<string>();
  const push = (url: string, label?: string) => {
    const u = url.trim();
    if (!u) return;
    const title = (label || "Watch video").trim() || "Watch video";
    const key = `${u}\n${title}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ url: u, label: title });
  };
  for (const match of textBody.matchAll(new RegExp(VIDEO_BLOCK_RE.source, "gi"))) {
    push(match[1], match[2]);
  }
  for (const line of textBody.split(/\n/)) {
    const t = line.trim();
    if (BARE_VIDEO_LINE_RE.test(t)) push(t);
  }
  return items;
}

/**
 * Convert plain-text email body (with optional markdown images + formatting)
 * into email HTML. Blank lines create paragraphs.
 */
export async function textToEmailHtml(textBody: string): Promise<string> {
  const normalized = textBody.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";

  const baseAssets = await getEmailBodyAssetUrls();
  const videoItems = collectVideoItems(normalized);
  // Compose at ~2× display size; each card keeps the video's native aspect
  const [cards, library] = await Promise.all([
    resolveEmailVideoCardImages(videoItems, {
      logoUrl: baseAssets.logoUrl,
      maxWidth: 560,
      maxHeight: 960,
    }),
    listEngagementWatchLibrary().catch(() => []),
  ]);
  const slugByUrl = new Map<string, string>();
  for (const item of videoItems) {
    slugByUrl.set(item.url, deterministicStorySlug(item.label, item.url));
  }
  for (const row of library) {
    if (row.url && row.slug) slugByUrl.set(row.url, row.slug);
  }
  const assets: VideoCardAssets = { ...baseAssets, cards, slugByUrl };

  return normalized
    .split(/\n{2,}/)
    .map((para) => {
      const trimmed = para.trim();
      if (!trimmed) return "";
      if (trimmed === "[[spacer]]") {
        return `<div style="height:20px;line-height:20px;font-size:1px;">&nbsp;</div>`;
      }

      const videoRow = trimmed.match(
        /^\[\[videorow(?:\|(left|center|right))?\]\]\n([\s\S]*?)\n\[\[\/videorow\]\]$/i,
      );
      if (videoRow) {
        const items = videoRow[2]
          .split("\n")
          .map(parseVideoTokenLine)
          .filter((x): x is { url: string; label: string } => Boolean(x));
        if (items.length) {
          return videoRowEmailHtml(items, normalizeAlign(videoRow[1]), assets);
        }
      }

      const videoOnly = trimmed.match(
        /^\[\[video:(https?:\/\/[^\]|\s]+)(?:\|([^\]|]*))?(?:\|(left|center|right))?\]\]$/i,
      );
      if (videoOnly) {
        return videoCardHtml(
          videoOnly[1],
          videoOnly[2]?.trim() || "Watch video",
          normalizeAlign(videoOnly[3]),
          assets,
        );
      }
      if (BARE_VIDEO_LINE_RE.test(trimmed)) {
        return videoCardHtml(trimmed, "Watch video", "center", assets);
      }

      const buttonOnly = trimmed.match(
        /^\[\[button:(https?:\/\/[^\]|\s]+)\|([^\]]+)\]\]$/i,
      );
      if (buttonOnly) {
        return ctaButtonHtml(buttonOnly[1], buttonOnly[2]);
      }

      const mdOnly = trimmed.match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
      if (mdOnly) return imgTag(mdOnly[2], mdOnly[1]);
      if (BARE_IMAGE_LINE_RE.test(trimmed)) return imgTag(trimmed);

      // Mixed paragraph: expand video tokens then images/text
      if (/\[\[video:/i.test(trimmed)) {
        const withVideos = trimmed.replace(
          new RegExp(VIDEO_BLOCK_RE.source, "gi"),
          (_m, url: string, label?: string, align?: string) =>
            `\n\n@@VIDEO@@${url}@@${label || "Watch video"}@@${normalizeAlign(align)}@@VIDEO@@\n\n`,
        );
        return withVideos
          .split(/\n{2,}/)
          .map((chunk) => {
            const t = chunk.trim();
            if (!t) return "";
            const videoChunk = t.match(
              /^@@VIDEO@@(https?:\/\/\S+?)@@([\s\S]*?)@@(left|center|right)@@VIDEO@@$/,
            );
            if (videoChunk) {
              return videoCardHtml(
                videoChunk[1],
                videoChunk[2],
                normalizeAlign(videoChunk[3]),
                assets,
              );
            }
            return renderTextBlock(t);
          })
          .filter(Boolean)
          .join("\n");
      }

      return renderTextBlock(trimmed);
    })
    .filter(Boolean)
    .join("\n");
}

/** Pull image URLs out of a text body for admin previews. */
export function extractTemplateImageUrls(textBody: string): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const push = (url: string) => {
    const u = url.trim();
    if (!u || seen.has(u)) return;
    seen.add(u);
    urls.push(u);
  };
  for (const match of textBody.matchAll(IMAGE_MD_RE)) {
    push(match[2]);
  }
  for (const line of textBody.split(/\n/)) {
    const t = line.trim();
    if (BARE_IMAGE_LINE_RE.test(t)) push(t);
  }
  return urls;
}
