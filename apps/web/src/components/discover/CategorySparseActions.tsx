import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/AuthContext";
import { useKycGate } from "@/context/KycGateContext";
import { createRequestHref } from "@/lib/createJobRequestSubmit";
import { feedCategoryLabel } from "@/lib/globalFeedPostUi";
import { isIdentityVerified, roleAccountVerifyPath } from "@/lib/kyc";
import { GLOBAL_POSTS_PATH } from "@/lib/profilePostShare";
import { openOfferComposeModal } from "@/lib/offerComposeBridge";
import { cn } from "@/lib/utils";

export type CategorySparseAction = "request" | "offer" | "verify";

function sparseCardClass(stackOnMobile: boolean) {
  return cn(
    "flex shrink-0 snap-start flex-col items-center justify-center self-stretch rounded-[20px] border border-zinc-200/80 bg-white px-5 py-6 text-center text-zinc-900 shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-8px_rgba(15,23,42,0.18)] transition hover:bg-zinc-50 active:scale-[0.99] dark:border-white/10 dark:bg-zinc-800 dark:text-white dark:shadow-none dark:hover:bg-zinc-700",
    stackOnMobile
      ? "w-full md:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)]"
      : "w-[17.5rem] md:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)]",
  );
}
const pillClass =
  "mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-zinc-200 px-4 py-2 text-sm font-bold text-zinc-800 transition hover:bg-zinc-300 dark:bg-zinc-600 dark:text-white dark:hover:bg-zinc-500";

export function CategorySparseActions({
  categoryId,
  otherSub = null,
  kinds,
  className,
  stackOnMobile = false,
}: {
  categoryId: string;
  otherSub?: string | null;
  kinds: CategorySparseAction[];
  className?: string;
  stackOnMobile?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { guardKycAction } = useKycGate();
  const title = feedCategoryLabel(t, categoryId, otherSub);
  const cardClass = sparseCardClass(stackOnMobile);
  const showVerify = Boolean(profile) && !isIdentityVerified(profile);
  const visible = kinds.filter((kind) => kind !== "verify" || showVerify);
  if (visible.length === 0) return null;

  const openRequest = () =>
    guardKycAction("start_request", () =>
      navigate(createRequestHref({ service: categoryId, sub: otherSub })),
    );
  const openOffer = () => {
    const cat = otherSub || categoryId;
    if (!openOfferComposeModal({ category: cat })) {
      guardKycAction("share_post", () =>
        navigate(`${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`),
      );
    }
  };

  return (
    <div className={cn("contents", className)}>
      {visible.map((kind) => {
        if (kind === "request") {
          return (
            <button key={kind} type="button" onClick={openRequest} className={cardClass}>
              <span className="block text-[17px] font-black leading-tight">
                {t("categoryBrowse.postNewRequest", { title })}
              </span>
              <span className={pillClass}>
                <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
                {t("categoryBrowse.postRequest")}
              </span>
            </button>
          );
        }
        if (kind === "offer") {
          return (
            <button key={kind} type="button" onClick={openOffer} className={cardClass}>
              <span className="block text-[17px] font-black leading-tight">
                {t("categoryBrowse.offerHelpTitle", { title })}
              </span>
              <span className={pillClass}>
                <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
                {t("categoryBrowse.postOffer")}
              </span>
            </button>
          );
        }
        return (
          <button
            key={kind}
            type="button"
            onClick={() => navigate(roleAccountVerifyPath(profile?.role ?? "client"))}
            className={cardClass}
          >
            <span className="block text-[17px] font-black leading-tight">{t("categoryBrowse.verifyYourself")}</span>
            <span className={pillClass}>{t("categoryBrowse.getVerified")}</span>
          </button>
        );
      })}
    </div>
  );
}
