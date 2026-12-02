import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AdminMemberLink } from "@/components/admin/AdminMemberLink";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Mail,
  Pause,
  Play,
  RefreshCw,
  Route,
  Search,
  ShieldAlert,
  Users,
  Zap,
} from "lucide-react";
import { TemplateTestSend } from "@/pages/admin/engagement/TemplateTestSend";

type OverviewPayload = {
  overview: {
    usersInJourney: number;
    registeredLast14d: number;
    activationRate: number;
    activatedLast14d: number;
    emergencyPause: boolean;
    logsCount: number;
  };
  settings: {
    emergency_pause: boolean;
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

type TabId = "overview" | "test" | "journeys" | "members";

const TABS: Array<{ id: TabId; label: string; icon: typeof Activity }> = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "test", label: "Test send", icon: FlaskConical },
  { id: "journeys", label: "Journeys", icon: Route },
  { id: "members", label: "Members", icon: Users },
];

export function AdminEngagementPanel({ compact = false }: { compact?: boolean }) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<OverviewPayload["overview"] | null>(null);
  const [settings, setSettings] = useState<OverviewPayload["settings"] | null>(null);
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [statusFilter, setStatusFilter] = useState<"active" | "all" | "completed">("active");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<TabId>("overview");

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
      setJourneys(j.journeys);
      setEnrollments(e.enrollments);
      setStageCounts(e.stageCounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load engagement data");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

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

  if (loading && !overview) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-zinc-200/80 bg-white/80 py-20 text-muted-foreground shadow-sm dark:border-zinc-800 dark:bg-zinc-900/60">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading engagement…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      ) : null}

      {/* Command bar */}
      <section className="overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-[0_18px_50px_-28px_rgba(15,23,42,0.35)] dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3.5 dark:border-zinc-800 md:px-5">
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
              <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                <Route className="h-3 w-3 text-orange-500" />
                {activeJourney.name}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-500 dark:bg-zinc-800">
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
              className="h-9 rounded-full"
            >
              <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", busy && "animate-spin")} />
              Refresh
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void runWorker()}
              className="h-9 rounded-full"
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
              <Button asChild size="sm" variant="outline" className="h-9 rounded-full">
                <Link to="/admin/engagement">
                  Full page
                  <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
            ) : null}
          </div>
        </div>

        {paused ? (
          <div className="flex items-start gap-2 border-b border-amber-100 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100 md:px-5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Emergency pause is on. Queued engagement emails will not send until you
              resume (templates still need to be approved).
            </p>
          </div>
        ) : null}

        {/* KPI strip */}
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 md:p-5">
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

        {/* Tabs */}
        <div className="border-t border-zinc-100 px-2 dark:border-zinc-800 md:px-3">
          <div className="flex gap-1 overflow-x-auto py-2">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
                    active
                      ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                      : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {tab === "overview" ? (
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 md:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight">Launch checklist</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Confirm these before opening the journey to new signups.
                </p>
              </div>
            </div>
            <ul className="space-y-3">
              <ChecklistItem
                done={!paused}
                title="Sending is live"
                detail={paused ? "Resume sends from the command bar" : "Emergency pause is off"}
              />
              <ChecklistItem
                done={Boolean(activeJourney)}
                title="Onboarding journey active"
                detail={
                  activeJourney
                    ? `${activeJourney.name} is active`
                    : "Activate a journey in the Journeys tab"
                }
              />
              <ChecklistItem
                done={(overview?.logsCount ?? 0) > 0}
                title="Delivery verified"
                detail="Use Test send to confirm Resend + footer render"
              />
              <ChecklistItem
                done={(overview?.usersInJourney ?? 0) > 0}
                title="Members enrolled"
                detail="New signups enroll after onboarding completes"
              />
            </ul>
            <div className="mt-5 flex flex-wrap gap-2">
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
                className="rounded-full"
                onClick={() => setTab("journeys")}
              >
                Manage journeys
              </Button>
            </div>
          </section>

          <section className="rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 md:p-6">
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
                      className="rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-left transition hover:border-orange-300 hover:bg-orange-50/60 dark:border-zinc-700 dark:bg-zinc-800/60"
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
            <div className="mt-5 rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/80 px-4 py-3 text-xs leading-relaxed text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950/40 dark:text-zinc-400">
              Caps: {settings?.max_engagement_per_48h ?? "—"} / 48h ·{" "}
              {settings?.max_engagement_per_7d ?? "—"} / 7d · onboarding max{" "}
              {settings?.max_onboarding_engagement ?? "—"}.
            </div>
          </section>
        </div>
      ) : null}

      {tab === "test" ? (
        <TemplateTestSend className="border-zinc-200/90 shadow-[0_18px_50px_-28px_rgba(15,23,42,0.28)] dark:border-zinc-800" />
      ) : null}

      {tab === "journeys" ? (
        <section className="overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <h2 className="text-lg font-bold tracking-tight">Journeys</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Edit templates on a journey, approve copy, then activate when ready.
            </p>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {journeys.map((journey) => {
              const isActive = journey.status === "active";
              return (
                <div
                  key={journey.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold tracking-tight">{journey.name}</h3>
                      <Badge
                        variant="outline"
                        className={cn(
                          "capitalize",
                          isActive
                            ? "border-emerald-300 text-emerald-700"
                            : "border-zinc-300 text-zinc-600",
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
        <section className="overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Members in journey</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Stage, delivery, and pending communications for each enrollment.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "active" | "all" | "completed")
                }
                className="h-9 rounded-full border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value="active">Active only</option>
                <option value="completed">Completed</option>
                <option value="all">All statuses</option>
              </select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name or user id"
                  className="h-9 min-w-[200px] rounded-full border border-zinc-200 bg-zinc-50 py-2 pl-8 pr-3 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-zinc-100 px-5 py-3 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setStageFilter("all")}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                stageFilter === "all"
                  ? "border-orange-500 bg-orange-50 text-orange-700"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900",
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
                    "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                    stageFilter === key
                      ? "border-orange-500 bg-orange-50 text-orange-700"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900",
                  )}
                >
                  {label}: {count}
                </button>
              );
            })}
          </div>

          <div className="overflow-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="bg-zinc-50/90 text-[11px] font-bold uppercase tracking-wide text-zinc-500 dark:bg-zinc-800/60">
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
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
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
                                items={row.emailsPending.map((e) => ({
                                  title: String(e.typeName),
                                  meta: `${e.status}${e.scheduledFor ? ` · ${format(new Date(String(e.scheduledFor)), "MMM d, HH:mm")}` : ""}`,
                                  sub: e.origin || e.typeId,
                                }))}
                              />
                              <EmailList
                                title="Blocked / skipped / failed"
                                empty="None"
                                items={row.emailsBlockedOrSkipped.map((e) => ({
                                  title: String(e.typeName),
                                  meta: e.status,
                                  sub: e.typeId,
                                }))}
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
                        : "No enrolled users yet. New signups enroll after onboarding."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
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
    <div className="rounded-2xl border border-zinc-100 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
          {label}
        </div>
        <Icon className="h-4 w-4 text-orange-500" />
      </div>
      <div className="mt-2 text-2xl font-black tracking-tight tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
    </div>
  );
}

function ChecklistItem({
  done,
  title,
  detail,
}: {
  done: boolean;
  title: string;
  detail: string;
}) {
  return (
    <li className="flex gap-3 rounded-2xl border border-zinc-100 bg-zinc-50/70 px-3.5 py-3 dark:border-zinc-800 dark:bg-zinc-950/40">
      <span
        className={cn(
          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
          done
            ? "bg-emerald-500 text-white"
            : "border border-zinc-300 bg-white text-transparent dark:border-zinc-600 dark:bg-zinc-900",
        )}
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
      </span>
      <div>
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xs text-muted-foreground">{detail}</div>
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
  items: Array<{ title: string; meta: string; sub: string }>;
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
              key={`${item.title}-${idx}`}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
            >
              <div className="font-medium">{item.title}</div>
              <div className="text-xs text-muted-foreground">{item.meta}</div>
              <div className="truncate text-xs text-zinc-500">{item.sub}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
