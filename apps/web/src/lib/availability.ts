/** Public weekly hours stored in `profiles.availability`. */

export const AVAILABILITY_DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export type AvailabilityDayName = (typeof AVAILABILITY_DAYS)[number];

export type AvailabilityDay = {
  day: AvailabilityDayName;
  on: boolean;
  start: string;
  end: string;
};

export type ProfileAvailability = {
  timezone: string;
  weeklySchedule: AvailabilityDay[];
  flexible: boolean;
  minimumNoticeHours: number;
};

export const NOTICE_HOUR_OPTIONS = [0, 1, 2, 4, 12, 24, 48] as const;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function defaultAvailability(timezone = deviceTimezone()): ProfileAvailability {
  const row = (day: AvailabilityDayName, on: boolean, end: string): AvailabilityDay => ({
    day,
    on,
    start: "09:00",
    end,
  });
  return {
    timezone,
    weeklySchedule: [
      row("Sunday", true, "18:00"),
      row("Monday", true, "18:00"),
      row("Tuesday", true, "18:00"),
      row("Wednesday", true, "18:00"),
      row("Thursday", true, "15:00"),
      row("Friday", true, "13:00"),
      row("Saturday", false, "18:00"),
    ],
    flexible: false,
    minimumNoticeHours: 2,
  };
}

function clockMinutes(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

export function clampEndAfterStart(start: string, end: string): string {
  if (!TIME_RE.test(start) || !TIME_RE.test(end)) return end;
  if (clockMinutes(end) >= clockMinutes(start) + 60) return end;
  const next = clockMinutes(start) + 60;
  if (next >= 24 * 60) return "23:45";
  const hour = Math.floor(next / 60);
  const minute = next % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** `null` means the public card stays hidden. Anything else must be a 7-day schedule. */
export function parseAvailability(value: unknown): ProfileAvailability | null {
  if (value == null) return null;
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.timezone !== "string" || !raw.timezone.trim()) return null;
  if (typeof raw.flexible !== "boolean") return null;
  const notice = Number(raw.minimumNoticeHours);
  if (!Number.isFinite(notice) || notice < 0 || notice > 168) return null;
  if (Math.round(notice) !== notice) return null;
  if (!Array.isArray(raw.weeklySchedule) || raw.weeklySchedule.length !== 7) return null;

  const weeklySchedule: AvailabilityDay[] = [];
  for (let index = 0; index < 7; index += 1) {
    const row = raw.weeklySchedule[index];
    if (!row || typeof row !== "object") return null;
    const day = (row as { day?: unknown }).day;
    const on = (row as { on?: unknown }).on;
    const start = (row as { start?: unknown }).start;
    const end = (row as { end?: unknown }).end;
    if (day !== AVAILABILITY_DAYS[index]) return null;
    if (typeof on !== "boolean") return null;
    if (typeof start !== "string" || !TIME_RE.test(start)) return null;
    if (typeof end !== "string" || !TIME_RE.test(end)) return null;
    weeklySchedule.push({
      day: AVAILABILITY_DAYS[index],
      on,
      start,
      end,
    });
  }

  return {
    timezone: raw.timezone.trim(),
    weeklySchedule,
    flexible: raw.flexible,
    minimumNoticeHours: Math.round(notice),
  };
}

export function hasAnyAvailableDay(value: ProfileAvailability): boolean {
  return value.weeklySchedule.some((day) => day.on);
}

function dayTimeInZone(timezone: string, now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return {
    day: part("weekday"),
    minutes: Number(part("hour")) * 60 + Number(part("minute")),
  };
}

export function availabilityTodayIndex(value: ProfileAvailability, now = new Date()): number {
  try {
    const zoned = dayTimeInZone(value.timezone, now);
    const index = AVAILABILITY_DAYS.indexOf(zoned.day as AvailabilityDayName);
    return index < 0 ? 0 : index;
  } catch {
    return 0;
  }
}

export type AvailabilityStatus =
  | { kind: "open"; end: string }
  | { kind: "next"; offset: number; day: AvailabilityDayName; start: string }
  | { kind: "arrangement" }
  | { kind: "none" };

/** Open/closed in the profile owner's timezone. */
export function availabilityStatus(value: ProfileAvailability, now = new Date()): AvailabilityStatus {
  let zoned: { day: string; minutes: number };
  try {
    zoned = dayTimeInZone(value.timezone, now);
  } catch {
    zoned = dayTimeInZone(deviceTimezone(), now);
  }
  const todayIndex = Math.max(0, AVAILABILITY_DAYS.indexOf(zoned.day as AvailabilityDayName));
  const today = value.weeklySchedule[todayIndex];
  if (
    today?.on &&
    zoned.minutes >= clockMinutes(today.start) &&
    zoned.minutes < clockMinutes(today.end)
  ) {
    return { kind: "open", end: today.end };
  }
  for (let offset = 0; offset < 7; offset += 1) {
    const row = value.weeklySchedule[(todayIndex + offset) % 7];
    if (!row?.on) continue;
    if (offset === 0 && clockMinutes(row.start) <= zoned.minutes) continue;
    return { kind: "next", offset, day: row.day, start: row.start };
  }
  if (value.flexible) return { kind: "arrangement" };
  return { kind: "none" };
}

export function summarizeSchedule(
  value: ProfileAvailability,
  dayLabel: (index: number) => string,
): string[] {
  const groups: string[] = [];
  const schedule = value.weeklySchedule;
  let start = 0;
  while (start < schedule.length) {
    if (!schedule[start]?.on) {
      start += 1;
      continue;
    }
    let end = start;
    while (
      end + 1 < schedule.length &&
      schedule[end + 1]?.on &&
      schedule[end + 1]?.start === schedule[start]?.start &&
      schedule[end + 1]?.end === schedule[start]?.end
    ) {
      end += 1;
    }
    groups.push(
      `${dayLabel(start)}${end > start ? ` – ${dayLabel(end)}` : ""} ${schedule[start].start}–${schedule[start].end}`,
    );
    start = end + 1;
  }
  return groups;
}

export function copyHoursToEnabledDays(value: ProfileAvailability): ProfileAvailability {
  const source = value.weeklySchedule.find((day) => day.on);
  if (!source) return value;
  return {
    ...value,
    weeklySchedule: value.weeklySchedule.map((day) =>
      day.on ? { ...day, start: source.start, end: source.end } : day,
    ),
  };
}
