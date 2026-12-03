import { createUnsubscribeToken } from "../unsubscribeToken";
import {
  emailFooterAssetUrl,
  ensureEmailFooterAssetUrls,
  type EmailFooterAssetKey,
} from "./emailFooterAssets";

const FOOTER_MARKER = "<!-- tebnu-email-footer -->";

/** Same destinations as apps/web/src/lib/appStoreLinks.ts */
const IOS_APP_URL = "https://testflight.apple.com/join/PesFrQ2m";
const ANDROID_APP_URL =
  "https://play.google.com/store/apps/details?id=com.tebnu.app";

export function publicSiteOrigin(): string {
  const raw =
    process.env.PUBLIC_WEB_URL?.trim() ||
    process.env.WEB_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    "https://www.tebnu.com";
  const origin = raw.replace(/\/$/, "");
  // Outbound email must never point assets at a local dev server
  if (/localhost|127\.0\.0\.1/i.test(origin)) return "https://www.tebnu.com";
  return origin;
}

export function tebnuLogoAbsoluteUrl(
  assetUrls?: Partial<Record<EmailFooterAssetKey, string>>,
): string {
  if (assetUrls?.["tebnu-mark.png"]) return assetUrls["tebnu-mark.png"]!;
  return `${publicSiteOrigin()}/tebnu-mark.png`;
}

/** Same destinations as apps/web Footer.tsx */
const SOCIAL_LINKS = [
  {
    key: "instagram" as const,
    file: "social-instagram.png" as EmailFooterAssetKey,
    label: "Instagram",
    href: "https://www.instagram.com/tebnu_com/",
  },
  {
    key: "x" as const,
    file: "social-x.png" as EmailFooterAssetKey,
    label: "X",
    href: "https://x.com/tebnu_com",
  },
  {
    key: "facebook" as const,
    file: "social-facebook.png" as EmailFooterAssetKey,
    label: "Facebook",
    href: "https://www.facebook.com/groups/1030872452773051",
  },
  {
    key: "youtube" as const,
    file: "social-youtube.png" as EmailFooterAssetKey,
    label: "YouTube",
    href: "https://www.youtube.com/channel/UCCpk55cUsehbHyp7HVhpXtw/community",
  },
  {
    key: "linkedin" as const,
    file: "social-linkedin.png" as EmailFooterAssetKey,
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/tebnu/about/?viewAsMember=true",
  },
];

function storeButtonHtml(opts: {
  href: string;
  eyebrow: string;
  title: string;
  iconUrl: string;
  iconAlt: string;
}): string {
  return `
<a href="${opts.href}" target="_blank" style="display:inline-block;text-decoration:none;background:#000000;border:1px solid rgba(255,255,255,0.7);border-radius:10px;padding:10px 14px 10px 12px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
    <tr>
      <td style="vertical-align:middle;padding:0 10px 0 0;">
        <img src="${opts.iconUrl}" alt="${opts.iconAlt}" width="22" height="22" style="display:block;width:22px;height:22px;border:0;" />
      </td>
      <td style="vertical-align:middle;padding:0;text-align:left;">
        <span style="display:block;color:#D1D5DB;font-size:10px;font-weight:600;letter-spacing:0.03em;line-height:1.05;text-transform:uppercase;">${opts.eyebrow}</span>
        <span style="display:block;margin-top:2px;color:#FFFFFF;font-size:15px;font-weight:700;letter-spacing:-0.02em;line-height:1.1;">${opts.title}</span>
      </td>
    </tr>
  </table>
</a>`.trim();
}

function socialButtonHtml(opts: {
  href: string;
  label: string;
  iconUrl: string;
}): string {
  return `
<a href="${opts.href}" target="_blank" aria-label="${opts.label}" style="display:inline-block;width:40px;height:40px;border-radius:999px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);text-align:center;text-decoration:none;line-height:40px;">
  <img src="${opts.iconUrl}" alt="${opts.label}" width="18" height="18" style="display:inline-block;width:18px;height:18px;border:0;vertical-align:middle;" />
</a>`.trim();
}

