import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AdminPageSkeleton } from "@/components/admin/AdminPageSkeleton";
import { apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import {
  Activity,
  ArrowLeft,
  FlaskConical,
  Loader2,
  Mail,
  RefreshCw,
  Route,
} from "lucide-react";

type UserEngagement = {
  state: Record<string, unknown> | null;
  events: Array<Record<string, unknown>>;
  decisions: Array<Record<string, unknown>>;
  jobs: Array<Record<string, unknown>>;
  logs: Array<Record<string, unknown>>;
  enrollments: Array<Record<string, unknown>>;
};

function asString(value: unknown, fallback = "—") {
  if (value == null || value === "") return fallback;
  return String(value);
}

function asDate(value: unknown) {
  if (!value) return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

export default function AdminEngagementUserPage() {
  const { userId } = useParams<{ userId: string }>();
  const [data, setData] = useState<UserEngagement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [simulation, setSimulation] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!userId) return;
    setError(null);
    try {
      const res = await apiGet<UserEngagement>(
        `/api/admin/engagement/users/${userId}`,
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load user");
    }
  }

  useEffect(() => {
    void load();
  }, [userId]);

  async function simulate() {
    if (!userId) return;
    setBusy(true);
    try {
      const res = await apiPost(
        `/api/admin/engagement/users/${userId}/simulate`,
        {},
      );
      setSimulation(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setBusy(false);
    }
  }

  const state = data?.state;
  const activation = asString(state?.activation_status, "unknown");
  const tags = useMemo(() => {
    const raw = state?.behaviour_tags;
    return Array.isArray(raw) ? raw.map(String) : [];
  }, [state]);

  if (!data && !error) return <AdminPageSkeleton summaryCards={3} columns={3} />;

  if (error && !data) {
    return (
      <div className="admin-page min-h-screen overflow-y-auto bg-[#F6F4F1] p-6 dark:bg-zinc-950 md:h-[calc(100dvh-4rem)] md:min-h-0">
        <p className="text-red-600">{error}</p>
        <Button asChild variant="outline" className="mt-4 rounded-full">
          <Link to="/admin/engagement">Back</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="admin-page relative min-h-screen overflow-y-auto overscroll-contain bg-[#F6F4F1] pb-12 dark:bg-zinc-950 md:h-[calc(100dvh-4rem)] md:min-h-0">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.12),_transparent_55%)]"
      />
      <div className="relative mx-auto w-full max-w-none space-y-5 px-4 py-4 md:px-6 md:py-6 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2 rounded-full">
              <Link to="/admin/engagement">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Engagement Center
              </Link>
            </Button>
            <h1 className="text-3xl font-black tracking-tight">Member journey</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              <Link
                className="font-medium text-orange-600 hover:underline"
                to={`/admin/members/${userId}`}
              >
                Open member 360
              </Link>
              <span className="mx-2 text-zinc-300">·</span>
              <span className="font-mono text-[11px]">{userId}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => void load()}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button
              className="rounded-full"
              disabled={busy}
              onClick={() => void simulate()}
            >
              {busy ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
              )}
              Simulate 14-day journey
            </Button>
          </div>
        </div>

        {error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            icon={Activity}
            label="Activation"
            value={activation.replace(/_/g, " ")}
          />
          <StatCard
            icon={Mail}
            label="Emails logged"
            value={String(data?.logs?.length ?? 0)}
          />
          <StatCard
            icon={Route}
            label="Enrollments"
            value={String(data?.enrollments?.length ?? 0)}
          />
          <StatCard
            icon={FlaskConical}
            label="Decisions"
            value={String(data?.decisions?.length ?? 0)}
          />
        </div>

        {tags.length ? (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="capitalize">
                {tag.replace(/_/g, " ")}
              </Badge>
            ))}
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Recent decisions" empty="No decisions yet">
            {(data?.decisions ?? []).slice(0, 12).map((row, idx) => {
              const outcome = asString(row.outcome);
              const when = asDate(row.created_at);
              return (
                <Row
                  key={asString(row.id, String(idx))}
                  title={asString(row.communication_type_id, "decision")}
                  meta={`${outcome} · ${asString(row.reason_code)}`}
                  right={when ? format(when, "MMM d, HH:mm") : undefined}
                  tone={
                    outcome === "SEND"
                      ? "good"
                      : outcome === "BLOCK" || outcome === "CANCEL"
                        ? "bad"
                        : "neutral"
                  }
                />
              );
            })}
          </Panel>

          <Panel title="Delivery logs" empty="No emails logged">
            {(data?.logs ?? []).slice(0, 12).map((row, idx) => {
              const when = asDate(row.sent_at || row.created_at);
              return (
                <Row
                  key={asString(row.id, String(idx))}
                  title={asString(row.subject, asString(row.communication_type_id))}
                  meta={`${asString(row.status)} · ${asString(row.to_email)}`}
                  right={when ? format(when, "MMM d, HH:mm") : undefined}
                />
              );
            })}
          </Panel>

          <Panel title="Jobs" empty="No jobs">
            {(data?.jobs ?? []).slice(0, 12).map((row, idx) => {
              const when = asDate(row.created_at);
              return (
                <Row
                  key={asString(row.id, String(idx))}
                  title={asString(row.communication_type_id)}
                  meta={`${asString(row.status)} · ${asString(row.origin)}`}
                  right={when ? format(when, "MMM d, HH:mm") : undefined}
                />
              );
            })}
          </Panel>

          <Panel title="Events" empty="No events">
            {(data?.events ?? []).slice(0, 12).map((row, idx) => {
              const when = asDate(row.occurred_at || row.created_at);
              return (
                <Row
                  key={asString(row.id, String(idx))}
                  title={asString(row.event_name || row.event_type, "event")}
                  meta={asString(row.source, "engagement")}
                  right={when ? format(when, "MMM d, HH:mm") : undefined}
                />
              );
            })}
          </Panel>
        </div>

        <Panel title="Enrollments" empty="Not enrolled">
          {(data?.enrollments ?? []).map((row, idx) => (
            <Row
              key={asString(row.id, String(idx))}
              title={asString(
                (row.engagement_journeys as { name?: string } | undefined)?.name,
                asString(row.journey_id, "Journey"),
              )}
              meta={`${asString(row.status)} · enrolled ${
                asDate(row.enrolled_at)
                  ? format(asDate(row.enrolled_at) as Date, "MMM d, yyyy")
                  : "—"
              }`}
            />
          ))}
        </Panel>

        {simulation ? (
          <section className="overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
              <h2 className="text-lg font-bold tracking-tight">Simulation result</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Dry-run of the 14-day journey for this member.
              </p>
            </div>
            <pre className="max-h-96 overflow-auto p-5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
              {JSON.stringify(simulation, null, 2)}
            </pre>
          </section>
        ) : null}

        <details className="rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="cursor-pointer text-sm font-semibold">
            Raw behaviour state
          </summary>
          <pre className="mt-3 max-h-80 overflow-auto rounded-2xl bg-zinc-950 p-4 text-xs text-zinc-100">
            {JSON.stringify(state, null, 2)}
          </pre>
        </details>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-3xl border border-zinc-200/90 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-wide text-zinc-500">
          {label}
        </div>
        <Icon className="h-4 w-4 text-orange-500" />
      </div>
      <div className="mt-2 text-xl font-black capitalize tracking-tight">{value}</div>
    </div>
  );
}

function Panel({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: ReactNode;
}) {
  const childArray = Array.isArray(children) ? children : [children];
  const hasItems = childArray.filter(Boolean).length > 0;

  return (
    <section className="overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
        <h2 className="font-bold tracking-tight">{title}</h2>
      </div>
      <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {hasItems ? (
          children
        ) : (
          <div className="px-5 py-8 text-sm text-muted-foreground">{empty}</div>
        )}
      </div>
    </section>
  );
}

function Row({
  title,
  meta,
  right,
  tone = "neutral",
}: {
  title: string;
  meta: string;
  right?: string;
  tone?: "neutral" | "good" | "bad";
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 py-3">
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold">{title}</div>
        <div className="truncate text-xs text-muted-foreground">{meta}</div>
      </div>
      <div className="shrink-0 text-right">
        {tone !== "neutral" ? (
          <span
            className={cn(
              "mb-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
              tone === "good"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-red-50 text-red-700",
            )}
          >
            {tone === "good" ? "send" : "blocked"}
          </span>
        ) : null}
        {right ? (
          <div className="text-[11px] tabular-nums text-zinc-500">{right}</div>
        ) : null}
      </div>
    </div>
  );
}
