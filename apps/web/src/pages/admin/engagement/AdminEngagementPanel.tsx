import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AdminMemberLink } from "@/components/admin/AdminMemberLink";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  FlaskConical,
  Loader2,
  Mail,
  Pause,
  Play,
  RefreshCw,
  Route,
  Search,
  Send,
  ShieldAlert,
  UserMinus,
  Users,
  Zap,
} from "lucide-react";
import { AdminEngagementNewsletter } from "@/pages/admin/engagement/AdminEngagementNewsletter";
import { TemplateTestSend } from "@/pages/admin/engagement/TemplateTestSend";

type OverviewPayload = {
  overview: {
    usersInJourney: number;
    registeredLast14d: number;
    activationRate: number;
    activatedLast14d: number;
    emergencyPause: boolean;
    logsCount: number;
    deliveryStats?: {
      sent: number;
      delivered: number;
      opened: number;
      clicked: number;
      bounced: number;
      pending: number;
      postponed: number;
      skipped: number;
      blocked: number;
      failed: number;
    };
  };
  settings: {
    emergency_pause: boolean;
    quiet_hours_start?: number;
    quiet_hours_end?: number;
    max_engagement_per_48h: number;
    max_engagement_per_7d: number;
    max_onboarding_engagement: number;
  };
};

type Journey = {
  id: string;
  key: string;
  name: string;
  status: string;
  duration_days: number;
};

type EmailItem = {
  id: string;
  typeId: string;
  typeName: string;
  subject?: string | null;
  status: string;
  to?: string | null;
  at?: string | null;
  scheduledFor?: string | null;
  origin?: string | null;
};

type EnrollmentRow = {
  enrollmentId: string;
  userId: string;
  status: string;
  enrolledAt: string;
  journeyDay: number;
  currentCheckpoint: number;
  nextCheckpoint: number | null;
  stageLabel: string;
  activationStatus: string;
  behaviourTags: string[];
  lastActiveAt: string | null;
  lastEmailSentAt: string | null;
  emailsSentCount: number;
  emailsSent: EmailItem[];
  emailsPending: EmailItem[];
  emailsBlockedOrSkipped: EmailItem[];
  profile: {
    fullName: string | null;
    role: string | null;
    photoUrl: string | null;
    city: string | null;
  } | null;
};

type EnrollmentsPayload = {
  enrollments: EnrollmentRow[];
  stageCounts: Record<string, number>;
  checkpoints: number[];
  availableTemplates?: Array<{ typeId: string; subject: string }>;
  total: number;
};

const CHECKPOINT_LABELS: Record<number, string> = {
  0: "Welcome",
  1: "First activity",
  3: "Opportunities",
  5: "Features",
  7: "Week review",
  10: "Re-engage",
  14: "Final",
};

type TabId =
  | "overview"
  | "test"
  | "newsletter"
  | "journeys"
  | "members"
  | "unsubscribed";

const TABS: Array<{ id: TabId; label: string; accent: string }> = [
  { id: "overview", label: "Overview", accent: "decoration-orange-500" },
  { id: "test", label: "Test send", accent: "decoration-violet-500" },
  { id: "newsletter", label: "Newsletter", accent: "decoration-amber-500" },
  { id: "journeys", label: "Journeys", accent: "decoration-sky-600" },
  { id: "members", label: "Members", accent: "decoration-emerald-600" },
  { id: "unsubscribed", label: "Unsubscribed", accent: "decoration-rose-500" },
];

type UnsubscribeRow = {
  id: string;
  userId: string | null;
  email: string;
  reason: string;
  createdAt: string;
  fullName: string | null;
  photoUrl: string | null;
  source: string | null;
};

type UnsubscribesPayload = {
  stats: {
    unsubscribedCount: number;
    recipientsReached: number;
    unsubscribeRatePercent: number;
  };
  unsubscribes: UnsubscribeRow[];
};

