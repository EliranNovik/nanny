import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, useParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AdminPageSkeleton } from "@/components/admin/AdminPageSkeleton";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { cn } from "@/lib/utils";
import { Check, ImagePlus, Loader2, Mail, Pencil, Sparkles, X } from "lucide-react";
import { TemplateTestSend } from "@/pages/admin/engagement/TemplateTestSend";
import {
  ANDROID_PLAY_STORE_URL,
  IOS_TESTFLIGHT_URL,
} from "@/lib/appStoreLinks";

const IMAGE_MD_RE = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;
const BARE_IMAGE_LINE_RE =
  /^(https?:\/\/\S+\.(?:png|jpe?g|gif|webp)(?:\?\S*)?)$/i;

type JourneyDetail = {
  journey: {
    id: string;
    key: string;
    name: string;
    status: string;
    description: string | null;
    duration_days: number;
  };
  versions: Array<{
    id: string;
    version: number;
    status: string;
    config: unknown;
    published_at: string | null;
  }>;
  steps: Array<{
    id: string;
    version_id: string;
    day_offset: number;
    key: string;
    name: string;
    conditions: Record<string, unknown> | null;
    actions: Array<Record<string, unknown>> | null;
  }>;
};

type CommType = {
  id: string;
  name: string;
  description: string | null;
  purpose: string;
  priority: number;
  consent_class: string;
  email_templates?: Array<{
    id: string;
    locale: string;
    status: string;
    version: number;
    subject: string | null;
    html_body: string | null;
    text_body: string | null;
  }>;
};

function humanizeCondition(key: string, value: unknown): string | null {
  if (key === "select_by" && value === "intent") {
    return "Chooses welcome email by user intent";
  }
  if (key === "skip_if_activated" && value) {
    return "Skipped if user already activated";
  }
  if (key === "skip_if_connected" && value) {
    return "Skipped if user already connected";
  }
  if (key === "skip_if_highly_engaged" && value) {
    return "Skipped for highly engaged users";
  }
  if (key === "skip_if_currently_active" && value) {
    return "Skipped if user is currently active";
  }
  return null;
}

