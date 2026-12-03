/** Markdown image: ![alt](https://...) */
const IMAGE_MD_RE = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;

/** A line that is only a bare https image URL (jpg/png/webp/gif). */
const BARE_IMAGE_LINE_RE =
  /^(https?:\/\/\S+\.(?:png|jpe?g|gif|webp)(?:\?\S*)?)$/i;

const SIZE_TAG_RE =
  /\[\[(lg|md|sm)\]\]([\s\S]*?)\[\[\/\1\]\]/gi;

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

const SIZE_STYLES: Record<string, string> = {
  lg: "font-size:22px;line-height:1.35;font-weight:700;",
  md: "font-size:18px;line-height:1.4;font-weight:600;",
  sm: "font-size:13px;line-height:1.5;font-weight:400;color:#4b5563;",
};

/**
 * Inline formatting after HTML escape:
 * - **bold**
 * - _italic_
 * - [[lg]]…[[/lg]] / [[md]]…[[/md]] / [[sm]]…[[/sm]]
 */
function formatInline(escaped: string): string {
  let out = escaped;
  out = out.replace(SIZE_TAG_RE, (_m, size: string, inner: string) => {
    const style = SIZE_STYLES[size.toLowerCase()] || SIZE_STYLES.md;
    return `<span style="${style}">${inner}</span>`;
  });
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

/**
 * Convert plain-text email body (with optional markdown images + formatting)
 * into email HTML. Blank lines create paragraphs.
 */
export function textToEmailHtml(textBody: string): string {
  const normalized = textBody.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";

  return normalized
    .split(/\n{2,}/)
    .map((para) => {
      const trimmed = para.trim();
      if (!trimmed) return "";

      const mdOnly = trimmed.match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
      if (mdOnly) return imgTag(mdOnly[2], mdOnly[1]);
      if (BARE_IMAGE_LINE_RE.test(trimmed)) return imgTag(trimmed);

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
