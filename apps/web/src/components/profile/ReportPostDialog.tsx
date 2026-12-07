import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const REPORT_REASON_KEYS = [
  "spam",
  "harassment",
  "hate_speech",
  "nudity",
  "violence",
  "misinformation",
  "scam",
  "copyright",
  "other",
] as const;

const REPORT_REASON_FALLBACK: Record<(typeof REPORT_REASON_KEYS)[number], string> = {
  spam: "Spam or misleading",
  harassment: "Harassment or bullying",
  hate_speech: "Hate speech",
  nudity: "Nudity or sexual content",
  violence: "Violence or threats",
  misinformation: "False information",
  scam: "Scam or fraud",
  copyright: "Copyright violation",
  other: "Other",
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reporterId: string | null;
  postId?: string | null;
  jobRequestId?: string | null;
};

export function ReportPostDialog({
  open,
  onOpenChange,
  reporterId,
  postId,
  jobRequestId,
}: Props) {
  const { t } = useTranslation();
  const { addToast } = useToast();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isRequest = Boolean(jobRequestId) && !postId;

  const reset = () => {
    setReason("");
    setDetails("");
  };

  const submit = async () => {
    if (!reporterId || !reason || submitting) return;
    if (!postId && !jobRequestId) return;
    setSubmitting(true);
    const { error } = await supabase.from("profile_post_reports").insert({
      post_id: postId || null,
      job_request_id: jobRequestId || null,
      reporter_id: reporterId,
      reason,
      details: details.trim() || null,
    });
    setSubmitting(false);
    if (error) {
      addToast({
        title:
          error.code === "23505"
            ? t("feed.report.already", { defaultValue: "Already reported" })
            : t("feed.report.failed", { defaultValue: "Report failed" }),
        description:
          error.code === "23505"
            ? t("feed.report.alreadyDescription", {
                defaultValue: "You have already reported this post.",
              })
            : error.message,
        variant: "error",
      });
      if (error.code === "23505") {
        onOpenChange(false);
        reset();
      }
      return;
    }
    addToast({
      title: t("feed.report.sent", { defaultValue: "Report sent" }),
      description: t("feed.report.sentDescription", {
        defaultValue: "Thanks for helping keep Tebnu safe.",
      }),
    });
    onOpenChange(false);
    reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent className="max-w-md" onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>
            {isRequest
              ? t("feed.report.titleRequest", { defaultValue: "Report request" })
              : t("feed.report.title", { defaultValue: "Report post" })}
          </DialogTitle>
          <DialogDescription>
            {isRequest
              ? t("feed.report.descriptionRequest", {
                  defaultValue: "Tell us why this help request should be reviewed.",
                })
              : t("feed.report.description", {
                  defaultValue: "Tell us why this post should be reviewed.",
                })}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-2">
            {REPORT_REASON_KEYS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setReason(value)}
                className={cn(
                  "rounded-xl border px-3 py-2 text-left text-sm transition-colors",
                  reason === value
                    ? "border-orange-500 bg-orange-500/10 font-semibold text-orange-600 dark:text-orange-400"
                    : "border-border hover:bg-muted",
                )}
              >
                {t(`feed.report.reasons.${value}`, {
                  defaultValue: REPORT_REASON_FALLBACK[value],
                })}
              </button>
            ))}
          </div>
          <Textarea
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            placeholder={t("feed.report.detailsPlaceholder", {
              defaultValue: "Additional details (optional)",
            })}
            className="min-h-20 resize-none"
          />
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {t("feed.report.cancel", { defaultValue: "Cancel" })}
          </Button>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={!reason || submitting}
          >
            {submitting
              ? t("feed.report.sending", { defaultValue: "Sending…" })
              : t("feed.report.submit", { defaultValue: "Submit report" })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
