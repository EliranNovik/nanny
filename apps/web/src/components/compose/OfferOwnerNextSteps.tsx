import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Camera, Check, Share2, ShieldCheck, Clock3, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { editProfilePostPath } from "@/lib/editPostPaths";
import { roleAccountVerifyPath } from "@/lib/kyc";
import {
  offerAvailabilityHasValue,
  parseOfferAvailability,
} from "@/lib/offerAvailability";

const BANNER_PREFIX = "offer-owner-share-banner:";

function bannerDismissed(postId: string): boolean {
  try {
    return sessionStorage.getItem(`${BANNER_PREFIX}${postId}`) === "1";
  } catch {
    return false;
  }
}

function dismissBanner(postId: string) {
  try {
    sessionStorage.setItem(`${BANNER_PREFIX}${postId}`, "1");
  } catch {
    /* ignore */
  }
}

export function OfferOwnerNextSteps({
  postId,
  hasPhoto,
  metadata,
  verified,
  viewerRole,
  onShare,
}: {
  postId: string;
  hasPhoto: boolean;
  metadata: Record<string, unknown> | null | undefined;
  verified: boolean;
  viewerRole?: string | null;
  onShare: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [bannerOpen, setBannerOpen] = useState(() => !bannerDismissed(postId));
  const hasAvailability = offerAvailabilityHasValue(parseOfferAvailability(metadata?.availability));

  const checklist = useMemo(
    () => [
      {
        id: "photo",
        done: hasPhoto,
        label: t("offerPost.checklist.photo", { defaultValue: "Add a real photo" }),
        action: () => navigate(editProfilePostPath(postId)),
      },
      {
        id: "availability",
        done: hasAvailability,
        label: t("offerPost.checklist.availability", {
          defaultValue: "Add when you’re available",
        }),
        action: () => navigate(editProfilePostPath(postId)),
      },
      {
        id: "verify",
        done: verified,
        label: t("offerPost.checklist.verify", { defaultValue: "Get verified" }),
        action: () => navigate(roleAccountVerifyPath(viewerRole ?? "client")),
      },
    ],
    [hasAvailability, hasPhoto, navigate, postId, t, verified, viewerRole],
  );

  const remaining = checklist.filter((item) => !item.done);
  if (!bannerOpen && remaining.length === 0) return null;

  return (
    <div className="mb-4 space-y-3 px-1.5 md:px-0">
      {bannerOpen ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/90 px-4 py-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 text-sm font-semibold text-emerald-950 dark:text-emerald-100">
            {t("offerPost.shareBanner", {
              defaultValue: "Share your offer to get your first message",
            })}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onShare}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-700"
            >
              <Share2 className="h-4 w-4" />
              {t("offerPost.share", { defaultValue: "Share" })}
            </button>
            {!hasPhoto ? (
              <button
                type="button"
                onClick={() => navigate(editProfilePostPath(postId))}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-bold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-800"
              >
                <Camera className="h-4 w-4" />
                {t("offerPost.addPhoto", { defaultValue: "Add photo" })}
              </button>
            ) : null}
            <button
              type="button"
              aria-label={t("common.dismiss", { defaultValue: "Dismiss" })}
              onClick={() => {
                dismissBanner(postId);
                setBannerOpen(false);
              }}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-emerald-800/70 hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {remaining.length > 0 ? (
        <div className="rounded-2xl border border-zinc-200/80 bg-white px-4 py-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
            {t("offerPost.checklistTitle", { defaultValue: "Make it stronger" })}
          </p>
          <ul className="mt-2.5 space-y-2">
            {checklist.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={item.done}
                  onClick={item.action}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl px-1 py-1 text-left text-sm font-semibold",
                    item.done
                      ? "text-zinc-400 line-through dark:text-zinc-500"
                      : "text-zinc-800 hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-800/70",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full",
                      item.done
                        ? "bg-emerald-500 text-white"
                        : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300",
                    )}
                  >
                    {item.done ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    ) : item.id === "photo" ? (
                      <Camera className="h-3.5 w-3.5" />
                    ) : item.id === "availability" ? (
                      <Clock3 className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                  </span>
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
