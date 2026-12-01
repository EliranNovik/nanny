import { supabaseAdmin } from "../../supabase";

export type QualityNotes = {
  standards: string[];
  categories: string[];
};

const CACHE_TTL_MS = 60_000;
let cached: { notes: QualityNotes; expires: number } | null = null;

/** Admin notes for the quality manager. Missing table means the built-in standards are used. */
export async function loadQualityNotes(): Promise<QualityNotes> {
  if (cached && cached.expires > Date.now()) return cached.notes;

  const { data, error } = await supabaseAdmin
    .from("quality_manager_notes")
    .select("kind, title, body")
    .eq("enabled", true)
    .order("sort_order", { ascending: true });
  if (error || !data) {
    const empty = { standards: [], categories: [] };
    cached = { notes: empty, expires: Date.now() + CACHE_TTL_MS };
    return empty;
  }

  const standards: string[] = [];
  const categories: string[] = [];
  for (const row of data) {
    const title = String(row.title ?? "").trim();
    const body = String(row.body ?? "").trim();
    const line = [title, body].filter(Boolean).join(": ");
    if (!line) continue;
    if (row.kind === "category") categories.push(line);
    else standards.push(line);
  }
  const notes = { standards, categories };
  cached = { notes, expires: Date.now() + CACHE_TTL_MS };
  return notes;
}