function stripHtml(html: string): string {
  return html
    .replace(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi, (_m, src: string) => {
      return `\n![image](${src})\n`;
    })
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function extractBodyImages(text: string): Array<{ alt: string; url: string }> {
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

function TebnuEmailFooterBanner() {
  const year = new Date().getFullYear();
  return (
    <div className="mt-5 overflow-hidden rounded-2xl bg-[#0B1220] px-4 py-4 text-left text-white">
      <div className="flex items-start gap-3">
        <img
          src={BRAND_LOGO_SRC}
          alt="Tebnu"
          className="h-12 w-12 shrink-0 rounded-xl object-cover"
        />
        <div className="min-w-0">
          <div className="text-lg font-extrabold tracking-tight text-orange-500">
            Tebnu
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
            A community marketplace for finding and offering local help.
          </p>
        </div>
      </div>
      <div className="my-3 h-px bg-white/10" />
      <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-400">
        <div>
          <span className="font-semibold text-slate-100">www.tebnu.com</span>
          {" · "}
          <span className="font-semibold text-slate-100">info@tebnu.com</span>
        </div>
        <div>About · Contact · Privacy · Terms</div>
        <div className="flex flex-wrap gap-2 pt-1">
          {(
            [
              {
                href: "https://www.instagram.com/tebnu_com/",
                label: "Instagram",
                icon: "/email/social-instagram.png",
              },
              {
                href: "https://x.com/tebnu_com",
                label: "X",
                icon: "/email/social-x.png",
              },
              {
                href: "https://www.facebook.com/groups/1030872452773051",
                label: "Facebook",
                icon: "/email/social-facebook.png",
              },
              {
                href: "https://www.youtube.com/channel/UCCpk55cUsehbHyp7HVhpXtw/community",
                label: "YouTube",
                icon: "/email/social-youtube.png",
              },
              {
                href: "https://www.linkedin.com/company/tebnu/about/?viewAsMember=true",
                label: "LinkedIn",
                icon: "/email/social-linkedin.png",
              },
            ] as const
          ).map((s) => (
            <a
              key={s.label}
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={s.label}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5"
            >
              <img src={s.icon} alt="" className="h-4 w-4 object-contain" />
            </a>
          ))}
        </div>
        <div className="pt-2 text-center">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
            Download the app
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <a
              href={IOS_TESTFLIGHT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/70 bg-black px-2 py-1.5 no-underline"
            >
              <img
                src="/email/apple-logo.png"
                alt=""
                className="h-4 w-4 object-contain"
              />
              <span className="leading-none text-left">
                <span className="block text-[8px] font-semibold uppercase tracking-wide text-zinc-300">
                  Download on the
                </span>
                <span className="mt-0.5 block text-[12px] font-bold tracking-tight text-white">
                  App Store
                </span>
              </span>
            </a>
            <a
              href={ANDROID_PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/70 bg-black px-2 py-1.5 no-underline"
            >
              <img
                src="/email/google-play-logo.png"
                alt=""
                className="h-4 w-4 object-contain"
              />
              <span className="leading-none text-left">
                <span className="block text-[8px] font-semibold uppercase tracking-wide text-zinc-300">
                  Get it on
                </span>
                <span className="mt-0.5 block text-[12px] font-bold tracking-tight text-white">
                  Google Play
                </span>
              </span>
            </a>
          </div>
        </div>
        <div className="pt-1 text-slate-500">
          © {year} Tebnu. All rights reserved.
        </div>
      </div>
    </div>
  );
}

function EmailBodyPreview({ text, maxChars = 520 }: { text: string; maxChars?: number }) {
  const blocks = useMemo(() => {
    const trimmed = text.trim();
    if (!trimmed) return [];
    return trimmed.split(/\n{2,}/).flatMap((para, paraIdx) => {
      const lines = para.split(/\n/);
      return lines.map((line, lineIdx) => ({
        key: `${paraIdx}-${lineIdx}`,
        line,
        gapAfter: lineIdx === lines.length - 1 && paraIdx < trimmed.split(/\n{2,}/).length - 1,
      }));
    });
  }, [text]);

  let chars = 0;
  const rendered: ReactNode[] = [];
  for (const block of blocks) {
    if (chars >= maxChars) break;
    const md = block.line.match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
    if (md) {
      rendered.push(
        <img
          key={block.key}
          src={md[2]}
          alt={md[1] || "Email image"}
          className="my-2 max-h-48 w-full rounded-xl object-cover"
        />,
      );
      chars += 40;
      continue;
    }
    if (BARE_IMAGE_LINE_RE.test(block.line.trim())) {
      const url = block.line.trim();
      rendered.push(
        <img
          key={block.key}
          src={url}
          alt="Email image"
          className="my-2 max-h-48 w-full rounded-xl object-cover"
        />,
      );
      chars += 40;
      continue;
    }

    const inlineParts: ReactNode[] = [];
    let last = 0;
    const re = new RegExp(IMAGE_MD_RE.source, "g");
    let match: RegExpExecArray | null;
    while ((match = re.exec(block.line)) !== null) {
      if (match.index > last) {
        const chunk = block.line.slice(last, match.index);
        chars += chunk.length;
        inlineParts.push(chunk);
      }
      inlineParts.push(
        <img
          key={`${block.key}-img-${match.index}`}
          src={match[2]}
          alt={match[1] || "Email image"}
          className="my-2 max-h-40 w-full rounded-xl object-cover"
        />,
      );
      chars += 40;
      last = match.index + match[0].length;
      if (chars >= maxChars) break;
    }
    if (chars < maxChars && last < block.line.length) {
      let rest = block.line.slice(last);
      const remain = maxChars - chars;
      if (rest.length > remain) rest = `${rest.slice(0, remain)}…`;
      chars += rest.length;
      inlineParts.push(rest);
    }
    if (inlineParts.length) {
      rendered.push(
        <p
          key={block.key}
          className={cn(
            "whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-300",
            block.gapAfter && "mb-3",
          )}
        >
          {inlineParts}
        </p>,
      );
    }
  }

  if (!rendered.length) {
    return (
      <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
        {text}
      </p>
    );
  }
  return <div className="space-y-1">{rendered}</div>;
}

type EmailTemplate = NonNullable<CommType["email_templates"]>[number];

function EmailPreviewCard({
  type,
  preferred,
  onSaved,
}: {
  type: CommType;
  preferred?: boolean;
  onSaved: (typeId: string, template: EmailTemplate) => void;
}) {
  const template =
    type.email_templates?.find((t) => t.locale === "en") ||
    type.email_templates?.[0];
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(
    template?.subject?.trim() || type.name || type.id.replace(/_/g, " "),
  );
  const [body, setBody] = useState(
    template?.text_body?.trim() ||
      (template?.html_body ? stripHtml(template.html_body) : "") ||
      type.description ||
      "",
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editing) return;
    setSubject(
      template?.subject?.trim() || type.name || type.id.replace(/_/g, " "),
    );
    setBody(
      template?.text_body?.trim() ||
        (template?.html_body ? stripHtml(template.html_body) : "") ||
        type.description ||
        "",
    );
  }, [type, template, editing]);

  const approved = template?.status === "approved";
  const previewBody =
    body.trim() ||
    "Draft template — add subject and body, then save & approve to enable sending.";
  const bodyImages = useMemo(() => extractBodyImages(body), [body]);

  function insertAtCursor(snippet: string) {
    const el = bodyRef.current;
    if (!el) {
      setBody((prev) => `${prev.trimEnd()}\n\n${snippet}\n`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const before = body.slice(0, start);
    const after = body.slice(end);
    const needsLead = before.length > 0 && !before.endsWith("\n\n") && !before.endsWith("\n");
    const needsTail = after.length > 0 && !after.startsWith("\n");
    const block = `${needsLead ? "\n\n" : before.endsWith("\n") && !before.endsWith("\n\n") ? "\n" : ""}${snippet}${needsTail ? "\n\n" : "\n"}`;
    const next = `${before}${block}${after}`;
    setBody(next);
    requestAnimationFrame(() => {
      const pos = before.length + block.length;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  }

  async function uploadImage(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Choose a JPEG, PNG, WebP, or GIF image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read image"));
        reader.readAsDataURL(file);
      });
      const res = await apiPost<{ markdown: string; url: string; alt: string }>(
        "/api/admin/engagement/template-images",
        {
          fileName: file.name,
          contentType: file.type,
          dataBase64,
          alt: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
        },
      );
      insertAtCursor(res.markdown);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function insertImageUrl() {
    const url = imageUrlDraft.trim();
    if (!/^https?:\/\//i.test(url)) {
      setError("Paste a full https image URL.");
      return;
    }
    setError(null);
    const alt = "image";
    insertAtCursor(`![${alt}](${url})`);
    setImageUrlDraft("");
  }

  async function save(status: "draft" | "approved") {
    if (!subject.trim() || !body.trim()) {
      setError("Subject and body are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await apiPatch<{ template: EmailTemplate }>(
        `/api/admin/engagement/templates/${type.id}`,
        {
          subject: subject.trim(),
          text_body: body.trim(),
          status,
          locale: "en",
        },
      );
      onSaved(type.id, res.template);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save template");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-zinc-950",
        preferred
          ? "border-orange-300 ring-2 ring-orange-200/70 dark:border-orange-500/50 dark:ring-orange-500/20"
          : "border-zinc-200 dark:border-zinc-800",
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/80">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
          <Mail className="h-3.5 w-3.5 text-orange-500" />
          {editing ? "Edit email template" : "Email preview"}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {preferred ? (
            <Badge className="bg-orange-500 text-[10px] hover:bg-orange-500">
              Primary pick
            </Badge>
          ) : null}
          <Badge
            variant="outline"
            className={cn(
              "text-[10px] capitalize",
              approved
                ? "border-emerald-300 text-emerald-700"
                : "border-amber-300 text-amber-700",
            )}
          >
            {approved ? "Approved" : "Draft"}
          </Badge>
          {!editing ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7 rounded-full px-2.5 text-xs"
              onClick={() => setEditing(true)}
            >
              <Pencil className="mr-1 h-3 w-3" />
              Edit
            </Button>
          ) : null}
        </div>
      </div>

      <div className="space-y-3 px-4 py-4">
        <div className="flex items-start gap-3">
          <img
            src={BRAND_LOGO_SRC}
            alt="Tebnu"
            decoding="async"
            className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-black/5"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                Tebnu
              </span>
              <span className="truncate text-xs text-zinc-500">
                info@tebnu.com
              </span>
            </div>
            <div className="mt-0.5 text-xs text-zinc-500">
              To: member@example.com
            </div>
          </div>
        </div>

        {editing ? (
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                Subject
              </label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm font-semibold outline-none ring-orange-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
                placeholder="Email subject line"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                  Body
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void uploadImage(file);
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-full px-2.5 text-xs"
                    disabled={uploading || saving}
                    onClick={() => fileRef.current?.click()}
                  >
                    {uploading ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <ImagePlus className="mr-1 h-3 w-3" />
                    )}
                    {uploading ? "Uploading…" : "Add image"}
                  </Button>
                </div>
              </div>
              <textarea
                ref={bodyRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={8}
                className="mt-1 w-full resize-y rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm leading-relaxed outline-none ring-orange-500/30 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
                placeholder={"Write the email body.\n\nUse Add image, or paste ![caption](https://...) on its own line."}
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  value={imageUrlDraft}
                  onChange={(e) => setImageUrlDraft(e.target.value)}
                  placeholder="Or paste an image URL"
                  className="h-8 min-w-[180px] flex-1 rounded-full border border-zinc-200 bg-zinc-50 px-3 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-full text-xs"
                  disabled={!imageUrlDraft.trim() || uploading}
                  onClick={insertImageUrl}
                >
                  Insert URL
                </Button>
              </div>
              {bodyImages.length ? (
                <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                  {bodyImages.map((img) => (
                    <button
                      key={img.url}
                      type="button"
                      title="Click to re-insert at cursor"
                      className="shrink-0 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700"
                      onClick={() => insertAtCursor(`![${img.alt}](${img.url})`)}
                    >
                      <img
                        src={img.url}
                        alt={img.alt}
                        className="h-14 w-20 object-cover"
                      />
                    </button>
                  ))}
                </div>
              ) : null}
              <p className="mt-1 text-[11px] text-zinc-500">
                Images upload to public storage and become part of the HTML email. JPEG/PNG/WebP/GIF, max 5 MB.
              </p>
            </div>
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="rounded-full"
                disabled={saving || uploading}
                onClick={() => void save("approved")}
              >
                <Check className="mr-1 h-3.5 w-3.5" />
                Save & approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={saving || uploading}
                onClick={() => void save("draft")}
              >
                Save draft
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="rounded-full"
                disabled={saving || uploading}
                onClick={() => {
                  setEditing(false);
                  setError(null);
                }}
              >
                <X className="mr-1 h-3.5 w-3.5" />
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                Subject
              </div>
              <div className="mt-0.5 text-base font-semibold leading-snug text-zinc-900 dark:text-zinc-50">
                {subject}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-100 bg-zinc-50/80 px-3.5 py-3 dark:border-zinc-800 dark:bg-zinc-900/50">
              <EmailBodyPreview text={previewBody} />
              <TebnuEmailFooterBanner />
              {!approved ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  Not approved yet — this email will not send until you save & approve
                </p>
              ) : null}
            </div>
          </>
        )}

        <div className="flex flex-wrap gap-2 text-[11px] text-zinc-500">
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono dark:bg-zinc-800">
            {type.id}
          </span>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 capitalize dark:bg-zinc-800">
            {type.purpose}
          </span>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 dark:bg-zinc-800">
            priority {type.priority}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function AdminEngagementJourneyPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<JourneyDetail | null>(null);
  const [types, setTypes] = useState<CommType[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    Promise.all([
      apiGet<JourneyDetail>(`/api/admin/engagement/journeys/${id}`),
      apiGet<{ types: CommType[] }>("/api/admin/engagement/communication-types"),
    ])
      .then(([journey, typesRes]) => {
        setData(journey);
        setTypes(typesRes.types ?? []);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load journey"),
      );
  }, [id]);

  const typeById = useMemo(() => {
    const map = new Map<string, CommType>();
    for (const t of types) map.set(t.id, t);
    return map;
  }, [types]);

  function handleTemplateSaved(typeId: string, template: EmailTemplate) {
    setTypes((prev) =>
      prev.map((t) => {
        if (t.id !== typeId) return t;
        const others = (t.email_templates || []).filter(
          (x) => !(x.locale === template.locale && x.version === template.version),
        );
        return { ...t, email_templates: [...others, template] };
      }),
    );
  }

  if (!data && !error) return <AdminPageSkeleton summaryCards={2} columns={3} />;

  if (error || !data) {
    return (
      <div className="admin-page min-h-screen overflow-y-auto bg-zinc-100 p-6 dark:bg-zinc-950 md:h-[calc(100dvh-4rem)] md:min-h-0">
        <p className="text-red-600">{error || "Not found"}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/admin/engagement">Back</Link>
        </Button>
      </div>
    );
  }

  const latest = data.versions[0];
  const steps = data.steps.filter((s) => s.version_id === latest?.id);

  return (
    <div className="admin-page relative min-h-screen overflow-y-auto overscroll-contain bg-[#F6F4F1] pb-12 dark:bg-zinc-950 md:h-[calc(100dvh-4rem)] md:min-h-0">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.12),_transparent_55%)]"
      />
      <div className="relative mx-auto max-w-5xl space-y-6 p-4 md:p-6 lg:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2 rounded-full">
              <Link to="/admin/engagement">← Engagement Center</Link>
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-black tracking-tight">{data.journey.name}</h1>
              <Badge
                variant="outline"
                className={cn(
                  "capitalize",
                  data.journey.status === "active"
                    ? "border-emerald-300 text-emerald-700"
                    : "border-zinc-300 text-zinc-600",
                )}
              >
                {data.journey.status}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {data.journey.key} · {data.journey.duration_days} days
            </p>
          </div>
        </div>

        {data.journey.description ? (
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {data.journey.description}
          </p>
        ) : null}

        <Card className="rounded-3xl border-zinc-200/90 shadow-sm dark:border-zinc-800">
          <CardHeader>
            <CardTitle>Versions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {data.versions.map((v) => (
              <div
                key={v.id}
                className="flex justify-between rounded-2xl border border-zinc-100 bg-zinc-50/70 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/40"
              >
                <span>
                  v{v.version} · {v.status}
                </span>
                <span className="text-muted-foreground">
                  {v.published_at
                    ? `published ${new Date(v.published_at).toLocaleString()}`
                    : "not published"}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <TemplateTestSend
          templates={types.map((t) => {
            const tpl =
              t.email_templates?.find((x) => x.locale === "en") ||
              t.email_templates?.[0];
            return {
              id: t.id,
              name: t.name,
              status: tpl?.status ?? "draft",
              subject: tpl?.subject ?? null,
              hasContent: Boolean(
                tpl?.subject?.trim() && (tpl.html_body || tpl.text_body),
              ),
            };
          })}
        />

        <div className="space-y-5">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Checkpoints & templates</h2>
            <p className="text-sm text-muted-foreground">
              Edit subject and body per email. Save & approve before activating the journey.
            </p>
          </div>

          {steps.map((step) => {
            const conditions = step.conditions || {};
            const conditionLabels = Object.entries(conditions)
              .map(([k, v]) => humanizeCondition(k, v))
              .filter((v): v is string => Boolean(v));

            const candidateIds: string[] = [];
            for (const action of step.actions || []) {
              if (action.type === "select_communication" && Array.isArray(action.candidates)) {
                for (const c of action.candidates) {
                  if (typeof c === "string") candidateIds.push(c);
                }
              }
            }

            return (
              <Card key={step.id} className="overflow-hidden rounded-2xl border-0 shadow-sm">
                <CardHeader className="border-b border-zinc-100 bg-white dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-lg">
                        Day {step.day_offset} · {step.name}
                      </CardTitle>
                      <p className="mt-1 text-xs text-muted-foreground">{step.key}</p>
                    </div>
                    <Badge variant="outline">
                      {candidateIds.length} email option
                      {candidateIds.length === 1 ? "" : "s"}
                    </Badge>
                  </div>
                  {conditionLabels.length ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {conditionLabels.map((label) => (
                        <Badge key={label} variant="secondary" className="font-normal">
                          {label}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-4 bg-zinc-50/70 p-4 dark:bg-zinc-950/40 md:p-5">
                  {candidateIds.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No email templates linked to this checkpoint.
                    </p>
                  ) : (
                    <div className="grid gap-4 lg:grid-cols-2">
                      {candidateIds.map((typeId, index) => {
                        const type = typeById.get(typeId) || {
                          id: typeId,
                          name: typeId.replace(/_/g, " "),
                          description: null,
                          purpose: "engagement",
                          priority: 40,
                          consent_class: "service",
                          email_templates: [],
                        };
                        return (
                          <EmailPreviewCard
                            key={typeId}
                            type={type}
                            preferred={index === 0}
                            onSaved={handleTemplateSaved}
                          />
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
