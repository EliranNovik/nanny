import { existsSync, readFileSync, readdirSync } from "fs";
import path from "path";
import { supabaseAdmin } from "../../../supabase";

const BUCKET = "engagement-email-assets";
const PREFIX = "footer-v2";

const ASSET_FILES = [
  "apple-logo.png",
  "google-play-logo.png",
  "social-instagram.png",
  "social-x.png",
  "social-facebook.png",
  "social-youtube.png",
  "social-linkedin.png",
  "contact-mail.png",
] as const;

export type EmailFooterAssetKey = (typeof ASSET_FILES)[number];

let cachedUrls: Partial<Record<EmailFooterAssetKey, string>> | null = null;
let ensurePromise: Promise<Partial<Record<EmailFooterAssetKey, string>>> | null =
  null;

function assetDirCandidates(): string[] {
  return [
    // Prefer cwd (usually apps/api when the API process runs)
    path.resolve(process.cwd(), "assets/email-footer"),
    path.resolve(process.cwd(), "apps/api/assets/email-footer"),
    // From compiled dist/.../email or src/.../email → apps/api/assets
    path.resolve(__dirname, "../../../../assets/email-footer"),
    path.resolve(__dirname, "../../../../../assets/email-footer"),
    // Monorepo web public fallback
    path.resolve(process.cwd(), "../web/public/email"),
    path.resolve(process.cwd(), "apps/web/public/email"),
  ];
}

function resolveAssetDir(): string | null {
  for (const dir of assetDirCandidates()) {
    if (!existsSync(dir)) continue;
    const files = readdirSync(dir);
    if (ASSET_FILES.every((f) => files.includes(f))) return dir;
  }
  return null;
}

async function ensureBucket() {
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  if (buckets?.some((b) => b.id === BUCKET || b.name === BUCKET)) return;
  await supabaseAdmin.storage.createBucket(BUCKET, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp", "image/gif"],
  });
}

function publicUrlFor(objectPath: string): string {
  const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(objectPath);
  return data.publicUrl;
}

/**
 * Upload footer icons to public storage once, then reuse absolute HTTPS URLs
 * (works in Gmail/Apple Mail without waiting for a web deploy).
 */
export async function ensureEmailFooterAssetUrls(): Promise<
  Partial<Record<EmailFooterAssetKey, string>>
> {
  if (cachedUrls && ASSET_FILES.every((f) => cachedUrls?.[f])) {
    return cachedUrls;
  }
  if (ensurePromise) return ensurePromise;

  ensurePromise = (async () => {
    const dir = resolveAssetDir();
    const urls: Partial<Record<EmailFooterAssetKey, string>> = {};

    if (!dir) {
      console.warn(
        "[engagement/email] Footer icon assets not found on disk; icons may break in email clients.",
      );
      cachedUrls = urls;
      return urls;
    }

    try {
      await ensureBucket();
    } catch (err) {
      console.warn("[engagement/email] Could not ensure assets bucket:", err);
    }

    for (const file of ASSET_FILES) {
      const objectPath = `${PREFIX}/${file}`;
      const localPath = path.join(dir, file);
      try {
        const buf = readFileSync(localPath);
        const { error } = await supabaseAdmin.storage
          .from(BUCKET)
          .upload(objectPath, buf, {
            contentType: "image/png",
            upsert: true,
            cacheControl: "31536000",
          });
        if (error) {
          console.warn(`[engagement/email] upload ${file}:`, error.message);
        }
        urls[file] = publicUrlFor(objectPath);
      } catch (err) {
        console.warn(`[engagement/email] failed ${file}:`, err);
      }
    }

    cachedUrls = urls;
    return urls;
  })().finally(() => {
    ensurePromise = null;
  });

  return ensurePromise;
}

export function emailFooterAssetUrl(
  urls: Partial<Record<EmailFooterAssetKey, string>>,
  file: EmailFooterAssetKey,
  fallbackOrigin: string,
): string {
  return urls[file] || `${fallbackOrigin}/email/${file}`;
}
