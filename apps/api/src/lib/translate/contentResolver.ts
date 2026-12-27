import { supabaseAdmin } from "../../supabase";
import { isNonTranslatableChatBody } from "./systemMessage";
import type { ContentKind, TranslateField } from "./cache";

export type GeneratedCopy = {
  title?: string;
  short_text?: string;
  feed_preview?: string;
};

export type ResolvedContent = {
  fields: Partial<Record<TranslateField, string>>;
  skipped?: boolean;
  skipReason?: string;
};

function isGeneratedCopyText(
  text: string,
  copy: GeneratedCopy | null | undefined,
): boolean {
  const value = text.trim();
  if (!value) return true;
  const generatedBody = copy?.short_text?.trim() ?? "";
  const generatedTitle = copy?.title?.trim() ?? "";
  const generatedPreview = copy?.feed_preview?.trim() ?? "";
  return (
    Boolean(generatedBody && value === generatedBody) ||
    Boolean(generatedTitle && value === generatedTitle) ||
    Boolean(generatedPreview && value === generatedPreview)
  );
}

function resolveProfilePostFields(row: {
  caption: string | null;
  ai_generated_copy: GeneratedCopy | null;
  post_type_id: string | null;
  post_metadata: Record<string, unknown> | null;
}): Partial<Record<TranslateField, string>> {
  const copy = row.ai_generated_copy;
  const caption = row.caption?.trim() ?? "";
  const fields: Partial<Record<TranslateField, string>> = {};
  const isListing =
    row.post_type_id === "offer_service" || row.post_type_id === "request_help";

  if (row.post_type_id === "event") {
    const eventName = row.post_metadata?.event_name;
    if (typeof eventName === "string" && eventName.trim()) {
      fields.title = eventName.trim();
    }
  } else if (row.post_type_id === "community") {
    const metaTitle = row.post_metadata?.title;
    if (typeof metaTitle === "string" && metaTitle.trim()) {
      fields.title = metaTitle.trim();
    }
  }

  if (isListing) {
    if (caption && !isGeneratedCopyText(caption, copy)) {
      fields.body = caption;
    }
    return fields;
  }

  let body = caption;
  if (fields.title && body.toLowerCase() === fields.title.toLowerCase()) {
    body = "";
  }
  if (body) fields.body = body;
  else if (!fields.title && caption) fields.body = caption;

  return fields;
}

function extractListingTaskText(
  details: Record<string, unknown> | null | undefined,
): string | null {
  if (!details) return null;
  const parts: string[] = [];
  const push = (val: string) => {
    const clean = val.trim().replace(/_/g, " ");
    if (clean && !parts.some((p) => p.toLowerCase() === clean.toLowerCase())) {
      parts.push(clean);
    }
  };
  if (Array.isArray(details.suggestion_slugs)) {
    for (const s of details.suggestion_slugs) {
      if (typeof s === "string" && s.trim() && s !== "describe_my_task" && s !== "something_else") {
        push(s);
      }
    }
  }
  const followUp = details.follow_up;
  if (followUp && typeof followUp === "object" && !Array.isArray(followUp)) {
    const more = (followUp as Record<string, unknown>).moreSpecifically;
    if (Array.isArray(more)) {
      for (const m of more) {
        if (typeof m === "string" && m.trim() && m !== "something_else") push(m);
      }
    } else if (typeof more === "string" && more.trim() && more !== "something_else") {
      push(more);
    }
  }
  if (typeof details.task_summary === "string" && details.task_summary.trim()) {
    push(details.task_summary);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

function resolveJobRequestFields(row: {
  notes: string | null;
  ai_generated_copy: GeneratedCopy | null;
  service_type: string | null;
  care_type: string | null;
  service_details: Record<string, unknown> | null;
}): Partial<Record<TranslateField, string>> {
  const fields: Partial<Record<TranslateField, string>> = {};
  const body =
    row.notes?.trim() ||
    row.ai_generated_copy?.short_text?.trim() ||
    "";
  if (body) fields.body = body;
  const taskTitle = extractListingTaskText(row.service_details);
  if (taskTitle) fields.title = taskTitle;
  return fields;
}

async function verifyChatAccess(
  messageId: string,
  userId: string,
): Promise<ResolvedContent> {
  const { data, error } = await supabaseAdmin
    .from("messages")
    .select(
      "id, body, conversation_id, conversations!inner(client_id, freelancer_id)",
    )
    .eq("id", messageId)
    .maybeSingle();

  if (error || !data) {
    return { fields: {}, skipped: true, skipReason: "not_found" };
  }

  const conversationRaw = data.conversations as
    | { client_id: string; freelancer_id: string }
    | { client_id: string; freelancer_id: string }[]
    | null;
  const conversation = Array.isArray(conversationRaw)
    ? conversationRaw[0]
    : conversationRaw;

  if (
    !conversation ||
    (conversation.client_id !== userId &&
      conversation.freelancer_id !== userId)
  ) {
    return { fields: {}, skipped: true, skipReason: "forbidden" };
  }

  const body = data.body?.trim() ?? "";
  if (isNonTranslatableChatBody(body)) {
    return { fields: {}, skipped: true, skipReason: "non_translatable" };
  }

  return { fields: { body } };
}

export async function resolveContentForTranslation(
  contentKind: ContentKind,
  contentId: string,
  userId: string | null,
): Promise<ResolvedContent> {
  switch (contentKind) {
    case "profile_post": {
      const { data, error } = await supabaseAdmin
        .from("profile_posts")
        .select("caption, ai_generated_copy, post_type_id, post_metadata")
        .eq("id", contentId)
        .maybeSingle();
      if (error || !data) {
        return { fields: {}, skipped: true, skipReason: "not_found" };
      }
      const fields = resolveProfilePostFields(data);
      if (Object.keys(fields).length === 0) {
        return { fields: {}, skipped: true, skipReason: "empty" };
      }
      return { fields };
    }

    case "job_request": {
      const { data, error } = await supabaseAdmin
        .from("job_requests")
        .select("notes, ai_generated_copy, service_type, care_type, service_details")
        .eq("id", contentId)
        .maybeSingle();
      if (error || !data) {
        return { fields: {}, skipped: true, skipReason: "not_found" };
      }
      const fields = resolveJobRequestFields(data);
      if (Object.keys(fields).length === 0) {
        return { fields: {}, skipped: true, skipReason: "empty" };
      }
      return { fields };
    }

    case "profile_post_comment": {
      const { data, error } = await supabaseAdmin
        .from("profile_post_comments")
        .select("body, post_id")
        .eq("id", contentId)
        .maybeSingle();
      if (error || !data?.body?.trim()) {
        return { fields: {}, skipped: true, skipReason: "not_found" };
      }
      return { fields: { body: data.body.trim() } };
    }

    case "job_request_comment": {
      const { data, error } = await supabaseAdmin
        .from("job_request_comments")
        .select("body, job_request_id")
        .eq("id", contentId)
        .maybeSingle();
      if (error || !data?.body?.trim()) {
        return { fields: {}, skipped: true, skipReason: "not_found" };
      }
      return { fields: { body: data.body.trim() } };
    }

    case "chat_message": {
      if (!userId) {
        return { fields: {}, skipped: true, skipReason: "auth_required" };
      }
      return verifyChatAccess(contentId, userId);
    }

    default:
      return { fields: {}, skipped: true, skipReason: "unsupported" };
  }
}
