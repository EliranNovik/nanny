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
import {
  Bold,
  Check,
  Heading1,
  Heading2,
  ImagePlus,
  List,
  Loader2,
  Mail,
  Pencil,
  Search,
  Sparkles,
  Type,
  X,
} from "lucide-react";
import { TemplateTestSend } from "@/pages/admin/engagement/TemplateTestSend";
import {
  ANDROID_PLAY_STORE_URL,
  IOS_TESTFLIGHT_URL,
} from "@/lib/appStoreLinks";

const IMAGE_MD_RE = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;
const BARE_IMAGE_LINE_RE =
  /^(https?:\/\/\S+\.(?:png|jpe?g|gif|webp)(?:\?\S*)?)$/i;

const DAY_ACCENTS = [
  {
    box: "bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-orange-500/25",
    label: "text-orange-100/90",
  },
  {
    box: "bg-gradient-to-br from-sky-500 to-blue-700 text-white shadow-sky-500/25",
    label: "text-sky-100/90",
  },
  {
    box: "bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-violet-500/25",
    label: "text-violet-100/90",
  },
  {
    box: "bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-emerald-500/25",
    label: "text-emerald-100/90",
  },
  {
    box: "bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-rose-500/25",
    label: "text-rose-100/90",
  },
  {
    box: "bg-gradient-to-br from-cyan-500 to-indigo-600 text-white shadow-cyan-500/25",
    label: "text-cyan-100/90",
  },
  {
    box: "bg-gradient-to-br from-lime-500 to-green-700 text-white shadow-lime-500/25",
    label: "text-lime-100/90",
  },
  {
    box: "bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-amber-500/25",
    label: "text-amber-100/90",
  },
] as const;

function dayAccent(dayOffset: number) {
  return DAY_ACCENTS[Math.abs(dayOffset) % DAY_ACCENTS.length];
}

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
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, "_$2_")
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "# $1\n\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "## $1\n\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "### $1\n\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n")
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