function buildFooterBannerHtml(
  year: number,
  assetUrls: Partial<Record<EmailFooterAssetKey, string>>,
  unsubscribeUrl?: string | null,
): string {
  const origin = publicSiteOrigin();
  const logo = tebnuLogoAbsoluteUrl(assetUrls);
  const appleIcon = emailFooterAssetUrl(
    assetUrls,
    "apple-logo.png",
    origin,
  );
  const playIcon = emailFooterAssetUrl(
    assetUrls,
    "google-play-logo.png",
    origin,
  );
  const appleBtn = storeButtonHtml({
    href: IOS_APP_URL,
    eyebrow: "Download on the",
    title: "App Store",
    iconUrl: appleIcon,
    iconAlt: "Apple",
  });
  const playBtn = storeButtonHtml({
    href: ANDROID_APP_URL,
    eyebrow: "Get it on",
    title: "Google Play",
    iconUrl: playIcon,
    iconAlt: "Google Play",
  });
  const socialCells = SOCIAL_LINKS.map(
    (s, i) => `
                      <td style="padding:0 ${i === SOCIAL_LINKS.length - 1 ? 0 : 6}px 0 0;vertical-align:middle;">
                        ${socialButtonHtml({
                          href: s.href,
                          label: s.label,
                          iconUrl: emailFooterAssetUrl(assetUrls, s.file, origin),
                        })}
                      </td>`,
  ).join("");
  const unsubHref = unsubscribeUrl || `${origin}/unsubscribe`;

  return `
${FOOTER_MARKER}
<table role="presentation" class="tebnu-email-footer" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;border-collapse:collapse;width:100%;max-width:100%;background:#0B1220;">
  <tr>
    <td style="padding:22px 16px 28px;font-family:Inter,Arial,Helvetica,sans-serif;width:100%;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;margin:0 auto;">
        <tr>
          <td style="vertical-align:middle;padding:0 10px 0 0;">
            <a href="${origin}" target="_blank" style="text-decoration:none;">
              <img src="${logo}" alt="Tebnu" width="44" height="44" style="display:block;width:44px;height:44px;border-radius:12px;border:0;" />
            </a>
          </td>
          <td style="vertical-align:middle;padding:0;text-align:left;">
            <a href="${origin}" target="_blank" style="text-decoration:none;color:#F97316;font-size:18px;font-weight:800;letter-spacing:-0.03em;line-height:1.1;">Tebnu</a>
            <div style="margin-top:4px;color:#94A3B8;font-size:12px;line-height:1.45;">
              Give yourself more time.
            </div>
          </td>
        </tr>
      </table>

      <div style="height:1px;background:rgba(255,255,255,0.08);margin:14px 0;"></div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">
        <tr>
          <td align="center" style="padding:0 0 14px;text-align:center;">
            <div style="color:#94A3B8;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin:0 0 10px;text-align:center;">Download the app</div>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;margin:0 auto;">
              <tr>
                <td style="padding:0 5px;vertical-align:middle;text-align:center;">${appleBtn}</td>
                <td style="padding:0 5px;vertical-align:middle;text-align:center;">${playBtn}</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:0 0 14px;text-align:center;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;margin:0 auto;">
              <tr>
${socialCells}
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:0 0 8px;color:#CBD5E1;font-size:13px;line-height:1.5;text-align:center;">
            <a href="${origin}" style="color:#F8FAFC;text-decoration:none;font-weight:600;">www.tebnu.com</a>
            &nbsp;·&nbsp;
            <a href="mailto:info@tebnu.com" style="color:#F8FAFC;text-decoration:none;font-weight:600;">info@tebnu.com</a>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:0 0 10px;color:#94A3B8;font-size:12px;line-height:1.55;text-align:center;">
            <a href="${origin}/about" style="color:#94A3B8;text-decoration:none;">About</a>
            &nbsp;·&nbsp;
            <a href="${origin}/contact" style="color:#94A3B8;text-decoration:none;">Contact</a>
            &nbsp;·&nbsp;
            <a href="${origin}/privacy" style="color:#94A3B8;text-decoration:none;">Privacy</a>
            &nbsp;·&nbsp;
            <a href="${origin}/terms" style="color:#94A3B8;text-decoration:none;">Terms</a>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:0 0 8px;text-align:center;">
            <a href="${unsubHref}" target="_blank" style="display:inline-block;color:#94A3B8;font-size:12px;font-weight:600;text-decoration:none;">
              Unsubscribe
            </a>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:0;color:#64748B;font-size:11px;line-height:1.5;text-align:center;">
            &copy; ${year} Tebnu. All rights reserved.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`.trim();
}

