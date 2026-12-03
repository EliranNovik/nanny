import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import {
  Check,
  CheckCircle2,
  Loader2,
  Search,
  Send,
  UserRound,
  X,
} from "lucide-react";

export type TestRecipient = {
  id: string;
  fullName: string | null;
  role: string | null;
  photoUrl: string | null;
  city: string | null;
  lastActiveAt: string | null;
  email: string;
};

export type TestableTemplate = {
  id: string;
  name: string;
  status?: string | null;
  subject?: string | null;
  hasContent?: boolean;
};

type Props = {
  /** Pre-select a single template (e.g. from journey email card). */
  fixedTypeId?: string;
  templates?: TestableTemplate[];
  compact?: boolean;
  className?: string;
};

export function TemplateTestSend({
  fixedTypeId,
  templates: templatesProp,
  compact = false,
  className,
}: Props) {
  const [templates, setTemplates] = useState<TestableTemplate[]>(
    templatesProp ?? [],
  );
  const [recipients, setRecipients] = useState<TestRecipient[]>([]);
  const [selectedById, setSelectedById] = useState<Record<string, TestRecipient>>(
    {},
  );
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [loadingTypes, setLoadingTypes] = useState(
    !templatesProp?.length && !fixedTypeId,
  );
  const [templateQuery, setTemplateQuery] = useState("");
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [approvedOnly, setApprovedOnly] = useState(true);
  const [userSearch, setUserSearch] = useState("");
  const [debouncedUserSearch, setDebouncedUserSearch] = useState("");
  const [typeId, setTypeId] = useState(fixedTypeId || "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const templatePickerRef = useRef<HTMLDivElement | null>(null);
  const recipientsRequestId = useRef(0);

  useEffect(() => {
    if (fixedTypeId) setTypeId(fixedTypeId);
  }, [fixedTypeId]);

  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (!templatePickerRef.current?.contains(e.target as Node)) {
        setTemplateMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  useEffect(() => {
    if (templatesProp?.length) {
      setTemplates(templatesProp);
      return;
    }
    if (fixedTypeId) return;
    setLoadingTypes(true);
    apiGet<{
      types: Array<{
        id: string;
        name: string;
        email_templates?: Array<{
          status: string;
          subject: string | null;
          html_body: string | null;
          text_body: string | null;
        }>;
      }>;
    }>("/api/admin/engagement/communication-types")
      .then((res) => {
        setTemplates(
          (res.types ?? []).map((t) => {
            const tpl =
              t.email_templates?.find((x) => x.subject) || t.email_templates?.[0];
            return {
              id: t.id,
              name: t.name,
              status: tpl?.status ?? "draft",
              subject: tpl?.subject ?? null,
              hasContent: Boolean(
                tpl?.subject?.trim() && (tpl.html_body || tpl.text_body),
              ),
            };
          }),
        );
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load templates"),
      )
      .finally(() => setLoadingTypes(false));
  }, [templatesProp, fixedTypeId]);

  const loadRecipients = useCallback(async (q = "") => {
    const requestId = ++recipientsRequestId.current;
    setLoadingRecipients(true);
    try {
      const qs = new URLSearchParams({ limit: "80" });
      if (q.trim()) qs.set("q", q.trim());
      const res = await apiGet<{ recipients: TestRecipient[] }>(
        `/api/admin/engagement/test-recipients?${qs.toString()}`,
      );
      if (requestId !== recipientsRequestId.current) return;
      setRecipients(res.recipients ?? []);
    } catch (err) {
      if (requestId !== recipientsRequestId.current) return;
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      if (requestId === recipientsRequestId.current) {
        setLoadingRecipients(false);
      }
    }
  }, []);

  // Instant local typing; short debounce for server filter
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedUserSearch(userSearch.trim());
    }, 120);
    return () => window.clearTimeout(handle);
  }, [userSearch]);

  useEffect(() => {
    void loadRecipients(debouncedUserSearch);
  }, [debouncedUserSearch, loadRecipients]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === typeId) || null,
    [templates, typeId],
  );

  const filteredTemplates = useMemo(() => {
    const q = templateQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (approvedOnly && t.status !== "approved") return false;
      if (!q) return true;
      const hay = `${t.name} ${t.id} ${t.subject || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [templates, templateQuery, approvedOnly]);

  // Instant client-side filter while the API catch-up request is in flight
  const visibleRecipients = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return recipients;
    return recipients.filter((r) => {
      const hay = `${r.fullName || ""} ${r.email} ${r.city || ""} ${r.role || ""} ${r.id}`.toLowerCase();
      return hay.includes(q);
    });
  }, [recipients, userSearch]);

  const selectedUsers = useMemo(
    () => Object.values(selectedById),
    [selectedById],
  );
  const selectedCount = selectedUsers.length;

  function pickTemplate(t: TestableTemplate) {
    setTypeId(t.id);
    setTemplateQuery(t.name);
    setTemplateMenuOpen(false);
    setSuccess(null);
  }

  function toggleUser(r: TestRecipient) {
    setSelectedById((prev) => {
      const next = { ...prev };
      if (next[r.id]) delete next[r.id];
      else next[r.id] = r;
      return next;
    });
    setSuccess(null);
  }

  function selectAllVisible() {
    setSelectedById((prev) => {
      const next = { ...prev };
      for (const r of visibleRecipients) next[r.id] = r;
      return next;
    });
    setSuccess(null);
  }

  function clearSelected() {
    setSelectedById({});
    setSuccess(null);
  }

  async function sendTest() {
    if (!typeId || selectedCount === 0) {
      setError("Pick a template and at least one active user.");
      return;
    }
    setSending(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await apiPost<{
        ok: boolean;
        subject: string;
        typeName: string;
        sentCount: number;
        failedCount: number;
        to: string[];
      }>(`/api/admin/engagement/templates/${typeId}/test-send`, {
        userIds: selectedUsers.map((u) => u.id),
      });
      const failedNote =
        res.failedCount > 0 ? ` ${res.failedCount} failed.` : "";
      setSuccess(
        `Sent “${res.subject}” to ${res.sentCount} user${res.sentCount === 1 ? "" : "s"}${failedNote}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test send failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-3xl bg-white shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900",
        className,
      )}
    >
      {!compact ? (
        <div className="bg-[linear-gradient(135deg,rgba(249,115,22,0.08),transparent_55%)] px-5 py-4 md:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Test send</h2>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                Search a template, multi-select active members, and deliver via
                Resend. Bypasses pause and frequency caps. Subject is prefixed with
                [TEST].
              </p>
            </div>
            <Badge className="rounded-full border-0 bg-zinc-100 text-[10px] text-zinc-700 hover:bg-zinc-100">
              Resend · live inbox
            </Badge>
          </div>
        </div>
      ) : null}

      <div
        className={cn(
          "grid gap-5",
          compact ? "p-3" : "p-4 md:grid-cols-2 md:p-6",
          fixedTypeId && "!grid-cols-1",
        )}
      >
        {!fixedTypeId ? (
          <div className="relative space-y-4" ref={templatePickerRef}>
            <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
              1 · Template
            </label>
            {loadingTypes ? (
              <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading templates…
              </div>
            ) : (
              <>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      value={templateQuery}
                      onChange={(e) => {
                        setTemplateQuery(e.target.value);
                        setTemplateMenuOpen(true);
                        if (typeId && e.target.value !== selectedTemplate?.name) {
                          setTypeId("");
                        }
                        setSuccess(null);
                      }}
                      onFocus={() => setTemplateMenuOpen(true)}
                      placeholder="Search templates by name, id, or subject…"
                      className="h-11 w-full rounded-2xl bg-zinc-100 py-2 pl-9 pr-9 text-sm outline-none ring-orange-500/30 transition placeholder:text-zinc-400 focus:ring-2 dark:bg-zinc-800"
                    />
                    {templateQuery || typeId ? (
                      <button
                        type="button"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-700"
                        onClick={() => {
                          setTemplateQuery("");
                          setTypeId("");
                          setTemplateMenuOpen(true);
                          setSuccess(null);
                        }}
                        aria-label="Clear template"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setApprovedOnly((v) => !v);
                      setTemplateMenuOpen(true);
                    }}
                    className={cn(
                      "h-11 shrink-0 rounded-2xl px-3.5 text-xs font-semibold transition",
                      approvedOnly
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
                    )}
                    aria-pressed={approvedOnly}
                  >
                    Active only
                  </button>
                </div>

                {templateMenuOpen ? (
                  <div className="absolute z-20 mt-1.5 max-h-64 w-full overflow-y-auto rounded-2xl bg-white shadow-[0_20px_50px_-20px_rgba(15,23,42,0.45)] dark:bg-zinc-900">
                    {filteredTemplates.length === 0 ? (
                      <div className="px-3 py-3 text-sm text-muted-foreground">
                        {approvedOnly && !templateQuery.trim()
                          ? "No approved templates yet. Turn off Active only to see drafts."
                          : `No templates match “${templateQuery}”.`}
                      </div>
                    ) : (
                      filteredTemplates.map((t) => {
                        const active = t.id === typeId;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => pickTemplate(t)}
                            className={cn(
                              "flex w-full items-start gap-2 px-3.5 py-2.5 text-left transition hover:bg-zinc-50 dark:hover:bg-zinc-800",
                              active && "bg-orange-50 dark:bg-orange-500/10",
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-semibold">
                                {t.name}
                              </div>
                              <div className="truncate text-[11px] text-muted-foreground">
                                {t.id}
                                {t.subject ? ` · ${t.subject}` : ""}
                              </div>
                            </div>
                            <Badge
                              className={cn(
                                "shrink-0 border-0 text-[10px] capitalize",
                                t.status === "approved"
                                  ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                                  : "bg-amber-100 text-amber-800 hover:bg-amber-100",
                              )}
                            >
                              {t.hasContent === false
                                ? "empty"
                                : t.status || "draft"}
                            </Badge>
                          </button>
                        );
                      })
                    )}
                  </div>
                ) : null}
              </>
            )}
            {selectedTemplate?.subject ? (
              <div className="rounded-2xl bg-zinc-100/90 px-3 py-2.5 dark:bg-zinc-950/40">
                <div className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">
                  Subject preview
                </div>
                <div className="mt-0.5 truncate text-sm font-semibold">
                  [TEST] {selectedTemplate.subject}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Pick a saved template with subject and body.
              </p>
            )}
          </div>
        ) : null}

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
              {fixedTypeId ? "Active Tebnu users" : "2 · Recipients"}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedCount > 0 ? (
                <Badge className="bg-orange-500 text-[10px] hover:bg-orange-500">
                  {selectedCount} selected
                </Badge>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 rounded-full px-2 text-[11px]"
                disabled={visibleRecipients.length === 0}
                onClick={selectAllVisible}
              >
                Select visible
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 rounded-full px-2 text-[11px]"
                disabled={selectedCount === 0}
                onClick={clearSelected}
              >
                Clear
              </Button>
            </div>
          </div>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search name, city, email, or user id"
              className="h-11 w-full rounded-2xl bg-zinc-100 py-2 pl-10 pr-9 text-sm outline-none ring-orange-500/30 transition placeholder:text-zinc-400 focus:ring-2 dark:bg-zinc-800"
            />
            {userSearch ? (
              <button
                type="button"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
                onClick={() => setUserSearch("")}
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
            {loadingRecipients ? (
              <Loader2 className="pointer-events-none absolute right-9 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-zinc-400" />
            ) : null}
          </div>

          {selectedCount > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {selectedUsers.slice(0, 12).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => toggleUser(u)}
                  className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-1 text-[11px] font-medium text-orange-900 dark:bg-orange-500/15 dark:text-orange-200"
                  title="Click to remove"
                >
                  {u.fullName || u.email}
                  <X className="h-3 w-3 opacity-70" />
                </button>
              ))}
              {selectedCount > 12 ? (
                <span className="self-center text-[11px] text-muted-foreground">
                  +{selectedCount - 12} more
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-2xl bg-zinc-100/80 p-1.5 dark:bg-zinc-950/40">
            {loadingRecipients && visibleRecipients.length === 0 ? (
              <div className="flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading active users…
              </div>
            ) : visibleRecipients.length === 0 ? (
              <div className="px-2 py-3 text-sm text-muted-foreground">
                No users match your search.
              </div>
            ) : (
              visibleRecipients.map((r) => {
                const selected = Boolean(selectedById[r.id]);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleUser(r)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors",
                      selected
                        ? "bg-orange-100 dark:bg-orange-500/15"
                        : "hover:bg-white dark:hover:bg-zinc-900",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-md",
                        selected
                          ? "bg-orange-500 text-white"
                          : "bg-zinc-200 text-transparent dark:bg-zinc-700",
                      )}
                    >
                      {selected ? <Check className="h-3 w-3" /> : null}
                    </span>
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={r.photoUrl || undefined} />
                      <AvatarFallback>
                        {(r.fullName || "?").slice(0, 1)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">
                        {r.fullName || "Unknown"}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {r.email}
                        {r.role ? ` · ${r.role}` : ""}
                        {r.city ? ` · ${r.city}` : ""}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      {r.lastActiveAt ? (
                        <div className="text-[10px] text-muted-foreground">
                          {formatDistanceToNow(new Date(r.lastActiveAt), {
                            addSuffix: true,
                          })}
                        </div>
                      ) : (
                        <UserRound className="ml-auto h-3.5 w-3.5 text-zinc-400" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className={cn("space-y-3", !fixedTypeId && "md:col-span-2")}>
          {error ? (
            <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          ) : null}
          {success ? (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{success}</span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-zinc-100/90 px-4 py-3 dark:bg-zinc-950/40">
            <div className="text-xs text-muted-foreground">
              {typeId
                ? selectedCount > 0
                  ? `Ready to send to ${selectedCount} recipient${selectedCount === 1 ? "" : "s"}`
                  : "Select at least one recipient"
                : "Select a template to continue"}
            </div>
            <Button
              className="rounded-full"
              disabled={sending || !typeId || selectedCount === 0}
              onClick={() => void sendTest()}
            >
              {sending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-4 w-4" />
              )}
              {sending
                ? "Sending…"
                : selectedCount > 1
                  ? `Send test to ${selectedCount} users`
                  : selectedCount === 1
                    ? `Send test to ${selectedUsers[0]?.email || "1 user"}`
                    : "Send test"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