export function AdminEngagementPanel({ compact = false }: { compact?: boolean }) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<OverviewPayload["overview"] | null>(null);
  const [settings, setSettings] = useState<OverviewPayload["settings"] | null>(null);
  const [settingsForm, setSettingsForm] = useState({
    quiet_hours_start: 22,
    quiet_hours_end: 8,
    max_engagement_per_48h: 1,
    max_engagement_per_7d: 3,
    max_onboarding_engagement: 6,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [retryingSkipped, setRetryingSkipped] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState<"active" | "all" | "completed">("active");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [sendingJobId, setSendingJobId] = useState<string | null>(null);
  const [availableTemplates, setAvailableTemplates] = useState<
    Array<{ typeId: string; subject: string }>
  >([]);
  const [selectedTypeByJobId, setSelectedTypeByJobId] = useState<Record<string, string>>({});
  const [previewJobId, setPreviewJobId] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<{
    to?: string;
    subject?: string;
    html?: string;
    typeId?: string;
    availableTemplates?: Array<{ typeId: string; subject: string; isDefault: boolean }>;
  } | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<TabId>("overview");
  const [unsubStats, setUnsubStats] = useState<UnsubscribesPayload["stats"] | null>(
    null,
  );
  const [unsubscribes, setUnsubscribes] = useState<UnsubscribeRow[]>([]);
  const [unsubSearch, setUnsubSearch] = useState("");

  const loadUnsubscribes = useCallback(async () => {
    try {
      const res = await apiGet<UnsubscribesPayload>(
        "/api/admin/engagement/unsubscribes",
      );
      setUnsubStats(res.stats);
      setUnsubscribes(res.unsubscribes ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load unsubscribes",
      );
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const statusQuery = statusFilter === "all" ? "all" : statusFilter;
      const [ov, j, e] = await Promise.all([
        apiGet<OverviewPayload>("/api/admin/engagement/overview"),
        apiGet<{ journeys: Journey[] }>("/api/admin/engagement/journeys"),
        apiGet<EnrollmentsPayload>(
          `/api/admin/engagement/enrollments?status=${statusQuery}&limit=300`,
        ),
      ]);
      setOverview(ov.overview);
      setSettings(ov.settings);
      setSettingsForm({
        quiet_hours_start: ov.settings?.quiet_hours_start ?? 22,
        quiet_hours_end: ov.settings?.quiet_hours_end ?? 8,
        max_engagement_per_48h: ov.settings?.max_engagement_per_48h ?? 1,
        max_engagement_per_7d: ov.settings?.max_engagement_per_7d ?? 3,
        max_onboarding_engagement: ov.settings?.max_onboarding_engagement ?? 6,
      });
      setJourneys(j.journeys);
      setEnrollments(e.enrollments);
      setStageCounts(e.stageCounts);
      setAvailableTemplates(e.availableTemplates ?? []);
      await loadUnsubscribes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load engagement data");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, loadUnsubscribes]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredUnsubscribes = useMemo(() => {
    const q = unsubSearch.trim().toLowerCase();
    if (!q) return unsubscribes;
    return unsubscribes.filter((row) => {
      const hay = `${row.fullName || ""} ${row.email} ${row.userId || ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [unsubscribes, unsubSearch]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrollments.filter((row) => {
      if (stageFilter !== "all") {
        if (stageFilter.startsWith("day_")) {
          if (row.status !== "active") return false;
          if (`day_${row.currentCheckpoint}` !== stageFilter) return false;
        } else if (row.status !== stageFilter) {
          return false;
        }
      }
      if (!q) return true;
      const name = row.profile?.fullName?.toLowerCase() ?? "";
      return name.includes(q) || row.userId.toLowerCase().includes(q);
    });
  }, [enrollments, search, stageFilter]);

  const activeJourney = journeys.find((j) => j.status === "active");
  const paused = Boolean(settings?.emergency_pause);
  const launchChecks = useMemo(
    () => [
      {
        done: !paused,
        title: "Sending is live",
        detail: paused
          ? "Resume sends from the command bar"
          : "Emergency pause is off",
      },
      {
        done: Boolean(activeJourney),
        title: "Onboarding journey active",
        detail: activeJourney
          ? `${activeJourney.name} is active`
          : "Activate a journey in the Journeys tab",
      },
      {
        done: (overview?.logsCount ?? 0) > 0,
        title: "Delivery verified",
        detail: "Use Test send to confirm Resend + footer render",
      },
      {
        done: (overview?.usersInJourney ?? 0) > 0,
        title: "Members enrolled",
        detail: "New accounts enroll from the database (web, iOS, and Android)",
      },
    ],
    [paused, activeJourney, overview?.logsCount, overview?.usersInJourney],
  );
  const launchDoneCount = launchChecks.filter((c) => c.done).length;
  const launchReady = launchDoneCount === launchChecks.length;

  async function togglePause() {
    if (!settings) return;
    setBusy(true);
    try {
      const res = await apiPatch<{ settings: OverviewPayload["settings"] }>(
        "/api/admin/engagement/settings",
        { emergency_pause: !settings.emergency_pause },
      );
      setSettings(res.settings);
      setOverview((prev) =>
        prev ? { ...prev, emergencyPause: res.settings.emergency_pause } : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update pause");
    } finally {
      setBusy(false);
    }
  }

  async function setJourneyStatus(id: string, status: "active" | "paused") {
    setBusy(true);
    try {
      await apiPatch(`/api/admin/engagement/journeys/${id}`, { status });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update journey");
    } finally {
      setBusy(false);
    }
  }

  async function runWorker() {
    setBusy(true);
    try {
      await apiPost("/api/admin/engagement/process", {});
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Worker failed");
    } finally {
      setBusy(false);
    }
  }

  async function openJobPreview(jobId: string, overrideTypeId?: string) {
    setPreviewJobId(jobId);
    setPreviewLoading(true);
    setPreviewError(null);
    if (!overrideTypeId) setPreviewData(null);
    try {
      const qs = overrideTypeId
        ? `?typeId=${encodeURIComponent(overrideTypeId)}`
        : "";
      const res = await apiGet<{
        ok: boolean;
        to?: string;
        subject?: string;
        html?: string;
        typeId?: string;
        availableTemplates?: Array<{ typeId: string; subject: string; isDefault: boolean }>;
      }>(`/api/admin/engagement/jobs/${jobId}/preview${qs}`);
      setPreviewData(res);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Could not load email preview");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function sendBlockedEmail(jobId: string, overrideTypeId?: string) {
    setSendingJobId(jobId);
    setError(null);
    setActionNotice(null);
    try {
      await apiPost(`/api/admin/engagement/jobs/${jobId}/send`, {
        ...(overrideTypeId ? { typeId: overrideTypeId } : {}),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send email");
    } finally {
      setSendingJobId(null);
    }
  }

  async function retrySkipped() {
    setRetryingSkipped(true);
    setError(null);
    setActionNotice(null);
    try {
      const res = await apiPost<{ resetCount?: number }>(
        "/api/admin/engagement/jobs/retry-skipped",
        {},
      );
      setActionNotice(
        `Re-queued ${res.resetCount ?? 0} skipped job${res.resetCount === 1 ? "" : "s"} and ran worker.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not retry skipped jobs");
    } finally {
      setRetryingSkipped(false);
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setActionNotice(null);
    try {
      const res = await apiPatch<{ settings: OverviewPayload["settings"] }>(
        "/api/admin/engagement/settings",
        {
          quiet_hours_start: Number(settingsForm.quiet_hours_start),
          quiet_hours_end: Number(settingsForm.quiet_hours_end),
          max_engagement_per_48h: Number(settingsForm.max_engagement_per_48h),
          max_engagement_per_7d: Number(settingsForm.max_engagement_per_7d),
          max_onboarding_engagement: Number(settingsForm.max_onboarding_engagement),
        },
      );
      setSettings(res.settings);
      setActionNotice("Saved quiet hours & frequency caps.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setSavingSettings(false);
    }
  }

  if (loading && !overview) {
    return (
      <div className="flex items-center justify-center rounded-3xl bg-white py-20 text-muted-foreground shadow-[0_12px_40px_-24px_rgba(15,23,42,0.35)] dark:bg-zinc-900/80">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading engagement…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      ) : null}

      {/* Command bar — sits on page background */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide",
              paused
                ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                paused ? "bg-amber-500" : "bg-emerald-500",
              )}
            />
            {paused ? "Sends paused" : "Live sending"}
          </span>
          {activeJourney ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 shadow-sm dark:bg-zinc-900 dark:text-zinc-200">
              <Route className="h-3 w-3 text-orange-500" />
              {activeJourney.name}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-zinc-500 shadow-sm dark:bg-zinc-900">
              No active journey
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void load()}
            className="h-9 rounded-full border-0 bg-white shadow-sm dark:bg-zinc-900"
          >
            <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", busy && "animate-spin")} />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void runWorker()}
            className="h-9 rounded-full border-0 bg-white shadow-sm dark:bg-zinc-900"
          >
            <Zap className="mr-1.5 h-3.5 w-3.5" />
            Run process
          </Button>
          <Button
            size="sm"
            disabled={busy || !settings}
            onClick={() => void togglePause()}
            className="h-9 rounded-full"
            variant={paused ? "default" : "destructive"}
          >
            {paused ? (
              <>
                <Play className="mr-1.5 h-3.5 w-3.5" /> Resume
              </>
            ) : (
              <>
                <Pause className="mr-1.5 h-3.5 w-3.5" /> Pause
              </>
            )}
          </Button>
          {!compact ? (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="h-9 rounded-full border-0 bg-white shadow-sm dark:bg-zinc-900"
            >
              <Link to="/admin/engagement">
                Full page
                <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {paused ? (
        <div className="flex items-start gap-2 rounded-2xl bg-amber-50/90 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Emergency pause is on. Queued engagement emails will not send until you
            resume (templates still need to be approved).
          </p>
        </div>
      ) : null}

      {/* KPI strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="In journey"
          value={String(overview?.usersInJourney ?? 0)}
          hint="Active enrollments"
          icon={Users}
        />
        <KpiCard
          label="Activation 14d"
          value={`${overview?.activationRate ?? 0}%`}
          hint={`${overview?.activatedLast14d ?? 0} activated`}
          icon={CheckCircle2}
        />
        <KpiCard
          label="Emails logged"
          value={String(overview?.logsCount ?? 0)}
          hint="Last 14 days"
          icon={Mail}
        />
        <KpiCard
          label="New signups"
          value={String(overview?.registeredLast14d ?? 0)}
          hint="Registered last 14d"
          icon={Activity}
        />
      </div>

      {/* Tabs — same style as AI Bot page */}
      <nav className="flex flex-wrap items-center gap-1" aria-label="Engagement sections">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-xl px-3 py-2 text-xl font-extrabold tracking-tight transition-colors sm:text-3xl",
                active
                  ? cn(
                      "text-zinc-900 underline decoration-2 underline-offset-8 dark:text-zinc-50",
                      t.accent,
                    )
                  : "text-zinc-400 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </nav>

      {actionNotice ? (
        <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200">
          {actionNotice}
        </div>
      ) : null}

      {tab === "overview" ? (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="rounded-3xl bg-white p-5 shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900 md:p-6">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight">Launch checklist</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Confirm these before opening the journey to new signups.
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide",
                  launchReady
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
                )}
              >
                {launchReady
                  ? "Ready to launch"
                  : `${launchDoneCount} of ${launchChecks.length} ready`}
              </span>
            </div>

            <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  launchReady ? "bg-emerald-500" : "bg-orange-500",
                )}
                style={{
                  width: `${(launchDoneCount / launchChecks.length) * 100}%`,
                }}
              />
            </div>

            <ol className="relative">
              {launchChecks.map((item, index) => (
                <ChecklistItem
                  key={item.title}
                  step={index + 1}
                  done={item.done}
                  title={item.title}
                  detail={item.detail}
                  isLast={index === launchChecks.length - 1}
                />
              ))}
            </ol>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-zinc-100 pt-5 dark:border-zinc-800">
              <Button
                size="sm"
                className="rounded-full"
                onClick={() => setTab("test")}
              >
                <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
                Open test send
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="rounded-full border-0 bg-zinc-100 dark:bg-zinc-800"
                onClick={() => setTab("journeys")}
              >
                Manage journeys
              </Button>
            </div>
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900 md:p-6">
            <h2 className="text-lg font-bold tracking-tight">Stage mix</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Where members sit in the 14-day path right now.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {Object.entries(stageCounts).length === 0 ? (
                <p className="text-sm text-muted-foreground">No stage data yet.</p>
              ) : (
                Object.entries(stageCounts).map(([key, count]) => {
                  const label = key.startsWith("day_")
                    ? `Day ${key.replace("day_", "")} · ${CHECKPOINT_LABELS[Number(key.replace("day_", ""))] || "checkpoint"}`
                    : key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setStageFilter(key);
                        setTab("members");
                      }}
                      className="rounded-2xl bg-zinc-100 px-3 py-2 text-left transition hover:bg-orange-50 dark:bg-zinc-800/80 dark:hover:bg-orange-500/10"
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                        {label}
                      </div>
                      <div className="mt-0.5 text-xl font-black tabular-nums">{count}</div>
                    </button>
                  );
                })
              )}
            </div>
            <div className="mt-5 rounded-2xl bg-zinc-100/90 px-4 py-3 text-xs leading-relaxed text-zinc-600 dark:bg-zinc-950/50 dark:text-zinc-400">
              Caps: {settings?.max_engagement_per_48h ?? "—"} / 48h ·{" "}
              {settings?.max_engagement_per_7d ?? "—"} / 7d · onboarding max{" "}
              {settings?.max_onboarding_engagement ?? "—"}.
            </div>
          </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-3xl bg-white p-5 shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold tracking-tight">Delivery & decisions (14d)</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Outcomes across queued jobs and Resend webhook events.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full border-0 bg-zinc-100 dark:bg-zinc-800"
                  disabled={retryingSkipped || (overview?.deliveryStats?.skipped ?? 0) === 0}
                  onClick={() => void retrySkipped()}
                >
                  {retryingSkipped ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  Retry skipped ({overview?.deliveryStats?.skipped ?? 0})
                </Button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {[
                  { label: "Sent", value: overview?.deliveryStats?.sent ?? 0 },
                  { label: "Delivered", value: overview?.deliveryStats?.delivered ?? 0 },
                  { label: "Opened", value: overview?.deliveryStats?.opened ?? 0 },
                  { label: "Clicked", value: overview?.deliveryStats?.clicked ?? 0 },
                  { label: "Bounced", value: overview?.deliveryStats?.bounced ?? 0 },
                  { label: "Pending", value: overview?.deliveryStats?.pending ?? 0 },
                  { label: "Postponed", value: overview?.deliveryStats?.postponed ?? 0 },
                  { label: "Skipped", value: overview?.deliveryStats?.skipped ?? 0 },
                  { label: "Blocked", value: overview?.deliveryStats?.blocked ?? 0 },
                  { label: "Failed", value: overview?.deliveryStats?.failed ?? 0 },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl bg-zinc-100/90 px-3 py-2.5 dark:bg-zinc-800/80"
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                      {stat.label}
                    </div>
                    <div className="mt-0.5 text-lg font-black tabular-nums">{stat.value}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-3xl bg-white p-5 shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900 md:p-6">
              <h2 className="text-lg font-bold tracking-tight">Quiet hours & frequency caps</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Control local quiet window (24h clock) and maximum engagement emails per member.
              </p>
              <form onSubmit={(e) => void saveSettings(e)} className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    Quiet start (hour)
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={settingsForm.quiet_hours_start}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          quiet_hours_start: Number(e.target.value),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm font-semibold tabular-nums dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </label>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    Quiet end (hour)
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={settingsForm.quiet_hours_end}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          quiet_hours_end: Number(e.target.value),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm font-semibold tabular-nums dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </label>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    Max / 48h
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={settingsForm.max_engagement_per_48h}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          max_engagement_per_48h: Number(e.target.value),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm font-semibold tabular-nums dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </label>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    Max / 7d
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={settingsForm.max_engagement_per_7d}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          max_engagement_per_7d: Number(e.target.value),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm font-semibold tabular-nums dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </label>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    Onboarding max
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={settingsForm.max_onboarding_engagement}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          max_onboarding_engagement: Number(e.target.value),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm font-semibold tabular-nums dark:border-zinc-700 dark:bg-zinc-800"
                    />
                  </label>
                </div>
                <div className="pt-1">
                  <Button
                    type="submit"
                    size="sm"
                    className="rounded-full"
                    disabled={savingSettings}
                  >
                    {savingSettings ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    Save rules
                  </Button>
                </div>
              </form>
            </section>
          </div>
        </div>
      ) : null}

      {tab === "test" ? (
        <TemplateTestSend className="shadow-[0_18px_50px_-28px_rgba(15,23,42,0.28)]" />
      ) : null}

      {tab === "newsletter" ? <AdminEngagementNewsletter /> : null}

      {tab === "journeys" ? (
        <section className="overflow-hidden rounded-3xl bg-white shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900">
          <div className="px-5 py-4">
            <h2 className="text-lg font-bold tracking-tight">Journeys</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Edit templates on a journey, approve copy, then activate when ready.
            </p>
          </div>
          <div className="space-y-2 px-3 pb-4">
            {journeys.map((journey) => {
              const isActive = journey.status === "active";
              return (
                <div
                  key={journey.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-zinc-50/90 px-4 py-4 dark:bg-zinc-950/40"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold tracking-tight">{journey.name}</h3>
                      <Badge
                        className={cn(
                          "border-0 capitalize",
                          isActive
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100"
                            : "bg-zinc-200 text-zinc-700 hover:bg-zinc-200",
                        )}
                      >
                        {journey.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {journey.key} · {journey.duration_days} days
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline" className="rounded-full">
                      <Link to={`/admin/engagement/journeys/${journey.id}`}>
                        Templates & details
                      </Link>
                    </Button>
                    {isActive ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-full"
                        disabled={busy}
                        onClick={() => void setJourneyStatus(journey.id, "paused")}
                      >
                        Pause journey
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="rounded-full"
                        disabled={busy}
                        onClick={() => void setJourneyStatus(journey.id, "active")}
                      >
                        Activate
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
            {journeys.length === 0 ? (
              <div className="px-5 py-10 text-sm text-muted-foreground">
                No journeys found. Apply SQL migrations 173–175, then refresh.
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {tab === "members" ? (
        <section className="overflow-hidden rounded-3xl bg-white shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Members in journey</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Stage, delivery, and pending communications for each enrollment.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "active" | "all" | "completed")
                  }
                  className="h-10 appearance-none rounded-2xl bg-zinc-100 py-2 pl-3.5 pr-9 text-xs font-semibold text-zinc-800 outline-none ring-orange-500/30 transition focus:ring-2 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  <option value="active">Active only</option>
                  <option value="completed">Completed</option>
                  <option value="all">All statuses</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name or user id"
                  className="h-10 min-w-[220px] rounded-2xl bg-zinc-100 py-2 pl-9 pr-3 text-xs font-medium outline-none ring-orange-500/30 transition placeholder:text-zinc-400 focus:ring-2 dark:bg-zinc-800"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 px-5 pb-3">
            <button
              type="button"
              onClick={() => setStageFilter("all")}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                stageFilter === "all"
                  ? "bg-orange-500 text-white"
                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300",
              )}
            >
              All stages
            </button>
            {Object.entries(stageCounts).map(([key, count]) => {
              const label = key.startsWith("day_")
                ? `Day ${key.replace("day_", "")}`
                : key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStageFilter(stageFilter === key ? "all" : key)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                    stageFilter === key
                      ? "bg-orange-500 text-white"
                      : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300",
                  )}
                >
                  {label}: {count}
                </button>
              );
            })}
          </div>

          <div className="overflow-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wide text-zinc-500 dark:bg-zinc-950/50">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Activation</th>
                  <th className="px-4 py-3">Emails</th>
                  <th className="px-4 py-3">Pending</th>
                  <th className="px-4 py-3">Last email</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-50 dark:divide-zinc-800/60">
                {filtered.map((row) => {
                  const expanded = expandedUserId === row.userId;
                  return (
                    <Fragment key={row.enrollmentId}>
                      <tr className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9 ring-2 ring-white dark:ring-zinc-900">
                              <AvatarImage src={row.profile?.photoUrl || undefined} />
                              <AvatarFallback>
                                {(row.profile?.fullName || "?").slice(0, 1)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <AdminMemberLink userId={row.userId}>
                                {row.profile?.fullName || "Unknown"}
                              </AdminMemberLink>
                              <div className="text-xs text-muted-foreground">
                                {row.profile?.role} · day {row.journeyDay}/14
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold">{row.stageLabel}</div>
                          <div className="text-xs text-muted-foreground">
                            {CHECKPOINT_LABELS[row.currentCheckpoint] || "Checkpoint"}
                            {row.nextCheckpoint != null
                              ? ` → next day ${row.nextCheckpoint}`
                              : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant="outline" className="capitalize">
                            {String(row.activationStatus).replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <Mail className="h-3.5 w-3.5 text-orange-500" />
                            {row.emailsSentCount}
                          </div>
                          <div className="mt-1 max-w-[220px] truncate text-xs text-muted-foreground">
                            {row.emailsSent
                              .slice(0, 2)
                              .map((e) => e.typeName)
                              .join(", ") || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 tabular-nums">
                          {row.emailsPending.length}
                        </td>
                        <td className="px-4 py-3.5 text-muted-foreground">
                          {row.lastEmailSentAt
                            ? format(new Date(row.lastEmailSentAt), "MMM d, HH:mm")
                            : "—"}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="rounded-full"
                              onClick={() =>
                                setExpandedUserId(expanded ? null : row.userId)
                              }
                            >
                              {expanded ? "Hide" : "Emails"}
                            </Button>
                            <Button asChild size="sm" className="rounded-full">
                              <Link to={`/admin/engagement/users/${row.userId}`}>
                                Open
                              </Link>
                            </Button>
                          </div>
                        </td>
                      </tr>
                      {expanded ? (
                        <tr className="bg-zinc-50/80 dark:bg-zinc-950/50">
                          <td colSpan={7} className="px-5 py-4">
                            <div className="grid gap-4 lg:grid-cols-3">
                              <EmailList
                                title="Received"
                                empty="No emails sent yet"
                                items={row.emailsSent.map((e) => ({
                                  title: String(e.typeName),
                                  meta: `${e.status}${e.at ? ` · ${format(new Date(String(e.at)), "MMM d, HH:mm")}` : ""}`,
                                  sub: e.subject || e.typeId,
                                }))}
                              />
                              <EmailList
                                title="Pending / postponed"
                                empty="Nothing queued"
                                items={row.emailsPending.map((e) => {
                                  const chosenType = selectedTypeByJobId[e.id] ?? e.typeId;
                                  return {
                                    id: e.id,
                                    title: String(e.typeName),
                                    meta: `${e.status}${e.scheduledFor ? ` · ${format(new Date(String(e.scheduledFor)), "MMM d, HH:mm")}` : ""}`,
                                    sub: e.origin || e.typeId,
                                    selectedTypeId: chosenType,
                                    availableTemplates,
                                    onSelectType: (nextTypeId: string) =>
                                      setSelectedTypeByJobId((prev) => ({
                                        ...prev,
                                        [e.id]: nextTypeId,
                                      })),
                                    actionLabel: "Send now",
                                    actionBusy: sendingJobId === e.id,
                                    onAction: () => void sendBlockedEmail(e.id, chosenType),
                                    onPreview: () => void openJobPreview(e.id, chosenType),
                                  };
                                })}
                              />
                              <EmailList
                                title="Blocked / skipped / failed"
                                empty="None"
                                items={row.emailsBlockedOrSkipped.map((e) => {
                                  const chosenType = selectedTypeByJobId[e.id] ?? e.typeId;
                                  return {
                                    id: e.id,
                                    title: String(e.typeName),
                                    meta: e.status,
                                    sub: e.typeId,
                                    selectedTypeId: chosenType,
                                    availableTemplates,
                                    onSelectType: (nextTypeId: string) =>
                                      setSelectedTypeByJobId((prev) => ({
                                        ...prev,
                                        [e.id]: nextTypeId,
                                      })),
                                    actionLabel: "Send",
                                    actionBusy: sendingJobId === e.id,
                                    onAction: () => void sendBlockedEmail(e.id, chosenType),
                                    onPreview: () => void openJobPreview(e.id, chosenType),
                                  };
                                })}
                              />
                            </div>
                            {row.behaviourTags?.length ? (
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {row.behaviourTags.map((tag) => (
                                  <Badge
                                    key={tag}
                                    variant="secondary"
                                    className="capitalize"
                                  >
                                    {tag.replace(/_/g, " ")}
                                  </Badge>
                                ))}
                              </div>
                            ) : null}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-16 text-center text-muted-foreground"
                    >
                      {loading
                        ? "Loading…"
                        : "No enrolled users yet. New accounts are enrolled from the database."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "unsubscribed" ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <KpiCard
              label="Unsubscribed"
              value={String(unsubStats?.unsubscribedCount ?? 0)}
              hint="Stopped automated emails"
              icon={UserMinus}
            />
            <KpiCard
              label="Recipients reached"
              value={String(unsubStats?.recipientsReached ?? 0)}
              hint="Users who received engagement email"
              icon={Mail}
            />
            <KpiCard
              label="Unsubscribe rate"
              value={`${unsubStats?.unsubscribeRatePercent ?? 0}%`}
              hint="Unsubscribed ÷ recipients"
              icon={Activity}
            />
          </div>

          <section className="overflow-hidden rounded-3xl bg-white shadow-[0_14px_40px_-28px_rgba(15,23,42,0.4)] dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight">
                  Unsubscribed members
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  People who opted out of automated engagement emails via the footer link.
                </p>
              </div>
              <div className="relative min-w-[220px] flex-1 sm:max-w-xs sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  value={unsubSearch}
                  onChange={(e) => setUnsubSearch(e.target.value)}
                  placeholder="Search name or email…"
                  className="h-10 w-full rounded-2xl bg-zinc-100 py-2 pl-9 pr-3 text-sm outline-none ring-orange-500/30 focus:ring-2 dark:bg-zinc-800"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wide text-zinc-500 dark:bg-zinc-950/60">
                  <tr>
                    <th className="px-5 py-3">Member</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Unsubscribed</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUnsubscribes.map((row) => (
                    <tr
                      key={row.id}
                      className="border-t border-zinc-100 dark:border-zinc-800"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={row.photoUrl || undefined} />
                            <AvatarFallback>
                              {(row.fullName || row.email || "?").slice(0, 1)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            {row.userId ? (
                              <AdminMemberLink
                                userId={row.userId}
                                className="truncate font-semibold hover:underline"
                              >
                                {row.fullName || "Member"}
                              </AdminMemberLink>
                            ) : (
                              <div className="truncate font-semibold">
                                {row.fullName || "Unknown"}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                        {row.email}
                      </td>
                      <td className="px-4 py-3 capitalize text-zinc-500">
                        {(row.source || "email footer").replace(/_/g, " ")}
                      </td>
                      <td className="px-4 py-3 text-zinc-500">
                        {row.createdAt
                          ? format(new Date(row.createdAt), "MMM d, yyyy HH:mm")
                          : "—"}
                      </td>
                    </tr>
                  ))}
                  {filteredUnsubscribes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-6 py-16 text-center text-muted-foreground"
                      >
                        {loading
                          ? "Loading…"
                          : "No unsubscribes yet."}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      <Dialog
        open={Boolean(previewJobId)}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewJobId(null);
            setPreviewData(null);
            setPreviewError(null);
          }
        }}
      >
        <DialogContent className="flex max-h-[88vh] max-w-3xl flex-col overflow-hidden p-0">
          <DialogHeader className="border-b px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pe-6">
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate text-base font-bold">
                  {previewData?.subject || "Email preview"}
                </DialogTitle>
                {previewData?.to ? (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    To: {previewData.to}
                  </p>
                ) : null}
              </div>
              {previewJobId && previewData?.html ? (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 shrink-0 rounded-full px-4"
                  disabled={sendingJobId === previewJobId || previewLoading}
                  onClick={async () => {
                    const id = previewJobId;
                    const chosenType = previewData?.typeId;
                    setPreviewJobId(null);
                    await sendBlockedEmail(id, chosenType);
                  }}
                >
                  {sendingJobId === previewJobId ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Send now
                </Button>
              ) : null}
            </div>
            {previewJobId && previewData?.availableTemplates?.length ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label
                  htmlFor="engagement-preview-template-select"
                  className="text-xs font-semibold text-zinc-500 dark:text-zinc-400"
                >
                  Template:
                </label>
                <select
                  id="engagement-preview-template-select"
                  value={previewData.typeId || ""}
                  disabled={previewLoading}
                  onChange={(e) => {
                    const nextTypeId = e.target.value;
                    if (nextTypeId && previewJobId) {
                      void openJobPreview(previewJobId, nextTypeId);
                    }
                  }}
                  className="h-8 min-w-0 max-w-full flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-900 outline-none focus:ring-2 focus:ring-orange-500/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  {previewData.availableTemplates.map((tpl) => (
                    <option key={tpl.typeId} value={tpl.typeId}>
                      {tpl.subject}
                      {tpl.isDefault ? " (Auto-selected)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto bg-zinc-100 p-4 dark:bg-zinc-950">
            {previewLoading ? (
              <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading preview…
              </div>
            ) : previewError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {previewError}
              </div>
            ) : previewData?.html ? (
              <iframe
                title="Email preview"
                srcDoc={previewData.html}
                className="h-[62vh] w-full rounded-xl border border-zinc-200 bg-white dark:border-zinc-800"
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: typeof Activity;
}) {
  return (
    <div className="rounded-2xl bg-white/90 p-5 shadow-sm dark:bg-zinc-900/80">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-bold uppercase tracking-wide text-zinc-500 sm:text-sm">
          {label}
        </div>
        <Icon className="h-8 w-8 text-orange-500 sm:h-9 sm:w-9" strokeWidth={1.75} />
      </div>
      <div className="mt-3 text-3xl font-black tracking-tight tabular-nums sm:text-4xl">
        {value}
      </div>
      <div className="mt-1.5 text-sm text-muted-foreground">{hint}</div>
    </div>
  );
}

function ChecklistItem({
  step,
  done,
  title,
  detail,
  isLast,
}: {
  step: number;
  done: boolean;
  title: string;
  detail: string;
  isLast?: boolean;
}) {
  return (
    <li className="relative flex gap-4 pb-5 last:pb-0">
      {!isLast ? (
        <span
          aria-hidden
          className={cn(
            "absolute start-[15px] top-8 bottom-0 w-px",
            done ? "bg-emerald-200 dark:bg-emerald-500/30" : "bg-zinc-200 dark:bg-zinc-700",
          )}
        />
      ) : null}
      <span
        className={cn(
          "relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
          done
            ? "bg-emerald-500 text-white shadow-[0_0_0_4px_rgba(16,185,129,0.12)]"
            : "bg-white text-zinc-400 ring-2 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-700",
        )}
      >
        {done ? <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} /> : step}
      </span>
      <div className="min-w-0 pt-0.5">
        <div
          className={cn(
            "text-sm font-semibold tracking-tight",
            done ? "text-zinc-900 dark:text-zinc-50" : "text-zinc-700 dark:text-zinc-200",
          )}
        >
          {title}
        </div>
        <div
          className={cn(
            "mt-0.5 text-sm leading-snug",
            done ? "text-zinc-500 dark:text-zinc-400" : "text-zinc-400 dark:text-zinc-500",
          )}
        >
          {detail}
        </div>
      </div>
    </li>
  );
}

function EmailList({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: Array<{
    id?: string;
    title: string;
    meta: string;
    sub: string;
    actionLabel?: string;
    actionBusy?: boolean;
    onAction?: () => void;
    onPreview?: () => void;
    selectedTypeId?: string;
    availableTemplates?: Array<{ typeId: string; subject: string }>;
    onSelectType?: (typeId: string) => void;
  }>;
}) {
  return (
    <div>
      <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
        {title}
      </div>
      {items.length === 0 ? (
        <div className="text-sm text-muted-foreground">{empty}</div>
      ) : (
        <ul className="space-y-2">
          {items.map((item, idx) => (
            <li
              key={item.id || `${item.title}-${idx}`}
              className="rounded-xl bg-white px-3 py-2 shadow-sm dark:bg-zinc-950"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium">{item.title}</div>
                  <div className="text-xs text-muted-foreground">{item.meta}</div>
                  <div className="truncate text-xs text-zinc-500">{item.sub}</div>
                </div>
                {item.onPreview || (item.onAction && item.actionLabel) ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.onPreview ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-full px-2.5"
                        onClick={item.onPreview}
                        title="Preview email"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span className="sr-only sm:not-sr-only sm:ml-1">Preview</span>
                      </Button>
                    ) : null}
                    {item.onAction && item.actionLabel ? (
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 rounded-full px-3"
                        disabled={item.actionBusy}
                        onClick={item.onAction}
                      >
                        {item.actionBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        Send
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {item.onSelectType && item.availableTemplates?.length ? (
                <div className="mt-2">
                  <select
                    aria-label="Choose email template"
                    value={item.selectedTypeId || ""}
                    onChange={(e) => item.onSelectType?.(e.target.value)}
                    className="h-8 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-800 outline-none focus:ring-2 focus:ring-orange-500/30 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    {item.availableTemplates.map((tpl) => (
                      <option key={tpl.typeId} value={tpl.typeId}>
                        {tpl.subject}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
