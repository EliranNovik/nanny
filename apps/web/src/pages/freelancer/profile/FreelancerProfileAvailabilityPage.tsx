import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ProfileSubpageLayout } from "@/components/profile/ProfileSubpageLayout";
import { AvailabilityCard } from "@/components/profile/PublicProfileAppFeatures";
import { useAuth } from "@/context/AuthContext";
import type { FreelancerProfileFormContext } from "@/hooks/useFreelancerProfileForm";
import { supabase } from "@/lib/supabase";
import {
  AVAILABILITY_DAYS,
  NOTICE_HOUR_OPTIONS,
  clampEndAfterStart,
  copyHoursToEnabledDays,
  defaultAvailability,
  hasAnyAvailableDay,
  parseAvailability,
  type AvailabilityDay,
  type ProfileAvailability,
} from "@/lib/availability";
import { Bell, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function snapQuarter(value: string): string {
  const match = /^(\d{2}):(\d{2})/.exec(value);
  if (!match) return value;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || hour > 23) return "23:45";
  const snapped = Math.round(minute / 15) * 15;
  if (snapped >= 60) {
    if (hour >= 23) return "23:45";
    return `${String(hour + 1).padStart(2, "0")}:00`;
  }
  return `${String(hour).padStart(2, "0")}:${String(snapped).padStart(2, "0")}`;
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) =>
  String(hour).padStart(2, "0"),
);
const MINUTE_OPTIONS = ["00", "15", "30", "45"];

function splitClock(value: string): { hour: string; minute: string } {
  const match = /^(\d{2}):(\d{2})/.exec(value);
  const hourNum = match ? Number(match[1]) : 9;
  const minuteNum = match ? Number(match[2]) : 0;
  const hour = HOUR_OPTIONS[Math.min(23, Math.max(0, hourNum))] ?? "09";
  const minute =
    MINUTE_OPTIONS.find((item) => Number(item) === minuteNum) ??
    MINUTE_OPTIONS.reduce((closest, item) =>
      Math.abs(Number(item) - minuteNum) < Math.abs(Number(closest) - minuteNum)
        ? item
        : closest,
    );
  return { hour, minute };
}

