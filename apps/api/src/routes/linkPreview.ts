import { Router, type Request, type Response } from "express";
import { z } from "zod";
import {
  assertSafeHttpUrl,
  fetchLinkPreview,
  isSettledLinkPreview,
  type PreviewPayload,
} from "../lib/linkPreviewFetcher";
import { fetchRemoteImageSafe } from "../lib/fetchRemoteImage";
import {
  createLinkPreviewImageToken,
  parseLinkPreviewImageToken,
} from "../lib/linkPreviewImageToken";
import { supabaseAdmin } from "../supabase";

export const linkPreviewRouter = Router();

/** Public (token-gated) thumbnail proxy — <img> cannot send Authorization. */
export async function handleLinkPreviewImageGet(
  req: Request,
  res: Response,
): Promise<void> {
  const token =
    typeof req.query.token === "string" ? req.query.token.trim() : "";
  if (!token) {
    res.status(400).json({ error: "Missing token" });
    return;
  }

  const resolved = parseLinkPreviewImageToken(token);
  if (!resolved) {
    res.status(403).json({ error: "Invalid or expired token" });
    return;
  }

  try {
    const img = await fetchRemoteImageSafe(resolved.url);
    if (!img) {
      res.status(404).end();
      return;
    }
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.type(img.contentType);
    res.send(img.buffer);
  } catch {
    res.status(502).end();
  }
}

function withImageToken<T extends { image: string | null }>(preview: T) {
  let direct = false;
  if (preview.image) {
    try {
      const host = new URL(preview.image).hostname.replace(/^www\./, "");
      direct =
        host === "i.ytimg.com" ||
        host.endsWith(".ytimg.com") ||
        host === "tebnu.com" ||
        host.endsWith(".tebnu.com");
    } catch {
      direct = false;
    }
  }
  const imageToken =
    preview.image && !direct ? createLinkPreviewImageToken(preview.image) : null;
  return { ...preview, imageToken };
}

let missingPreviewTableLogged = false;

function previewTableMissing(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /link_previews/i.test(error.message || "")
  );
}

async function readStoredLinkPreview(url: string): Promise<PreviewPayload | null> {
  const { data, error } = await supabaseAdmin
    .from("link_previews")
    .select("url, title, description, image, site_name")
    .eq("url", url)
    .maybeSingle();
  if (error) {
    if (previewTableMissing(error) && !missingPreviewTableLogged) {
      missingPreviewTableLogged = true;
      console.warn(
        "[link-preview] link_previews is missing. Run db/sql/184_link_previews.sql.",
      );
    }
    return null;
  }
  if (!data) return null;
  const preview: PreviewPayload = {
    url: data.url,
    title: data.title,
    description: data.description,
    image: data.image,
    siteName: data.site_name,
  };
  return isSettledLinkPreview(preview) ? preview : null;
}

async function storeLinkPreview(url: string, preview: PreviewPayload) {
  if (!isSettledLinkPreview(preview)) return;
  const { error } = await supabaseAdmin.from("link_previews").upsert({
    url,
    title: preview.title,
    description: preview.description,
    image: preview.image,
    site_name: preview.siteName,
    updated_at: new Date().toISOString(),
  });
  if (!error) return;
  if (previewTableMissing(error)) {
    if (!missingPreviewTableLogged) {
      missingPreviewTableLogged = true;
      console.warn(
        "[link-preview] link_previews is missing. Run db/sql/184_link_previews.sql.",
      );
    }
    return;
  }
  console.warn("[link-preview] store failed", error.message);
}

linkPreviewRouter.post("/", async (req: Request, res: Response) => {
  const parsed = z
    .object({
      url: z.string().trim().min(1).max(2048),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ ok: false, error: "Invalid request body" });
    return;
  }

  let normalized: string;
  try {
    normalized = assertSafeHttpUrl(parsed.data.url).href.split("#")[0];
  } catch (e: any) {
    res.status(400).json({ ok: false, error: e?.message || "Invalid URL" });
    return;
  }

  try {
    const stored = await readStoredLinkPreview(normalized);
    if (stored) {
      res.json({ ok: true, ...withImageToken(stored) });
      return;
    }
    const preview = await fetchLinkPreview(normalized);
    if (isSettledLinkPreview(preview)) {
      void storeLinkPreview(normalized, preview);
    }
    res.json({ ok: true, ...withImageToken(preview) });
  } catch (e: any) {
    try {
      const u = new URL(normalized);
      const host = u.hostname.replace(/^www\./, "");
      res.json({
        ok: false,
        url: normalized,
        title: host,
        description: null,
        image: null,
        imageToken: null,
        siteName: host,
        error: e?.message || "Preview unavailable",
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: e?.message || "Preview failed",
      });
    }
  }
});
