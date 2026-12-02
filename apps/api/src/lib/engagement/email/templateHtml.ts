/** Markdown image: ![alt](https://...) */
const IMAGE_MD_RE = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;

/** A line that is only a bare https image URL (jpg/png/webp/gif). */
const BARE_IMAGE_LINE_RE =
  /^(https?:\/\/\S+\.(?:png|jpe?g|gif|webp)(?:\?\S*)?)$/i;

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

/**
 * Convert plain-text email body (with optional markdown images) into email HTML.
 * Blank lines create paragraphs. `![alt](url)` and bare image-URL lines become <img>.
 */
export function textToEmailHtml(textBody: string): string {
  const normalized = textBody.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";

  return normalized
    .split(/\n{2,}/)
    .map((para) => {
      const trimmed = para.trim();
      if (!trimmed) return "";

      // Whole paragraph is a single markdown image or bare image URL
      const mdOnly = trimmed.match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
      if (mdOnly) return imgTag(mdOnly[2], mdOnly[1]);
      if (BARE_IMAGE_LINE_RE.test(trimmed)) return imgTag(trimmed);

      const withImages = trimmed.replace(IMAGE_MD_RE, (_m, alt: string, src: string) =>
        imgTag(src, alt),
      );

      // Escape remaining text while preserving inserted <img> tags
      const parts = withImages.split(/(<img\b[^>]*>)/i);
      const html = parts
        .map((part) => {
          if (/^<img\b/i.test(part)) return part;
          return escapeHtml(part).replace(/\n/g, "<br/>");
        })
        .join("");

      return `<p style="margin:0 0 12px;line-height:1.55;color:#111827;font-family:Inter,Arial,sans-serif;">${html}</p>`;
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