function HourMinuteSelect({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (next: string) => void;
}) {
  const { hour, minute } = splitClock(value);
  const fieldClass =
    "h-9 rounded-xl border border-border bg-background px-2 text-sm tabular-nums disabled:opacity-50";
  return (
    <span className="inline-flex items-center gap-1" dir="ltr">
      <select
        value={hour}
        disabled={disabled}
        aria-label="Hour"
        onChange={(event) => onChange(`${event.target.value}:${minute}`)}
        className={fieldClass}
      >
        {HOUR_OPTIONS.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <span className="text-muted-foreground">:</span>
      <select
        value={minute}
        disabled={disabled}
        aria-label="Minute"
        onChange={(event) => onChange(`${hour}:${event.target.value}`)}
        className={fieldClass}
      >
        {MINUTE_OPTIONS.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </span>
  );
}

function weekdayName(index: number, language: string) {
  return new Intl.DateTimeFormat(language, { weekday: "long" }).format(
    new Date(2023, 0, 1 + index),
  );
}

export default function FreelancerProfileAvailabilityPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const ctx = useOutletContext<FreelancerProfileFormContext | undefined>();
  const [shown, setShown] = useState(false);
  const [draft, setDraft] = useState<ProfileAvailability | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const skipSave = useRef(true);
  const deviceZone = deviceTimezone();

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    skipSave.current = true;
    void supabase
      .from("profiles")
      .select("availability")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        const parsed = error ? null : parseAvailability(data?.availability);
        setShown(Boolean(parsed));
        setDraft(parsed ?? defaultAvailability(deviceTimezone()));
        setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!hydrated || !userId || !draft) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    const payload = shown ? draft : null;
    const timer = window.setTimeout(() => {
      setSaveState("saving");
      void supabase
        .from("profiles")
        .update({ availability: payload })
        .eq("id", userId)
        .then(({ error }) => {
          setSaveState(error ? "error" : "saved");
          if (error) return;
          queryClient.setQueriesData(
            { queryKey: ["searchHelperProfiles"] },
            (current) => {
              if (!Array.isArray(current)) return current;
              return current.map((row) =>
                row && typeof row === "object" && "id" in row && row.id === userId
                  ? { ...row, availability: payload }
                  : row,
              );
            },
          );
        });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [draft, shown, hydrated, userId, queryClient]);

  function updateDay(index: number, patch: Partial<AvailabilityDay>) {
    setDraft((current) => {
      if (!current) return current;
      const weeklySchedule = current.weeklySchedule.map((day, dayIndex) => {
        if (dayIndex !== index) return day;
        const next = { ...day, ...patch };
        if ("start" in patch || "end" in patch) {
          let start = snapQuarter(next.start);
          const end = snapQuarter(next.end);
          if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return day;
          if (start > "22:45") start = "22:45";
          next.start = start;
          next.end = clampEndAfterStart(start, end);
        }
        return next;
      });
      return { ...current, weeklySchedule };
    });
  }

  const canPreview = Boolean(
    draft && shown && (hasAnyAvailableDay(draft) || draft.flexible),
  );

  return (
    <ProfileSubpageLayout
      title={t("profile.availability")}
      description={t("profile.weeklyHours.description")}
    >
      <div className="space-y-6">
        {ctx ? (
          <Card className="overflow-hidden border border-border/50 shadow-sm">
            <div
              className={cn(
                "p-6 transition-colors",
                ctx.data.available_now ? "bg-emerald-500/10" : "bg-muted/40",
              )}
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                  <div
                    className={cn(
                      "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
                      ctx.data.available_now
                        ? "bg-emerald-500"
                        : "bg-muted-foreground/20",
                    )}
                  >
                    {ctx.data.available_now ? (
                      <CheckCircle2 className="h-6 w-6 text-white" />
                    ) : (
                      <Bell className="h-6 w-6 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold">
                      {ctx.data.available_now
                        ? t("profile.weeklyHours.available")
                        : t("profile.weeklyHours.notAvailable")}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {ctx.data.available_now
                        ? t("profile.weeklyHours.jobRequestsOn")
                        : t("profile.weeklyHours.jobRequestsOff")}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={ctx.data.available_now}
                  disabled={ctx.availabilitySaving}
                  onCheckedChange={(checked) => void ctx.setAvailableNowAndSave(checked)}
                />
              </div>
            </div>
          </Card>
        ) : null}

        <Card className="space-y-5 border border-border/50 p-5 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-semibold">{t("profile.weeklyHours.showOnProfile")}</h3>
              <p className="text-sm text-muted-foreground">
                {t("profile.weeklyHours.showHint")}
              </p>
            </div>
            <Switch
              checked={shown}
              disabled={!hydrated}
              onCheckedChange={(checked) => {
                setShown(checked);
                if (checked) {
                  setDraft((current) => current ?? defaultAvailability(deviceZone));
                }
              }}
              aria-label={t("profile.weeklyHours.showOnProfile")}
            />
          </div>

          {hydrated && draft && shown ? (
            <>
              <div className="space-y-2">
                {draft.weeklySchedule.map((day, index) => (
                  <div
                    key={AVAILABILITY_DAYS[index]}
                    className={cn(
                      "flex flex-wrap items-center gap-3 rounded-2xl px-3 py-2",
                      day.on ? "bg-muted/40" : "opacity-60",
                    )}
                  >
                    <Switch
                      checked={day.on}
                      onCheckedChange={(checked) => updateDay(index, { on: checked })}
                      aria-label={weekdayName(index, i18n.language)}
                    />
                    <span className="min-w-[7.5rem] text-sm font-medium">
                      {weekdayName(index, i18n.language)}
                    </span>
                    <div className="ms-auto flex items-center gap-2" dir="ltr">
                      <HourMinuteSelect
                        value={day.start}
                        disabled={!day.on}
                        onChange={(next) => updateDay(index, { start: next })}
                      />
                      <span className="text-muted-foreground">–</span>
                      <HourMinuteSelect
                        value={day.end}
                        disabled={!day.on}
                        onChange={(next) => updateDay(index, { end: next })}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                disabled={!draft.weeklySchedule.some((day) => day.on)}
                onClick={() => setDraft((current) => (current ? copyHoursToEnabledDays(current) : current))}
              >
                {t("profile.weeklyHours.copyHours")}
              </Button>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold">{t("profile.weeklyHours.flexible")}</p>
                  <p className="text-sm text-muted-foreground">
                    {t("profile.weeklyHours.flexibleHint")}
                  </p>
                </div>
                <Switch
                  checked={draft.flexible}
                  onCheckedChange={(checked) =>
                    setDraft((current) => (current ? { ...current, flexible: checked } : current))
                  }
                />
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold">{t("profile.weeklyHours.notice")}</p>
                <div className="flex flex-wrap gap-2">
                  {NOTICE_HOUR_OPTIONS.map((hours) => (
                    <button
                      key={hours}
                      type="button"
                      onClick={() =>
                        setDraft((current) =>
                          current ? { ...current, minimumNoticeHours: hours } : current,
                        )
                      }
                      className={cn(
                        "h-8 rounded-full px-3 text-xs font-semibold",
                        draft.minimumNoticeHours === hours
                          ? "bg-orange-500 text-white"
                          : "bg-muted text-foreground",
                      )}
                    >
                      {t("profile.weeklyHours.hours", { count: hours })}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  {t("profile.weeklyHours.timezone")}: {draft.timezone}
                </p>
                {draft.timezone !== deviceZone ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setDraft((current) =>
                        current ? { ...current, timezone: deviceZone } : current,
                      )
                    }
                  >
                    {t("profile.weeklyHours.useDevice")}
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}

          <p
            className={cn(
              "text-xs",
              saveState === "error" ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {saveState === "saving"
              ? t("profile.weeklyHours.saving")
              : saveState === "saved"
                ? t("profile.weeklyHours.saved")
                : saveState === "error"
                  ? t("profile.weeklyHours.saveError")
                  : null}
          </p>
        </Card>

        <div>
          <h3 className="mb-2 text-sm font-semibold text-muted-foreground">
            {t("profile.weeklyHours.preview")}
          </h3>
          {canPreview ? (
            <AvailabilityCard value={draft} />
          ) : shown ? (
            <p className="text-sm text-muted-foreground">{t("profile.weeklyHours.needADay")}</p>
          ) : null}
        </div>
      </div>
    </ProfileSubpageLayout>
  );
}