function renderInlineFormatted(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re =
    /\[\[(lg|md|sm)\]\]([\s\S]*?)\[\[\/\1\]\]|\*\*([^*]+)\*\*|_([^_\n]+)_|!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;
  let last = 0;
  let i = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index));
    }
    if (match[1] && match[2] != null) {
      const size = match[1];
      nodes.push(
        <span
          key={`${keyPrefix}-sz-${i++}`}
          className={cn(
            size === "lg" && "text-[22px] font-bold leading-snug",
            size === "md" && "text-lg font-semibold leading-snug",
            size === "sm" && "text-[13px] font-normal text-zinc-500",
          )}
        >
          {renderInlineFormatted(match[2], `${keyPrefix}-n${i}`)}
        </span>,
      );
    } else if (match[3] != null) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${i++}`} className="font-bold text-zinc-900 dark:text-zinc-50">
          {match[3]}
        </strong>,
      );
    } else if (match[4] != null) {
      nodes.push(
        <em key={`${keyPrefix}-i-${i++}`} className="italic">
          {match[4]}
        </em>,
      );
    } else if (match[6]) {
      nodes.push(
        <img
          key={`${keyPrefix}-img-${i++}`}
          src={match[6]}
          alt={match[5] || "Email image"}
          className="my-2 h-auto w-full rounded-xl object-contain"
        />,
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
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

function WelcomeEmailCtas() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2.5 py-3">
      <a
        href="https://www.tebnu.com"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center rounded-full bg-orange-500 px-6 py-2.5 text-sm font-bold text-white no-underline shadow-sm transition hover:bg-orange-600"
      >
        Explore Tebnu
      </a>
      <a
        href="https://www.tebnu.com/contact"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-zinc-900 no-underline shadow-sm ring-1 ring-zinc-200 transition hover:bg-zinc-50"
      >
        <img
          src="/email/contact-mail.png"
          alt=""
          className="h-[18px] w-[18px] object-contain"
        />
        Contact
      </a>
    </div>
  );
}

function TebnuEmailFooterBanner() {
  const year = new Date().getFullYear();
  return (
    <div className="bg-[#0B1220] px-4 pb-6 pt-5 text-white">
      <div className="flex items-center justify-center gap-2.5 text-left">
        <img
          src={BRAND_LOGO_SRC}
          alt="Tebnu"
          className="h-12 w-12 rounded-xl object-cover"
        />
        <div className="min-w-0">
          <div className="text-lg font-extrabold tracking-tight text-orange-500">
            Tebnu
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
            Give yourself more time.
          </p>
        </div>
      </div>
      <div className="my-3 h-px bg-white/10" />
      <div className="space-y-3 text-center text-[11px] leading-relaxed text-slate-400">
        <div>
          <div className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
            Download the app
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={IOS_TESTFLIGHT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-[10px] border border-white/70 bg-black px-3 py-2.5 no-underline"
            >
              <img
                src="/email/apple-logo.png"
                alt=""
                className="h-[22px] w-[22px] object-contain"
              />
              <span className="leading-none text-left">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
                  Download on the
                </span>
                <span className="mt-0.5 block text-[15px] font-bold tracking-tight text-white">
                  App Store
                </span>
              </span>
            </a>
            <a
              href={ANDROID_PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-[10px] border border-white/70 bg-black px-3 py-2.5 no-underline"
            >
              <img
                src="/email/google-play-logo.png"
                alt=""
                className="h-[22px] w-[22px] object-contain"
              />
              <span className="leading-none text-left">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
                  Get it on
                </span>
                <span className="mt-0.5 block text-[15px] font-bold tracking-tight text-white">
                  Google Play
                </span>
              </span>
            </a>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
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
        <div>
          <span className="font-semibold text-slate-100">www.tebnu.com</span>
          {" · "}
          <span className="font-semibold text-slate-100">info@tebnu.com</span>
        </div>
        <div>About · Contact · Privacy · Terms</div>
        <div>
          <a
            href="/unsubscribe"
            className="font-semibold text-slate-400 no-underline"
          >
            Unsubscribe
          </a>
        </div>
        <div className="text-slate-500">
          © {year} Tebnu. All rights reserved.
        </div>
      </div>
    </div>
  );
}

function EmailBodyPreview({ text, maxChars = 900 }: { text: string; maxChars?: number }) {
  const paragraphs = useMemo(() => {
    const trimmed = text.trim();
    if (!trimmed) return [];
    return trimmed.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  }, [text]);

  let chars = 0;
  const rendered: ReactNode[] = [];

  for (let paraIdx = 0; paraIdx < paragraphs.length; paraIdx++) {
    if (chars >= maxChars) break;
    const para = paragraphs[paraIdx];
    const key = `p-${paraIdx}`;

    const mdOnly = para.match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
    if (mdOnly) {
      rendered.push(
        <img
          key={key}
          src={mdOnly[2]}
          alt={mdOnly[1] || "Email image"}
          className="my-2 h-auto w-full rounded-xl object-contain"
        />,
      );
      chars += 40;
      continue;
    }
    if (BARE_IMAGE_LINE_RE.test(para)) {
      rendered.push(
        <img
          key={key}
          src={para}
          alt="Email image"
          className="my-2 h-auto w-full rounded-xl object-contain"
        />,
      );
      chars += 40;
      continue;
    }

    const heading = para.match(/^(#{1,3})\s+([\s\S]+)$/);
    if (heading) {
      const level = heading[1].length;
      chars += heading[2].length;
      rendered.push(
        <p
          key={key}
          className={cn(
            "mb-2 whitespace-pre-wrap leading-snug text-zinc-900 dark:text-zinc-50",
            level === 1 && "text-2xl font-extrabold tracking-tight",
            level === 2 && "text-xl font-bold tracking-tight",
            level === 3 && "text-base font-bold",
          )}
        >
          {renderInlineFormatted(heading[2], key)}
        </p>,
      );
      continue;
    }

    const lines = para.split("\n");
    const bulletLines = lines.filter((l) => l.trim().length > 0);
    if (
      bulletLines.length > 0 &&
      bulletLines.every((l) => /^[-*]\s+/.test(l.trim()))
    ) {
      rendered.push(
        <ul
          key={key}
          className="mb-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"
        >
          {bulletLines.map((l, idx) => {
            const item = l.trim().replace(/^[-*]\s+/, "");
            chars += item.length;
            return (
              <li key={`${key}-li-${idx}`}>
                {renderInlineFormatted(item, `${key}-li-${idx}`)}
              </li>
            );
          })}
        </ul>,
      );
      continue;
    }

    let display = para;
    const remain = maxChars - chars;
    if (display.length > remain) display = `${display.slice(0, remain)}…`;
    chars += display.length;
    rendered.push(
      <p
        key={key}
        className="mb-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"
      >
        {renderInlineFormatted(display, key)}
      </p>,
    );
  }

  if (!rendered.length) {
    return (
      <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
        {text}
      </p>
    );
  }
  return <div>{rendered}</div>;
}

type EmailTemplate = NonNullable<CommType["email_templates"]>[number];

function escapeEditorText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineMarkdownToHtml(text: string): string {
  let out = escapeEditorText(text);
  out = out.replace(
    /\[\[(lg|md|sm)\]\]([\s\S]*?)\[\[\/\1\]\]/gi,
    (_m, size: string, inner: string) =>
      `<span data-size="${size.toLowerCase()}" class="tebnu-size-${size.toLowerCase()}">${inner}</span>`,
  );
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(
    /(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g,
    "$1<em>$2</em>",
  );
  return out.replace(/\n/g, "<br/>");
}

/** Convert stored template text into visual HTML for the contentEditable editor. */
function textBodyToEditorHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "<p><br/></p>";

  return normalized
    .split(/\n{2,}/)
    .map((para) => {
      const trimmed = para.trim();
      if (!trimmed) return "";

      const mdOnly = trimmed.match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
      if (mdOnly) {
        const alt = escapeEditorText(mdOnly[1] || "Email image");
        const src = escapeEditorText(mdOnly[2]);
        return `<p><img src="${src}" alt="${alt}" /></p>`;
      }
      if (BARE_IMAGE_LINE_RE.test(trimmed)) {
        const src = escapeEditorText(trimmed);
        return `<p><img src="${src}" alt="Email image" /></p>`;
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

      const withImages = trimmed.replace(
        new RegExp(IMAGE_MD_RE.source, "g"),
        (_m, alt: string, src: string) =>
          `<img src="${escapeEditorText(src)}" alt="${escapeEditorText(alt || "Email image")}" />`,
      );
      const parts = withImages.split(/(<img\b[^>]*>)/i);
      const html = parts
        .map((part) => {
          if (/^<img\b/i.test(part)) return part;
          return inlineMarkdownToHtml(part);
        })
        .join("");
      return `<p>${html}</p>`;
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

  if (tag === "strong" || tag === "b") return `**${inner}**`;
  if (tag === "em" || tag === "i") return `_${inner}_`;
  if (tag === "br") return "\n";
  if (tag === "img") {
    const src = el.getAttribute("src") || "";
    const alt = el.getAttribute("alt") || "image";
    return src ? `![${alt}](${src})` : "";
  }
  if (tag === "span" && el.dataset.size) {
    const size = el.dataset.size;
    return `[[${size}]]${inner}[[/${size}]]`;
  }
  return inner;
}

/** Convert visual editor HTML back into stored template text. */
function editorHtmlToTextBody(root: HTMLElement): string {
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

      if (tag === "h1") {
        pushBlock(`# ${Array.from(el.childNodes).map(serializeInlineNode).join("")}`);
        return;
      }
      if (tag === "h2") {
        pushBlock(`## ${Array.from(el.childNodes).map(serializeInlineNode).join("")}`);
        return;
      }
      if (tag === "h3") {
        pushBlock(`### ${Array.from(el.childNodes).map(serializeInlineNode).join("")}`);
        return;
      }
      if (tag === "ul" || tag === "ol") {
        const items = Array.from(el.querySelectorAll(":scope > li")).map((li) => {
          const text = Array.from(li.childNodes).map(serializeInlineNode).join("");
          return `- ${text.trim()}`;
        });
        pushBlock(items.join("\n"));
        return;
      }
      if (tag === "p" || tag === "div") {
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
        pushBlock(Array.from(el.childNodes).map(serializeInlineNode).join(""));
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
  return blocks.join("\n\n").trim();
}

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
  const bodyRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    if (!editing || !bodyRef.current) return;
    bodyRef.current.innerHTML = textBodyToEditorHtml(body);
    // Only seed when entering edit mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const approved = template?.status === "approved";
  const previewBody =
    body.trim() ||
    "Draft template — add subject and body, then save & approve to enable sending.";
  const bodyImages = useMemo(() => extractBodyImages(body), [body]);

  function syncBodyFromEditor() {
    const el = bodyRef.current;
    if (!el) return;
    setBody(editorHtmlToTextBody(el));
  }

  function runEditorCommand(command: string, value?: string) {
    bodyRef.current?.focus();
    document.execCommand(command, false, value);
    syncBodyFromEditor();
  }

  function applySizeSpan(size: "lg" | "md" | "sm") {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      const placeholder = size === "lg" ? "large text" : size === "md" ? "medium text" : "small text";
      document.execCommand(
        "insertHTML",
        false,
        `<span data-size="${size}" class="tebnu-size-${size}">${placeholder}</span>`,
      );
      syncBodyFromEditor();
      return;
    }
    const range = selection.getRangeAt(0);
    const selected = range.extractContents();
    const span = document.createElement("span");
    span.dataset.size = size;
    span.className = `tebnu-size-${size}`;
    span.appendChild(selected);
    range.insertNode(span);
    selection.removeAllRanges();
    const next = document.createRange();
    next.selectNodeContents(span);
    selection.addRange(next);
    syncBodyFromEditor();
  }

  function insertAtCursor(snippet: string) {
    const el = bodyRef.current;
    if (!el) {
      setBody((prev) => `${prev.trimEnd()}\n\n${snippet}\n`);
      return;
    }
    el.focus();
    const md = snippet.match(/^!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
    if (md) {
      document.execCommand(
        "insertHTML",
        false,
        `<p><img src="${escapeEditorText(md[2])}" alt="${escapeEditorText(md[1] || "image")}" /></p>`,
      );
    } else {
      document.execCommand("insertHTML", false, `<p>${escapeEditorText(snippet)}</p>`);
    }
    syncBodyFromEditor();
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
    const latestBody = bodyRef.current
      ? editorHtmlToTextBody(bodyRef.current)
      : body;
    setBody(latestBody);
    if (!subject.trim() || !latestBody.trim()) {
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
          text_body: latestBody.trim(),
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
        "overflow-hidden rounded-2xl bg-white shadow-[0_12px_36px_-24px_rgba(15,23,42,0.4)] dark:bg-zinc-950",
        preferred && "ring-2 ring-orange-200/80 dark:ring-orange-500/25",
      )}
    >
      <div className="flex items-center justify-between gap-2 bg-zinc-50 px-4 py-2.5 dark:bg-zinc-900/80">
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
              <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                Body
              </label>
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
              <div className="mt-1 overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
                <div className="flex flex-wrap items-center gap-0.5 border-b border-zinc-200/80 px-1.5 py-1.5 dark:border-zinc-700">
                  {(
                    [
                      {
                        key: "bold",
                        label: "Bold",
                        icon: Bold,
                        onClick: () => runEditorCommand("bold"),
                      },
                      {
                        key: "title",
                        label: "Title",
                        icon: Heading1,
                        onClick: () => runEditorCommand("formatBlock", "h1"),
                      },
                      {
                        key: "heading",
                        label: "Heading",
                        icon: Heading2,
                        onClick: () => runEditorCommand("formatBlock", "h2"),
                      },
                      {
                        key: "body",
                        label: "Body size",
                        icon: Type,
                        onClick: () => runEditorCommand("formatBlock", "p"),
                      },
                      {
                        key: "list",
                        label: "Bullet list",
                        icon: List,
                        onClick: () => runEditorCommand("insertUnorderedList"),
                      },
                    ] as const
                  ).map((action) => {
                    const Icon = action.icon;
                    return (
                      <button
                        key={action.key}
                        type="button"
                        title={action.label}
                        aria-label={action.label}
                        disabled={uploading || saving}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={action.onClick}
                        className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-zinc-600 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{action.label}</span>
                      </button>
                    );
                  })}
                  <span className="mx-1 hidden h-5 w-px bg-zinc-300 sm:block dark:bg-zinc-600" />
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      title="Large text"
                      aria-label="Large text"
                      disabled={uploading || saving}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applySizeSpan("lg")}
                      className="inline-flex h-8 items-center rounded-lg px-2 text-[13px] font-extrabold text-zinc-600 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    >
                      A
                    </button>
                    <button
                      type="button"
                      title="Medium text"
                      aria-label="Medium text"
                      disabled={uploading || saving}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applySizeSpan("md")}
                      className="inline-flex h-8 items-center rounded-lg px-2 text-[12px] font-bold text-zinc-600 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    >
                      A
                    </button>
                    <button
                      type="button"
                      title="Small text"
                      aria-label="Small text"
                      disabled={uploading || saving}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applySizeSpan("sm")}
                      className="inline-flex h-8 items-center rounded-lg px-2 text-[10px] font-semibold text-zinc-500 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-900"
                    >
                      A
                    </button>
                  </div>
                  <span className="mx-1 hidden h-5 w-px bg-zinc-300 sm:block dark:bg-zinc-600" />
                  <button
                    type="button"
                    title="Add image"
                    aria-label="Add image"
                    disabled={uploading || saving}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-zinc-600 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                  >
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {uploading ? "Uploading…" : "Image"}
                    </span>
                  </button>
                </div>
                <style>{`
                  .tebnu-template-editor h1 { font-size: 1.5rem; font-weight: 800; line-height: 1.25; margin: 0 0 0.5rem; }
                  .tebnu-template-editor h2 { font-size: 1.25rem; font-weight: 700; line-height: 1.3; margin: 0 0 0.5rem; }
                  .tebnu-template-editor h3 { font-size: 1.05rem; font-weight: 700; line-height: 1.35; margin: 0 0 0.4rem; }
                  .tebnu-template-editor p { margin: 0 0 0.65rem; }
                  .tebnu-template-editor ul { margin: 0 0 0.65rem; padding-left: 1.25rem; list-style: disc; }
                  .tebnu-template-editor li { margin: 0 0 0.25rem; }
                  .tebnu-template-editor strong, .tebnu-template-editor b { font-weight: 700; }
                  .tebnu-template-editor img { max-width: 100%; height: auto; border-radius: 0.75rem; margin: 0.5rem 0; display: block; }
                  .tebnu-template-editor .tebnu-size-lg { font-size: 22px; font-weight: 700; line-height: 1.35; }
                  .tebnu-template-editor .tebnu-size-md { font-size: 18px; font-weight: 600; line-height: 1.4; }
                  .tebnu-template-editor .tebnu-size-sm { font-size: 13px; font-weight: 400; color: #71717a; line-height: 1.5; }
                `}</style>
                <div
                  ref={bodyRef}
                  contentEditable
                  suppressContentEditableWarning
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Email body"
                  onInput={syncBodyFromEditor}
                  onBlur={syncBodyFromEditor}
                  data-placeholder="Write the email body. Select text and use the bar for bold, size, headings, or bullets."
                  className="tebnu-template-editor min-h-[220px] w-full resize-y overflow-y-auto bg-white px-3 py-2.5 text-sm leading-relaxed outline-none empty:before:pointer-events-none empty:before:text-zinc-400 empty:before:content-[attr(data-placeholder)] dark:bg-zinc-900 dark:empty:before:text-zinc-500"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  value={imageUrlDraft}
                  onChange={(e) => setImageUrlDraft(e.target.value)}
                  placeholder="Or paste an image URL"
                  className="h-8 min-w-[180px] flex-1 rounded-full bg-zinc-100 px-3 text-xs outline-none ring-orange-500/30 focus:ring-2 dark:bg-zinc-800"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-full border-0 bg-zinc-100 text-xs dark:bg-zinc-800"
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
                      className="shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800"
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
                Formatting shows live in the editor and in the sent email. Images: JPEG/PNG/WebP/GIF, max 5 MB.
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

            <div className="overflow-hidden rounded-xl bg-zinc-50/80 dark:bg-zinc-900/50">
              <div className="px-3.5 py-3">
                <EmailBodyPreview text={previewBody} />
                {type.id.startsWith("WELCOME_") ? <WelcomeEmailCtas /> : null}
              </div>
              <TebnuEmailFooterBanner />
              {!approved ? (
                <p className="flex items-center gap-1.5 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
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
  const [templateQuery, setTemplateQuery] = useState("");
  const [approvedOnly, setApprovedOnly] = useState(false);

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

  function templateMatchesFilter(typeId: string): boolean {
    const type = typeById.get(typeId);
    const tpl =
      type?.email_templates?.find((x) => x.locale === "en") ||
      type?.email_templates?.[0];
    const status = tpl?.status ?? "draft";
    if (approvedOnly && status !== "approved") return false;
    const q = templateQuery.trim().toLowerCase();
    if (!q) return true;
    const hay = `${type?.name || ""} ${typeId} ${tpl?.subject || ""} ${
      type?.description || ""
    }`.toLowerCase();
    return hay.includes(q);
  }

  const visibleSteps = steps
    .map((step) => {
      const candidateIds: string[] = [];
      for (const action of step.actions || []) {
        if (action.type === "select_communication" && Array.isArray(action.candidates)) {
          for (const c of action.candidates) {
            if (typeof c === "string") candidateIds.push(c);
          }
        }
      }
      const filteredIds = candidateIds.filter(templateMatchesFilter);
      return { step, candidateIds, filteredIds };
    })
    .filter(({ filteredIds }) => {
      if (!templateQuery.trim() && !approvedOnly) return true;
      return filteredIds.length > 0;
    });

  return (
    <div className="admin-page relative min-h-screen overflow-y-auto overscroll-contain bg-[#F6F4F1] pb-12 dark:bg-zinc-950 md:h-[calc(100dvh-4rem)] md:min-h-0">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.12),_transparent_55%)]"
      />
      <div className="relative mx-auto w-full max-w-none space-y-6 px-4 py-4 md:px-6 md:py-6 lg:px-8">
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

        <Card className="rounded-3xl border-0 shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900">
          <CardHeader>
            <CardTitle>Versions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {data.versions.map((v) => (
              <div
                key={v.id}
                className="flex justify-between rounded-2xl bg-zinc-100/80 px-3 py-2.5 dark:bg-zinc-950/40"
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

        <div className="space-y-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
                Checkpoints & templates
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                Edit subject and body per email. Save & approve before activating the journey.
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:justify-end">
              <div className="relative min-w-[220px] flex-1 lg:w-72 lg:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  value={templateQuery}
                  onChange={(e) => setTemplateQuery(e.target.value)}
                  placeholder="Search templates…"
                  className="h-11 w-full rounded-2xl bg-white py-2 pl-9 pr-9 text-sm shadow-sm outline-none ring-orange-500/30 transition placeholder:text-zinc-400 focus:ring-2 dark:bg-zinc-900"
                />
                {templateQuery ? (
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                    onClick={() => setTemplateQuery("")}
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setApprovedOnly((v) => !v)}
                aria-pressed={approvedOnly}
                className={cn(
                  "h-11 shrink-0 rounded-2xl px-3.5 text-xs font-semibold shadow-sm transition",
                  approvedOnly
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                    : "bg-white text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300",
                )}
              >
                Active only
              </button>
            </div>
          </div>

          {visibleSteps.length === 0 ? (
            <div className="rounded-2xl bg-white/80 px-5 py-8 text-center text-sm text-muted-foreground shadow-sm dark:bg-zinc-900/80">
              No templates match your search
              {approvedOnly ? " with Active only on" : ""}.
            </div>
          ) : null}

          {visibleSteps.map(({ step, candidateIds, filteredIds }, stepIndex) => {
            const conditions = step.conditions || {};
            const conditionLabels = Object.entries(conditions)
              .map(([k, v]) => humanizeCondition(k, v))
              .filter((v): v is string => Boolean(v));

            const approvedCount = filteredIds.filter((typeId) => {
              const type = typeById.get(typeId);
              const tpl =
                type?.email_templates?.find((x) => x.locale === "en") ||
                type?.email_templates?.[0];
              return tpl?.status === "approved";
            }).length;

            const showIds =
              templateQuery.trim() || approvedOnly ? filteredIds : candidateIds;
            const accent = dayAccent(step.day_offset);

            return (
              <section key={step.id} className="relative space-y-5">
                {stepIndex > 0 ? (
                  <div
                    aria-hidden
                    className="h-px bg-gradient-to-r from-transparent via-zinc-300/80 to-transparent dark:via-zinc-700"
                  />
                ) : null}

                <div className="flex flex-wrap items-start gap-4">
                  <div
                    className={cn(
                      "flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl shadow-lg",
                      accent.box,
                    )}
                  >
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-[0.14em]",
                        accent.label,
                      )}
                    >
                      Day
                    </span>
                    <span className="text-2xl font-black tabular-nums leading-none">
                      {step.day_offset}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-2xl">
                          {step.name}
                        </h3>
                        <p className="mt-1 font-mono text-[11px] text-zinc-400">
                          {step.key}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-600 shadow-sm dark:bg-zinc-900 dark:text-zinc-300">
                          {showIds.length} shown
                          {showIds.length !== candidateIds.length
                            ? ` · ${candidateIds.length} total`
                            : ""}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm",
                            approvedCount === candidateIds.length &&
                              candidateIds.length > 0
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
                          )}
                        >
                          {approvedCount}/{candidateIds.length} active
                        </span>
                      </div>
                    </div>
                    {conditionLabels.length ? (
                      <div className="flex flex-wrap gap-2">
                        {conditionLabels.map((label) => (
                          <span
                            key={label}
                            className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-800 dark:bg-sky-500/15 dark:text-sky-300"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {candidateIds.length === 0 ? (
                  <p className="pl-0 text-sm text-muted-foreground sm:pl-20">
                    No email templates linked to this checkpoint.
                  </p>
                ) : showIds.length === 0 ? (
                  <p className="pl-0 text-sm text-muted-foreground sm:pl-20">
                    No templates in this day match the current filters.
                  </p>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-2">
                    {showIds.map((typeId) => {
                      const preferredIndex = candidateIds.indexOf(typeId);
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
                          preferred={preferredIndex === 0}
                          onSaved={handleTemplateSaved}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
