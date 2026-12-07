import sharp from "sharp";
import {
  publicProfileMediaObjectUrl,
  PUBLIC_PROFILE_MEDIA_BUCKET,
} from "./shareOgCommon";
import { supabaseAdmin } from "../supabase";

const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const TARGET_EDGE = 1200;
const TARGET_JPEG_BYTES = 280_000;

export async function loadPublicProfileMediaBuffer(
  storagePath: string,
): Promise<Buffer | null> {
  const trimmed = storagePath.trim();
  if (!trimmed) return null;

  try {
    const { data, error } = await supabaseAdmin.storage
      .from(PUBLIC_PROFILE_MEDIA_BUCKET)
      .download(trimmed);
    if (!error && data) {
      const buf = Buffer.from(await data.arrayBuffer());
      if (buf.length > 80 && buf.length <= MAX_SOURCE_BYTES) return buf;
    }
  } catch {
    // Fall through to the public object URL.
  }

  try {
    const url = publicProfileMediaObjectUrl(trimmed);
    const res = await fetch(url, {
      headers: { Accept: "image/*,*/*;q=0.8" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const ab = await res.arrayBuffer();
    if (ab.byteLength < 80 || ab.byteLength > MAX_SOURCE_BYTES) return null;
    return Buffer.from(ab);
  } catch {
    return null;
  }
}

export async function toShareOgJpeg(
  source: Buffer,
): Promise<{ jpeg: Buffer; width: number; height: number } | null> {
  try {
    const rotated = sharp(source, { failOn: "none" }).rotate();
    const meta = await rotated.metadata();
    const srcW = meta.width || TARGET_EDGE;
    const srcH = meta.height || TARGET_EDGE;
    const width = Math.min(TARGET_EDGE, srcW);
    const height = Math.max(1, Math.round((srcH / srcW) * width));

    let quality = 72;
    let jpeg = await rotated
      .clone()
      .resize({ width, height, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();

    while (jpeg.length > TARGET_JPEG_BYTES && quality > 42) {
      quality -= 10;
      jpeg = await sharp(source, { failOn: "none" })
        .rotate()
        .resize({ width, height, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality, mozjpeg: true })
        .toBuffer();
    }

    if (jpeg.length < 80) return null;
    const out = await sharp(jpeg).metadata();
    return {
      jpeg,
      width: out.width || width,
      height: out.height || height,
    };
  } catch {
    return null;
  }
}
