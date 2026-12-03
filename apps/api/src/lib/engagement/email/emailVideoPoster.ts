/**
 * Gmail cannot show video or CSS overlays. We:
 * 1) store a clean frame as `{video}.frame.jpg` (editor preview)
 * 2) compose a Shorts-style card PNG (play + scrim + logo + title) for email
 */
import { createHash } from "crypto";
import { spawn } from "child_process";
import { existsSync, readFileSync } from "fs";
import { mkdtemp, readFile, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";
import ffmpegPath from "ffmpeg-static";
import sharp from "sharp";
import { supabaseAdmin } from "../../../supabase";

const BUCKET = "engagement-email-assets";
const FILE_VIDEO_RE = /\.(mp4|webm|mov)(\?|$)/i;

export function emailVideoFrameUrl(videoUrl: string): string | null {
  const trimmed = videoUrl.trim();
  if (!FILE_VIDEO_RE.test(trimmed)) return null;
  try {
    const u = new URL(trimmed);
    u.search = "";
    u.hash = "";
    return `${u.toString()}.frame.jpg`;
  } catch {
    return `${trimmed.split("?")[0].split("#")[0]}.frame.jpg`;
  }
}

/** @deprecated alias — prefer emailVideoFrameUrl */
export function emailVideoPosterUrl(videoUrl: string): string | null {
  // Prefer new frame companion; fall back to legacy `.jpg` for older uploads
  const frame = emailVideoFrameUrl(videoUrl);
  if (!frame) return null;
  return frame;
}

function storagePathFromPublicUrl(url: string): string | null {
  try {
    const pathname = decodeURIComponent(new URL(url).pathname);
    const marker = `/object/public/${BUCKET}/`;
    const idx = pathname.indexOf(marker);
    if (idx === -1) return null;
    return pathname.slice(idx + marker.length) || null;
  } catch {
    return null;
  }
}

function publicUrlFor(objectPath: string): string {
  const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(objectPath);
  return data.publicUrl;
}

async function objectExists(objectPath: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .download(objectPath);
  if (error || !data) return false;
  const buf = Buffer.from(await data.arrayBuffer());
  return buf.length > 80;
}

function extractFrameJpeg(video: Buffer): Promise<Buffer> {
  const bin = ffmpegPath;
  if (!bin) return Promise.reject(new Error("ffmpeg is not available"));

  return new Promise((resolve, reject) => {
    mkdtemp(path.join(os.tmpdir(), "email-video-poster-"))
      .then(async (dir) => {
        const input = path.join(dir, "clip.mp4");
        const output = path.join(dir, "frame.jpg");
        const cleanup = () =>
          rm(dir, { recursive: true, force: true }).catch(() => undefined);
        try {
          await writeFile(input, video);
          const proc = spawn(bin, [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            "0.5",
            "-i",
            input,
            "-frames:v",
            "1",
            "-q:v",
            "3",
            output,
          ]);
          const errors: Buffer[] = [];
          const timer = setTimeout(() => proc.kill("SIGKILL"), 25_000);
          proc.stderr.on("data", (chunk) => errors.push(chunk));
          proc.on("error", (err) => {
            clearTimeout(timer);
            cleanup().finally(() => reject(err));
          });
          proc.on("close", (code) => {
            clearTimeout(timer);
            readFile(output)
              .then((jpeg) => {
                cleanup().finally(() => {
                  if (code === 0 && jpeg.length > 80) resolve(jpeg);
                  else {
                    reject(
                      new Error(
                        `ffmpeg ${code}: ${Buffer.concat(errors)
                          .toString("utf8")
                          .slice(0, 180)}`,
                      ),
                    );
                  }
                });
              })
              .catch((err) => cleanup().finally(() => reject(err)));
          });
        } catch (err) {
          cleanup().finally(() => reject(err));
        }
      })
      .catch(reject);
  });
}

async function uploadObject(
  objectPath: string,
  body: Buffer,
  contentType: string,
): Promise<string> {
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(objectPath, body, {
    contentType,
    upsert: true,
    cacheControl: "31536000",
  });
  if (error) throw error;
  return publicUrlFor(objectPath);
}

/** Clean frame JPEG — keeps the video's native aspect (no 2:3 zoom crop). */
async function normalizeFrameJpeg(
  frame: Buffer,
  maxEdge = 1280,
): Promise<Buffer> {
  const img = sharp(frame, { failOn: "none" }).rotate();
  const meta = await img.metadata();
  const w = meta.width || maxEdge;
  const h = meta.height || maxEdge;
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return img
    .resize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), {
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 84 })
    .toBuffer();
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function truncateTitle(title: string, max = 42): string {
  const t = title.trim() || "Watch video";
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1).trimEnd()}…`;
}

function resolveLocalMarkPng(): Buffer | null {
  const candidates = [
    path.resolve(process.cwd(), "assets/email-footer/tebnu-mark.png"),
    path.resolve(process.cwd(), "apps/api/assets/email-footer/tebnu-mark.png"),
    path.resolve(__dirname, "../../../../assets/email-footer/tebnu-mark.png"),
    path.resolve(__dirname, "../../../../../assets/email-footer/tebnu-mark.png"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return readFileSync(p);
  }
  return null;
}

async function loadLogoPng(logoUrl?: string | null): Promise<Buffer | null> {
  const local = resolveLocalMarkPng();
  if (local) return local;
  if (!logoUrl) return null;
  try {
    const res = await fetch(logoUrl);
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export type ComposedShortsCard = {
  buffer: Buffer;
  width: number;
  height: number;
};

/**
 * Compose admin-style Shorts card: rounded frame, glass play, bottom scrim,
 * logo + Tebnu + title overlaid on the video (Gmail-safe single image).
 * Box matches the frame's native aspect — no forced 2:3 zoom crop.
 */
export async function composeShortsCardPng(
  frame: Buffer,
  opts: {
    title: string;
    logoUrl?: string | null;
    /** Max pixel width (retina). Height follows the frame aspect. */
    maxWidth?: number;
    maxHeight?: number;
    /** @deprecated ignored — aspect comes from the frame */
    width?: number;
    /** @deprecated ignored — aspect comes from the frame */
    height?: number;
  },
): Promise<ComposedShortsCard> {
  const maxWidth = opts.maxWidth ?? opts.width ?? 560;
  const maxHeight = opts.maxHeight ?? opts.height ?? 960;

  const fitted = await sharp(frame, { failOn: "none" })
    .rotate()
    .resize(maxWidth, maxHeight, {
      fit: "inside",
      withoutEnlargement: false,
    })
    .png()
    .toBuffer();
  const fittedMeta = await sharp(fitted).metadata();
  const width = Math.max(1, fittedMeta.width || maxWidth);
  const height = Math.max(1, fittedMeta.height || Math.round(maxWidth * 1.5));

  const radius = Math.round(Math.min(width, height) * 0.1);
  const title = truncateTitle(opts.title);
  const playCy = Math.round(height * 0.46);
  const playR = Math.round(Math.min(width, height) * 0.155);
  const logoSize = Math.round(Math.min(width, height) * 0.145);
  const pad = Math.round(Math.min(width, height) * 0.055);

  const logoRaw = await loadLogoPng(opts.logoUrl);
  const logoPng = logoRaw
    ? await sharp(logoRaw)
        .resize(logoSize, logoSize, { fit: "cover" })
        .png()
        .toBuffer()
    : null;

  const chromeSvg = Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#000" stop-opacity="0"/>
          <stop offset="45%" stop-color="#000" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#000" stop-opacity="0.78"/>
        </linearGradient>
        <linearGradient id="playBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#18181b" stop-opacity="0.55"/>
          <stop offset="55%" stop-color="#0B1220" stop-opacity="0.62"/>
          <stop offset="100%" stop-color="#090e1a" stop-opacity="0.72"/>
        </linearGradient>
        <linearGradient id="brand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fb923c"/>
          <stop offset="42%" stop-color="#f97316"/>
          <stop offset="100%" stop-color="#ea580c"/>
        </linearGradient>
      </defs>
      <rect x="0" y="${Math.round(height * 0.55)}" width="${width}" height="${Math.round(height * 0.45)}" fill="url(#scrim)"/>
      <circle cx="${width / 2}" cy="${playCy}" r="${playR}" fill="url(#playBg)" stroke="rgba(255,255,255,0.28)" stroke-width="${Math.max(2, Math.round(width * 0.008))}"/>
      <polygon points="${width / 2 - playR * 0.22},${playCy - playR * 0.38} ${width / 2 - playR * 0.22},${playCy + playR * 0.38} ${width / 2 + playR * 0.42},${playCy}" fill="#ffffff"/>
      <text x="${pad + (logoPng ? logoSize + Math.round(width * 0.035) : 0)}" y="${height - pad - Math.round(Math.min(width, height) * 0.07)}"
        font-family="Arial, Helvetica, sans-serif" font-size="${Math.round(Math.min(width, height) * 0.052)}" font-weight="800"
        fill="url(#brand)">${escapeXml("Tebnu")}</text>
      <text x="${pad + (logoPng ? logoSize + Math.round(width * 0.035) : 0)}" y="${height - pad - Math.round(Math.min(width, height) * 0.018)}"
        font-family="Arial, Helvetica, sans-serif" font-size="${Math.round(Math.min(width, height) * 0.052)}" font-weight="700"
        fill="#ffffff">${escapeXml(title)}</text>
    </svg>`,
  );

  const layers: Array<{ input: Buffer; top?: number; left?: number }> = [
    { input: chromeSvg, top: 0, left: 0 },
  ];
  if (logoPng) {
    layers.push({
      input: logoPng,
      left: pad,
      top: height - pad - logoSize,
    });
  }

  const composed = await sharp(fitted).composite(layers).png().toBuffer();

  const roundMask = Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${width}" height="${height}" rx="${radius}" ry="${radius}" fill="#fff"/>
    </svg>`,
  );

  const buffer = await sharp(composed)
    .composite([{ input: roundMask, blend: "dest-in" }])
    .png()
    .toBuffer();

  return { buffer, width, height };
}

async function downloadVideoBuffer(videoPath: string): Promise<Buffer | null> {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(videoPath);
  if (error || !data) return null;
  return Buffer.from(await data.arrayBuffer());
}

async function loadFrameBuffer(videoUrl: string, videoPath: string | null): Promise<Buffer | null> {
  if (videoPath) {
    const framePath = `${videoPath}.frame.jpg`;
    if (await objectExists(framePath)) {
      const { data } = await supabaseAdmin.storage.from(BUCKET).download(framePath);
      if (data) return Buffer.from(await data.arrayBuffer());
    }
    // Legacy companion from first poster pass
    const legacyPath = `${videoPath}.jpg`;
    if (await objectExists(legacyPath)) {
      const { data } = await supabaseAdmin.storage.from(BUCKET).download(legacyPath);
      if (data) return Buffer.from(await data.arrayBuffer());
    }
    const videoBuf = await downloadVideoBuffer(videoPath);
    if (!videoBuf) return null;
    const raw = await extractFrameJpeg(videoBuf);
    const frame = await normalizeFrameJpeg(raw);
    await uploadObject(framePath, frame, "image/jpeg");
    return frame;
  }
  return null;
}

/** Create/upload a clean frame JPEG next to the video. */
export async function createEmailVideoPosterFromBuffer(
  videoBuffer: Buffer,
  videoObjectPath: string,
): Promise<string | null> {
  try {
    const raw = await extractFrameJpeg(videoBuffer);
    const jpeg = await normalizeFrameJpeg(raw);
    const framePath = `${videoObjectPath}.frame.jpg`;
    const url = await uploadObject(framePath, jpeg, "image/jpeg");
    // Keep legacy `.jpg` in sync so older email HTML still finds a still
    await uploadObject(`${videoObjectPath}.jpg`, jpeg, "image/jpeg").catch(() => null);
    return url;
  } catch (err) {
    console.warn("[engagement/email] video poster failed:", err);
    return null;
  }
}

export async function ensureEmailVideoPoster(
  videoUrl: string,
): Promise<string | null> {
  if (!FILE_VIDEO_RE.test(videoUrl)) return null;
  const videoPath = storagePathFromPublicUrl(videoUrl);
  if (!videoPath) return null;

  const framePath = `${videoPath}.frame.jpg`;
  if (await objectExists(framePath)) return publicUrlFor(framePath);

  const legacyPath = `${videoPath}.jpg`;
  if (await objectExists(legacyPath)) return publicUrlFor(legacyPath);

  try {
    const videoBuf = await downloadVideoBuffer(videoPath);
    if (!videoBuf) return null;
    return await createEmailVideoPosterFromBuffer(videoBuf, videoPath);
  } catch (err) {
    console.warn("[engagement/email] ensure poster failed:", err);
    return null;
  }
}

export type EmailVideoCardAsset = {
  url: string;
  width: number;
  height: number;
};

/**
 * Build Gmail-safe Shorts card images (rounded + play + logo/title on video).
 * Map key is `${url}\\n${label}`. Cards keep each video's native aspect.
 */
export async function resolveEmailVideoCardImages(
  items: Array<{ url: string; label: string }>,
  opts: {
    logoUrl: string;
    maxWidth?: number;
    maxHeight?: number;
    /** @deprecated use maxWidth */
    width?: number;
    /** @deprecated use maxHeight */
    height?: number;
  },
): Promise<Map<string, EmailVideoCardAsset>> {
  const map = new Map<string, EmailVideoCardAsset>();
  const maxWidth = opts.maxWidth ?? opts.width ?? 560;
  const maxHeight = opts.maxHeight ?? opts.height ?? 960;

  const unique = new Map<string, { url: string; label: string }>();
  for (const item of items) {
    const url = item.url.trim();
    const label = (item.label || "Watch video").trim() || "Watch video";
    if (!url) continue;
    unique.set(`${url}\n${label}`, { url, label });
  }

  await Promise.all(
    [...unique.values()].map(async ({ url, label }) => {
      const key = `${url}\n${label}`;
      // YouTube: leave to template (hqdefault); no composed card required
      if (!FILE_VIDEO_RE.test(url)) return;

      const videoPath = storagePathFromPublicUrl(url);
      const titleHash = createHash("sha1")
        .update(`${label}|fit-v2|${maxWidth}x${maxHeight}`)
        .digest("hex")
        .slice(0, 10);
      const cardPath = videoPath
        ? `${videoPath}.card-fit-v2-${titleHash}.png`
        : null;

      try {
        if (cardPath && (await objectExists(cardPath))) {
          const { data } = await supabaseAdmin.storage
            .from(BUCKET)
            .download(cardPath);
          if (data) {
            const buf = Buffer.from(await data.arrayBuffer());
            const meta = await sharp(buf).metadata();
            map.set(key, {
              url: publicUrlFor(cardPath),
              width: meta.width || maxWidth,
              height: meta.height || Math.round(maxWidth * 1.5),
            });
            return;
          }
        }

        // Prefer a fresh frame from the video so legacy 2:3 cropped
        // companions don't keep zooming the email card.
        let frame: Buffer | null = null;
        if (videoPath) {
          const videoBuf = await downloadVideoBuffer(videoPath);
          if (videoBuf) {
            const raw = await extractFrameJpeg(videoBuf);
            frame = await normalizeFrameJpeg(raw);
            const framePath = `${videoPath}.frame.jpg`;
            await uploadObject(framePath, frame, "image/jpeg").catch(() => null);
            await uploadObject(`${videoPath}.jpg`, frame, "image/jpeg").catch(
              () => null,
            );
          }
        }
        if (!frame) frame = await loadFrameBuffer(url, videoPath);
        if (!frame) return;

        const card = await composeShortsCardPng(frame, {
          title: label,
          logoUrl: opts.logoUrl,
          maxWidth,
          maxHeight,
        });

        if (cardPath) {
          const published = await uploadObject(cardPath, card.buffer, "image/png");
          map.set(key, {
            url: published,
            width: card.width,
            height: card.height,
          });
        }
      } catch (err) {
        console.warn("[engagement/email] card compose failed:", err);
      }
    }),
  );

  return map;
}

/** Resolve clean frame posters for many video URLs (editor / fallback). */
export async function resolveEmailVideoPosters(
  videoUrls: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(videoUrls.map((u) => u.trim()).filter(Boolean))];
  await Promise.all(
    unique.map(async (url) => {
      const poster = await ensureEmailVideoPoster(url);
      if (poster) map.set(url, poster);
    }),
  );
  return map;
}