function buildWelcomeCtaHtml(
  assetUrls: Partial<Record<EmailFooterAssetKey, string>> = {},
): string {
  const origin = publicSiteOrigin();
  const mailIcon = emailFooterAssetUrl(assetUrls, "contact-mail.png", origin);
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px;border-collapse:collapse;width:100%;">
  <tr>
    <td align="center" style="padding:0;text-align:center;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;margin:0 auto;">
        <tr>
          <td style="padding:0 5px 8px;text-align:center;vertical-align:middle;">
            <a href="${origin}" target="_blank" data-tebnu-cta="explore" style="display:inline-block;background:#F97316;color:#FFFFFF;font-family:Inter,Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;letter-spacing:-0.01em;text-decoration:none;border-radius:999px;padding:12px 24px;line-height:1.2;">
              Explore Tebnu
            </a>
          </td>
          <td style="padding:0 5px 8px;text-align:center;vertical-align:middle;">
            <a href="${origin}/contact" target="_blank" data-tebnu-cta="contact" style="display:inline-block;background:#FFFFFF;color:#0F172A;font-family:Inter,Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;letter-spacing:-0.01em;text-decoration:none;border-radius:999px;padding:10px 22px;line-height:1.2;border:1px solid #E2E8F0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td style="vertical-align:middle;padding:0 8px 0 0;">
                    <img src="${mailIcon}" alt="Contact" width="18" height="18" style="display:block;width:18px;height:18px;border:0;outline:none;" />
                  </td>
                  <td style="vertical-align:middle;padding:0;color:#0F172A;font-size:15px;font-weight:700;">
                    Contact
                  </td>
                </tr>
              </table>
            </a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`.trim();
}

export type WrapEngagementEmailOptions = {
  /** Adds Explore Tebnu + Contact CTAs above the footer (welcome emails). */
  includeExploreCta?: boolean;
  /** Personalized one-click unsubscribe URL for this recipient. */
  unsubscribeUrl?: string | null;
};

/**
 * Wrap engagement email body HTML with a Tebnu footer banner (idempotent).
 * Full-width fluid layout for mobile mail clients; footer bleeds edge-to-edge.
 */
export async function wrapEngagementEmailHtml(
  bodyHtml: string,
  opts: WrapEngagementEmailOptions = {},
): Promise<string> {
  const body = (bodyHtml || "").trim();
  if (!body) return body;
  if (body.includes(FOOTER_MARKER) || body.includes("tebnu-email-footer")) {
    return body;
  }

  const year = new Date().getFullYear();
  const assetUrls = await ensureEmailFooterAssetUrls();
  const footer = buildFooterBannerHtml(year, assetUrls, opts.unsubscribeUrl);
  const alreadyHasWelcomeCta =
    body.includes('data-tebnu-cta="explore"') ||
    body.includes('data-tebnu-cta="contact"');
  const welcomeCta =
    opts.includeExploreCta && !alreadyHasWelcomeCta
      ? buildWelcomeCtaHtml(assetUrls)
      : "";

  // Fluid 100% width — body padded; footer full-bleed to the bottom edge.
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>Tebnu</title>
  <style type="text/css">
    html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; height: 100% !important; }
    body { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; background: #0B1220; }
    table, td { border-collapse: collapse !important; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    /* Do NOT force height:auto — it collapses fixed Shorts posters in Gmail */
    img { border: 0; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    a { text-decoration: none; }
    .email-shell, .email-body, .tebnu-email-footer { width: 100% !important; max-width: 100% !important; }
    @media only screen and (max-width: 620px) {
      .email-pad { padding: 12px 12px 16px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;width:100%;background:#0B1220;">
  <table role="presentation" class="email-shell" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;max-width:100%;margin:0;padding:0;">
    <tr>
      <td align="left" style="padding:0;width:100%;background:#FFFFFF;">
        <table role="presentation" class="email-body" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;max-width:100%;background:#FFFFFF;">
          <tr>
            <td class="email-pad" style="padding:16px 16px 8px;font-family:Inter,Arial,Helvetica,sans-serif;color:#111827;font-size:16px;line-height:1.55;width:100%;">
              ${body}
              ${welcomeCta}
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td align="left" style="padding:0;width:100%;background:#0B1220;">
        ${footer}
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

/** Plain-text counterpart for multipart emails. */
export function appendEngagementEmailTextFooter(
  textBody: string | null | undefined,
  unsubscribeUrl?: string | null,
): string | undefined {
  if (!textBody?.trim()) return textBody ?? undefined;
  if (textBody.includes("--- Tebnu ---")) return textBody;
  const origin = publicSiteOrigin();
  const year = new Date().getFullYear();
  const socialLines = SOCIAL_LINKS.map((s) => `${s.label}: ${s.href}`).join("\n");
  const unsub = unsubscribeUrl || `${origin}/unsubscribe`;
  return `${textBody.trim()}

---
Tebnu
Give yourself more time.
App Store: ${IOS_APP_URL}
Google Play: ${ANDROID_APP_URL}
${socialLines}
${origin}
info@tebnu.com
About: ${origin}/about · Contact: ${origin}/contact
Unsubscribe: ${unsub}
© ${year} Tebnu. All rights reserved.`;
}

export function buildRecipientUnsubscribeUrl(
  userId: string,
  email: string,
): string {
  const token = createUnsubscribeToken(userId, email);
  return `${publicSiteOrigin()}/unsubscribe?token=${encodeURIComponent(token)}`;
}
