import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { format, formatDistanceToNow } from "date-fns";
import {
  Check,
  Eye,
  LayoutGrid,
  Loader2,
  Monitor,
  Newspaper,
  Plus,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
  Users,
} from "lucide-react";
import {
  EmailBodyEditor,
  type EmailBodyEditorHandle,
} from "@/pages/admin/engagement/EmailBodyEditor";
import { TebnuEmailFooterPreview } from "@/pages/admin/engagement/TebnuEmailFooterPreview";

type Newsletter = {
  id: string;
  name: string;
  subject: string;
  text_body: string;
  html_body: string | null;
  status: "draft" | "sent" | string;
  last_sent_at: string | null;
  last_sent_count: number;
  created_at: string;
  updated_at: string;
};

type Recipient = {
  id: string;
  fullName: string | null;
  role: string | null;
  photoUrl: string | null;
  city: string | null;
  lastActiveAt: string | null;
  email: string;
  suppressed: boolean;
};

type SendResult = {
  sent: number;
  skipped: number;
  failedCount: number;
  failures: Array<{ userId: string; error: string }>;
};

const ROLE_OPTIONS = [
  { value: "all", label: "All roles" },
  { value: "parent", label: "Parents" },
  { value: "nanny", label: "Nannies" },
] as const;

function initials(name: string | null, email: string) {
  const base = (name || email || "?").trim();
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

/** Save keeps DB status as draft until send; UI shows Ready when content is complete. */
function newsletterDisplayStatus(row: {
  status: string;
  subject?: string | null;
  text_body?: string | null;
}) {
  if (row.status === "sent") {
    return {
      label: "Sent",
      className: "border-emerald-300 text-emerald-700 dark:border-emerald-500/40 dark:text-emerald-300",
    };
  }
  const ready = Boolean(row.subject?.trim() && row.text_body?.trim());
  if (ready) {
    return {
      label: "Ready",
      className: "border-sky-300 text-sky-700 dark:border-sky-500/40 dark:text-sky-300",
    };
  }
  return {
    label: "Draft",
    className: "border-amber-300 text-amber-700 dark:border-amber-500/40 dark:text-amber-300",
  };
}

export function AdminEngagementNewsletter({
  className,
}: {
  className?: string;
}) {
  const editorRef = useRef<EmailBodyEditorHandle | null>(null);
  const recipientsRequestId = useRef(0);

  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [editorSeed, setEditorSeed] = useState(0);

  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [selectedIds, setSelectedIds] = useState<Record<string, true>>({});
  const [userSearch, setUserSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [showExcluded, setShowExcluded] = useState(false);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [sendResult, setSendResult] = useState<SendResult | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");

  async function openPreview() {
    setPreviewLoading(true);
    setPreviewOpen(true);
    setError(null);
    try {
      const liveBody = editorRef.current?.getTextBody() ?? body;
      const res = await apiPost<{ html: string }>(
        "/api/admin/engagement/newsletters/preview",
        { subject, text_body: liveBody },
      );
      setPreviewHtml(res.html);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load preview");
      setPreviewOpen(false);
    } finally {
      setPreviewLoading(false);
    }
  }

  const active = useMemo(
    () => newsletters.find((n) => n.id === activeId) ?? null,
    [newsletters, activeId],
  );

  const activeDisplay = useMemo(() => {
    if (active?.status === "sent") {
      return newsletterDisplayStatus(active);
    }
    return newsletterDisplayStatus({
      status: active?.status || "draft",
      subject,
      text_body: body,
    });
  }, [active, subject, body]);

  const loadNewsletters = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const res = await apiGet<{ newsletters: Newsletter[] }>(
        "/api/admin/engagement/newsletters",
      );
      setNewsletters(res.newsletters ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load newsletters");
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadRecipients = useCallback(
    async (q: string, role: string, includeSuppressed: boolean) => {
      const requestId = ++recipientsRequestId.current;
      setLoadingRecipients(true);
      try {
        const qs = new URLSearchParams({ limit: "200" });
        if (q.trim()) qs.set("q", q.trim());
        if (role && role !== "all") qs.set("role", role);
        if (includeSuppressed) qs.set("includeSuppressed", "1");
        const res = await apiGet<{ recipients: Recipient[] }>(
          `/api/admin/engagement/newsletter-recipients?${qs.toString()}`,
        );
        if (requestId !== recipientsRequestId.current) return;
        setRecipients(res.recipients ?? []);
      } catch (err) {
        if (requestId !== recipientsRequestId.current) return;
        setError(
          err instanceof Error ? err.message : "Failed to load recipients",
        );
      } finally {
        if (requestId === recipientsRequestId.current) {
          setLoadingRecipients(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    void loadNewsletters();
  }, [loadNewsletters]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedSearch(userSearch.trim());
    }, 120);
    return () => window.clearTimeout(handle);
  }, [userSearch]);

  useEffect(() => {
    void loadRecipients(debouncedSearch, roleFilter, showExcluded);
  }, [debouncedSearch, roleFilter, showExcluded, loadRecipients]);

  function openNewsletter(row: Newsletter) {
    setActiveId(row.id);
    setName(row.name || "");
    setSubject(row.subject || "");
    setBody(row.text_body || "");
    setEditorSeed((n) => n + 1);
    setSendResult(null);
    setError(null);
  }

  function blankComposer() {
    setActiveId(null);
    setName("");
    setSubject("");
    setBody("");
    setEditorSeed((n) => n + 1);
    setSendResult(null);
    setError(null);
  }

  async function createBlankDraft() {
    setSaving(true);
    setError(null);
    setSendResult(null);
    try {
      const res = await apiPost<{ newsletter: Newsletter }>(
        "/api/admin/engagement/newsletters",
        {},
      );
      setNewsletters((prev) => [res.newsletter, ...prev]);
      openNewsletter(res.newsletter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create draft");
    } finally {
      setSaving(false);
    }
  }

  async function saveDraft() {
    const latestBody = editorRef.current?.getTextBody() ?? body;
    setBody(latestBody);
    if (!name.trim() && !subject.trim()) {
      setError("Add a name or subject before saving.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (!activeId) {
        const res = await apiPost<{ newsletter: Newsletter }>(
          "/api/admin/engagement/newsletters",
          {
            name: name.trim() || subject.trim() || undefined,
            subject: subject.trim(),
            text_body: latestBody,
          },
        );
        setNewsletters((prev) => [res.newsletter, ...prev]);
        openNewsletter(res.newsletter);
        const ready = Boolean(
          res.newsletter.subject?.trim() && res.newsletter.text_body?.trim(),
        );
        setSaveNotice(
          ready
            ? "Saved — ready to send from the recipients panel."
            : "Saved. Add a subject and body to mark it ready.",
        );
        window.setTimeout(() => setSaveNotice(null), 4000);
        return;
      }
      const res = await apiPatch<{ newsletter: Newsletter }>(
        `/api/admin/engagement/newsletters/${activeId}`,
        {
          name: name.trim() || subject.trim(),
          subject: subject.trim(),
          text_body: latestBody,
        },
      );
      setNewsletters((prev) =>
        prev.map((n) => (n.id === res.newsletter.id ? res.newsletter : n)),
      );
      setName(res.newsletter.name);
      setSubject(res.newsletter.subject);
      setBody(res.newsletter.text_body || "");
      const ready = Boolean(
        res.newsletter.subject?.trim() && res.newsletter.text_body?.trim(),
      );
      setSaveNotice(
        ready
          ? "Saved — ready to send from the recipients panel."
          : "Saved. Add a subject and body to mark it ready.",
      );
      window.setTimeout(() => setSaveNotice(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save draft");
    } finally {
      setSaving(false);
    }
  }

  async function deleteDraft(id: string) {
    if (!window.confirm("Delete this draft newsletter?")) return;
    setError(null);
    try {
      await apiDelete(`/api/admin/engagement/newsletters/${id}`);
      setNewsletters((prev) => prev.filter((n) => n.id !== id));
      if (activeId === id) blankComposer();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete draft");
    }
  }

  const selectableRecipients = useMemo(
    () => recipients.filter((r) => !r.suppressed),
    [recipients],
  );

  const selectedCount = useMemo(
    () => Object.keys(selectedIds).filter((id) => selectedIds[id]).length,
    [selectedIds],
  );

  const allVisibleSelected =
    selectableRecipients.length > 0 &&
    selectableRecipients.every((r) => selectedIds[r.id]);

  function toggleRecipient(id: string, suppressed: boolean) {
    if (suppressed) return;
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (allVisibleSelected) {
        for (const r of selectableRecipients) delete next[r.id];
      } else {
        for (const r of selectableRecipients) next[r.id] = true;
      }
      return next;
    });
  }

  async function sendNewsletter() {
    if (!activeId) {
      setError("Select a newsletter to send in the recipients panel.");
      return;
    }
    const latestBody = editorRef.current?.getTextBody() ?? body;
    setBody(latestBody);
    if (!subject.trim() || !latestBody.trim()) {
      setError("Subject and body are required before sending.");
      return;
    }
    const userIds = Object.keys(selectedIds).filter((id) => selectedIds[id]);
    if (userIds.length === 0) {
      setError("Select at least one recipient.");
      return;
    }
    if (
      !window.confirm(
        `Send this newsletter to ${userIds.length} recipient${userIds.length === 1 ? "" : "s"}?`,
      )
    ) {
      return;
    }

    setSending(true);
    setError(null);
    setSendResult(null);
    try {
      let id = activeId;
      if (!id) {
        const created = await apiPost<{ newsletter: Newsletter }>(
          "/api/admin/engagement/newsletters",
          {
            name: name.trim() || subject.trim(),
            subject: subject.trim(),
            text_body: latestBody,
          },
        );
        id = created.newsletter.id;
        setNewsletters((prev) => [created.newsletter, ...prev]);
        setActiveId(id);
        setName(created.newsletter.name);
      } else {
        await apiPatch(`/api/admin/engagement/newsletters/${id}`, {
          name: name.trim() || subject.trim(),
          subject: subject.trim(),
          text_body: latestBody,
        });
      }

      const res = await apiPost<
        SendResult & { newsletter: Newsletter; ok: boolean }
      >(`/api/admin/engagement/newsletters/${id}/send`, { userIds });

      setSendResult({
        sent: res.sent,
        skipped: res.skipped,
        failedCount: res.failedCount,
        failures: res.failures ?? [],
      });
      if (res.newsletter) {
        setNewsletters((prev) =>
          prev.map((n) => (n.id === res.newsletter.id ? res.newsletter : n)),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setSending(false);
    }
  }

  const visibleRecipients = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return recipients;
    return recipients.filter((r) => {
      const hay =
        `${r.fullName || ""} ${r.email} ${r.city || ""} ${r.role || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [recipients, userSearch]);

  return (
    <div className={cn("space-y-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Newsletter</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compose drafts, pick recipients, and send with the Tebnu footer and
            unsubscribe link.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <Link to="/stories" target="_blank" rel="noreferrer">
              <LayoutGrid className="mr-1.5 h-3.5 w-3.5" />
              Open Stories page
            </Link>
          </Button>
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => void createBlankDraft()}
            disabled={saving}
          >
            {saving && !activeId ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="mr-1.5 h-3.5 w-3.5" />
            )}
            New draft
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      ) : null}

      {saveNotice ? (
        <div className="rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-800 dark:bg-sky-500/10 dark:text-sky-200">
          {saveNotice}
        </div>
      ) : null}

      {sendResult ? (
        <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">
          Sent {sendResult.sent}
          {sendResult.skipped ? ` · skipped ${sendResult.skipped}` : ""}
          {sendResult.failedCount
            ? ` · failed ${sendResult.failedCount}`
            : ""}
          .
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[240px_minmax(0,1fr)_minmax(280px,360px)]">
        {/* Draft library */}
        <section className="rounded-3xl bg-white p-4 shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-zinc-500">
            <Newspaper className="h-3.5 w-3.5 text-orange-500" />
            Library
          </div>
          {loadingList ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading…
            </div>
          ) : newsletters.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              No newsletters yet. Create a draft to start.
            </p>
          ) : (
            <ul className="max-h-[520px] space-y-1 overflow-y-auto">
              {newsletters.map((row) => {
                const selected = row.id === activeId;
                const display =
                  selected && active?.status !== "sent"
                    ? activeDisplay
                    : newsletterDisplayStatus(row);
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => openNewsletter(row)}
                      className={cn(
                        "w-full rounded-2xl px-3 py-2.5 text-left transition",
                        selected
                          ? "bg-orange-50 dark:bg-orange-500/10"
                          : "hover:bg-zinc-100 dark:hover:bg-zinc-800",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                            {row.name || "Untitled"}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-zinc-500">
                            {row.subject || "No subject"}
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "shrink-0 text-[10px]",
                            display.className,
                          )}
                        >
                          {display.label}
                        </Badge>
                      </div>
                      <div className="mt-1 text-[10px] text-zinc-400">
                        {row.last_sent_at
                          ? `Sent ${format(new Date(row.last_sent_at), "MMM d")} · ${row.last_sent_count}`
                          : `Updated ${formatDistanceToNow(new Date(row.updated_at), { addSuffix: true })}`}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Composer */}
        <section className="rounded-3xl bg-white p-5 shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900 md:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold tracking-tight">Composer</h3>
              <p className="text-xs text-muted-foreground">
                {active
                  ? active.status === "sent"
                    ? "Previously sent — edit and send again anytime."
                    : activeDisplay.label === "Ready"
                      ? "Saved and ready — pick recipients to send."
                      : "Add subject and body, then save. Status becomes Sent after you send."
                  : "New newsletter — save to add it to the library."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {active ? (
                <Badge
                  variant="outline"
                  className={cn("text-[10px]", activeDisplay.className)}
                >
                  {activeDisplay.label}
                </Badge>
              ) : null}
              {active?.status !== "sent" ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full border-0 bg-zinc-100 dark:bg-zinc-800"
                  onClick={() => void deleteDraft(active!.id)}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Delete
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                className="rounded-full border-0 bg-zinc-100 dark:bg-zinc-800"
                disabled={previewLoading}
                onClick={() => void openPreview()}
              >
                {previewLoading ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                )}
                Preview
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="rounded-full border-0 bg-zinc-100 dark:bg-zinc-800"
                disabled={saving || sending}
                onClick={() => void saveDraft()}
              >
                {saving ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                )}
                Save
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Internal draft name"
                className="mt-1 h-10 w-full rounded-xl bg-zinc-100 px-3 text-sm outline-none ring-orange-500/30 focus:ring-2 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                Subject
              </label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Email subject line"
                className="mt-1 h-10 w-full rounded-xl bg-zinc-100 px-3 text-sm font-semibold outline-none ring-orange-500/30 focus:ring-2 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                Body
              </label>
              <div className="overflow-visible rounded-xl bg-zinc-50/80 dark:bg-zinc-900/50">
                <div className="p-1 sm:p-1.5">
                  <EmailBodyEditor
                    ref={editorRef}
                    value={body}
                    onChange={setBody}
                    seedKey={`${activeId ?? "new"}-${editorSeed}`}
                    disabled={sending}
                  />
                </div>
                <TebnuEmailFooterPreview />
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Footer and unsubscribe link are added automatically when you
                send.
              </p>
            </div>
          </div>
        </section>

        {/* Recipients */}
        <section className="rounded-3xl bg-white p-4 shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900 md:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-zinc-500">
              <Users className="h-3.5 w-3.5 text-sky-600" />
              Recipients
            </div>
            <span className="text-[11px] font-semibold tabular-nums text-zinc-500">
              {selectedCount} selected
            </span>
          </div>

          <div className="mb-3 space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
              Newsletter to send
            </label>
            <div className="relative">
              <Newspaper className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-orange-500" />
              <select
                value={activeId ?? ""}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) {
                    blankComposer();
                    return;
                  }
                  const row = newsletters.find((n) => n.id === id);
                  if (row) openNewsletter(row);
                }}
                className="h-10 w-full appearance-none rounded-xl bg-zinc-100 py-2 pl-9 pr-8 text-sm font-semibold outline-none ring-orange-500/30 focus:ring-2 dark:bg-zinc-800"
              >
                <option value="">Select a newsletter…</option>
                {newsletters.map((n) => {
                  const display =
                    n.id === activeId && active?.status !== "sent"
                      ? activeDisplay
                      : newsletterDisplayStatus(n);
                  return (
                    <option key={n.id} value={n.id}>
                      {(n.name || n.subject || "Untitled").slice(0, 48)}
                      {` · ${display.label.toLowerCase()}`}
                    </option>
                  );
                })}
              </select>
            </div>
            {active ? (
              <p className="truncate text-[11px] text-zinc-500">
                {active.subject?.trim()
                  ? `Subject: ${active.subject}`
                  : "No subject yet — edit in the composer."}
              </p>
            ) : (
              <p className="text-[11px] text-zinc-500">
                Pick a draft from the library, or create one first.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, email, city…"
                className="h-9 w-full rounded-full bg-zinc-100 pl-9 pr-3 text-sm outline-none ring-orange-500/30 focus:ring-2 dark:bg-zinc-800"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-8 rounded-full bg-zinc-100 px-3 text-xs font-semibold outline-none dark:bg-zinc-800"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={showExcluded}
                  onChange={(e) => setShowExcluded(e.target.checked)}
                  className="rounded border-zinc-300"
                />
                Show excluded
              </label>
              <button
                type="button"
                onClick={toggleSelectAllVisible}
                className="ml-auto text-[11px] font-bold text-orange-600 hover:underline"
              >
                {allVisibleSelected ? "Clear visible" : "Select all visible"}
              </button>
            </div>
          </div>

          <div className="mt-3 max-h-[360px] overflow-y-auto">
            {loadingRecipients && recipients.length === 0 ? (
              <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading members…
              </div>
            ) : visibleRecipients.length === 0 ? (
              <p className="py-8 text-sm text-muted-foreground">
                No matching recipients.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {visibleRecipients.map((r) => {
                  const checked = Boolean(selectedIds[r.id]);
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        disabled={r.suppressed}
                        onClick={() => toggleRecipient(r.id, r.suppressed)}
                        className={cn(
                          "flex w-full items-center gap-2.5 px-1 py-2.5 text-left transition",
                          r.suppressed
                            ? "cursor-not-allowed opacity-50"
                            : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                            checked
                              ? "border-orange-500 bg-orange-500 text-white"
                              : "border-zinc-300 dark:border-zinc-600",
                          )}
                        >
                          {checked ? <Check className="h-3 w-3" /> : null}
                        </span>
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={r.photoUrl || undefined} />
                          <AvatarFallback className="text-[10px]">
                            {initials(r.fullName, r.email)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold">
                            {r.fullName || "Unnamed"}
                          </div>
                          <div className="truncate text-[11px] text-zinc-500">
                            {r.email}
                            {r.role ? ` · ${r.role}` : ""}
                            {r.city ? ` · ${r.city}` : ""}
                          </div>
                          {r.suppressed ? (
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-rose-500">
                              Unsubscribed
                            </div>
                          ) : r.lastActiveAt ? (
                            <div className="text-[10px] text-zinc-400">
                              Active{" "}
                              {formatDistanceToNow(new Date(r.lastActiveAt), {
                                addSuffix: true,
                              })}
                            </div>
                          ) : null}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="mt-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
            <Button
              className="w-full rounded-full"
              disabled={sending || selectedCount === 0 || !activeId}
              onClick={() => void sendNewsletter()}
            >
              {sending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-4 w-4" />
              )}
              {activeId
                ? `Send to ${selectedCount || "…"}`
                : "Select a newsletter"}
            </Button>
            <p className="mt-2 text-center text-[11px] text-zinc-500">
              {active
                ? `Sending “${(active.name || active.subject || "Untitled").slice(0, 40)}”. Max 200 per batch.`
                : "Choose a newsletter above, then select recipients."}
            </p>
          </div>
        </section>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="flex h-[90vh] max-w-4xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
            <div className="min-w-0">
              <DialogTitle className="text-base font-bold">
                Email preview
              </DialogTitle>
              <p className="mt-0.5 truncate text-xs text-zinc-500">
                Subject: {subject.trim() || "(No subject)"}
              </p>
            </div>
            <div className="mr-6 inline-flex items-center rounded-full bg-zinc-100 p-1 dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition",
                  previewDevice === "desktop"
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-900 dark:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400",
                )}
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition",
                  previewDevice === "mobile"
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-900 dark:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400",
                )}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Mobile
              </button>
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-auto bg-zinc-100 p-4 dark:bg-zinc-950">
            {previewLoading ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Rendering email…
              </div>
            ) : (
              <iframe
                title="Newsletter email preview"
                srcDoc={previewHtml}
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                className={cn(
                  "mx-auto block h-full min-h-[560px] rounded-2xl border border-zinc-200/80 bg-white shadow-sm transition-all dark:border-zinc-800",
                  previewDevice === "mobile" ? "w-[390px]" : "w-full",
                )}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
