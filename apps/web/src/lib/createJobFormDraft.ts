import { resolveRequestCategoryPreset } from "@/lib/requestHelpSuggestionCatalog";

/** Same localStorage key as before; payload is now a per-category map (version 3). */
export const CREATE_JOB_FORM_STORAGE_KEY = "create_job_form_data_v2";
const STORE_VERSION = 3;
const DRAFT_TTL_MS = 12 * 60 * 60 * 1000;

export type StoredCreateJobDraft = {
  savedAt: number;
  step: number;
  payload: Record<string, unknown>;
};

type DraftStore = {
  version: typeof STORE_VERSION;
  activeKey: string;
  drafts: Record<string, StoredCreateJobDraft>;
};

export function createJobFormDraftKey(
  serviceType: string | null | undefined,
  otherType?: string | null,
): string {
  const type = (serviceType || "").trim();
  if (!type) return "_";
  if (type === "other_help") {
    const sub = (otherType || "").trim();
    return sub ? `other_help:${sub}` : "other_help";
  }
  return type;
}

function emptyStore(): DraftStore {
  return { version: STORE_VERSION, activeKey: "_", drafts: {} };
}

function isFresh(savedAt: unknown): savedAt is number {
  return typeof savedAt === "number" && Number.isFinite(savedAt) && Date.now() - savedAt <= DRAFT_TTL_MS;
}

function pruneStore(store: DraftStore): DraftStore {
  const drafts: Record<string, StoredCreateJobDraft> = {};
  for (const [key, draft] of Object.entries(store.drafts)) {
    if (draft && isFresh(draft.savedAt)) drafts[key] = draft;
  }
  const activeKey = drafts[store.activeKey] ? store.activeKey : Object.keys(drafts)[0] || "_";
  return { version: STORE_VERSION, activeKey, drafts };
}

function migrateToStore(parsed: Record<string, unknown>): DraftStore {
  if (parsed.version === STORE_VERSION && parsed.drafts && typeof parsed.drafts === "object") {
    const draftsIn = parsed.drafts as Record<string, unknown>;
    const drafts: Record<string, StoredCreateJobDraft> = {};
    for (const [key, raw] of Object.entries(draftsIn)) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const rec = raw as Record<string, unknown>;
      const savedAt = Number(rec.savedAt);
      const step = Number(rec.step);
      const payload =
        rec.payload && typeof rec.payload === "object" && !Array.isArray(rec.payload)
          ? (rec.payload as Record<string, unknown>)
          : rec;
      if (!isFresh(savedAt)) continue;
      drafts[key] = {
        savedAt,
        step: step >= 1 ? step : 1,
        payload,
      };
    }
    const activeKey = typeof parsed.activeKey === "string" ? parsed.activeKey : "_";
    return pruneStore({ version: STORE_VERSION, activeKey, drafts });
  }

  const savedAt = Number(parsed.savedAt);
  if (!isFresh(savedAt)) return emptyStore();
  const serviceType = typeof parsed.service_type === "string" ? parsed.service_type : "";
  const details =
    parsed.service_details && typeof parsed.service_details === "object" && !Array.isArray(parsed.service_details)
      ? (parsed.service_details as { other_type?: string })
      : {};
  const key = createJobFormDraftKey(serviceType, details.other_type);
  const step = Number(parsed.step);
  const { savedAt: _savedAt, step: _step, version: _version, drafts: _drafts, activeKey: _active, ...payload } =
    parsed;
  return {
    version: STORE_VERSION,
    activeKey: key,
    drafts: {
      [key]: {
        savedAt,
        step: step >= 1 ? step : 1,
        payload,
      },
    },
  };
}

function readStore(): DraftStore {
  try {
    const raw = localStorage.getItem(CREATE_JOB_FORM_STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      localStorage.removeItem(CREATE_JOB_FORM_STORAGE_KEY);
      return emptyStore();
    }
    const store = pruneStore(migrateToStore(parsed as Record<string, unknown>));
    if (Object.keys(store.drafts).length === 0) {
      localStorage.removeItem(CREATE_JOB_FORM_STORAGE_KEY);
      return emptyStore();
    }
    return store;
  } catch {
    localStorage.removeItem(CREATE_JOB_FORM_STORAGE_KEY);
    return emptyStore();
  }
}

function writeStore(store: DraftStore): void {
  const pruned = pruneStore(store);
  if (Object.keys(pruned.drafts).length === 0) {
    localStorage.removeItem(CREATE_JOB_FORM_STORAGE_KEY);
    return;
  }
  localStorage.setItem(CREATE_JOB_FORM_STORAGE_KEY, JSON.stringify(pruned));
}

export function loadCreateJobFormDraft(key: string): StoredCreateJobDraft | null {
  if (!key) return null;
  const store = readStore();
  return store.drafts[key] ?? null;
}

export function loadActiveCreateJobFormDraft(): StoredCreateJobDraft | null {
  const store = readStore();
  if (store.activeKey && store.drafts[store.activeKey]) return store.drafts[store.activeKey];
  const first = Object.values(store.drafts)[0];
  return first ?? null;
}

export function saveCreateJobFormDraft(
  key: string,
  step: number,
  payload: Record<string, unknown>,
): void {
  if (!key) return;
  const store = readStore();
  store.activeKey = key;
  store.drafts[key] = {
    savedAt: Date.now(),
    step,
    payload,
  };
  writeStore(store);
}

export function clearCreateJobFormDraft(key?: string | null): void {
  if (!key) {
    localStorage.removeItem(CREATE_JOB_FORM_STORAGE_KEY);
    return;
  }
  const store = readStore();
  delete store.drafts[key];
  if (store.activeKey === key) store.activeKey = Object.keys(store.drafts)[0] || "_";
  writeStore(store);
}

export function peekCreateJobUrlPreset(): { service_type: string; other_type?: string } | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  return resolveRequestCategoryPreset(
    params.get("category") || params.get("service"),
    params.get("sub"),
  );
}
