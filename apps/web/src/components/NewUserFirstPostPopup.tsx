import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Check, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import { createRequestHref } from "@/lib/createJobRequestSubmit";
import { GLOBAL_POSTS_PATH } from "@/lib/profilePostShare";
import { OTHER_HELP_SUBCATEGORIES, SERVICE_CATEGORIES } from "@/lib/serviceCategories";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import { profileHasCurrentLegalAcceptance } from "@/lib/legalAcceptance";
import {
  CREATE_GUIDE_ATTR,
  CreateActionButton,
} from "@/components/nav/CreateActionButton";
import {
  closeAnnouncement,
  COMMUNITY_SPOTLIGHT_CLOSED_EVENT,
  isAnnouncementOpen,
  isCommunitySpotlightPending,
  isCommunitySpotlightSessionActive,
  NEW_USER_FIRST_POST_ID,
} from "@/lib/featureAnnouncements";
import { fetchUserHasPostedListings } from "@/lib/userHasPostedListings";

const SHOW_DELAY_MS = 180;
const NEW_USER_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const HIDDEN_ON = [
  "/onboarding",
  "/login",
  "/signup",
  "/register",
  "/auth",
  "/admin",
  "/reset-password",
  "/client/create",
  "/freelancer/create",
  "/availability/post-now",
];

function isRecentlyJoined(createdAt?: string | null) {
  if (!createdAt) return false;
  const createdMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdMs)) return false;
  return Date.now() - createdMs < NEW_USER_WINDOW_MS;
}

function offerComposeHref(category?: string | null, sub?: string | null) {
  const qs = new URLSearchParams({ compose: "1", postType: "offer_service" });
  if (category) qs.set("category", category);
  if (sub) qs.set("sub", sub);
  return `${GLOBAL_POSTS_PATH}?${qs.toString()}`;
}

function findCreateButton(): HTMLElement | null {
  const nodes = [...document.querySelectorAll<HTMLElement>(`[data-guide="${CREATE_GUIDE_ATTR}"]`)];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const sized = nodes.filter((el) => {
    const box = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      box.width > 8 &&
      box.height > 8 &&
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      box.bottom > 0 &&
      box.top < vh &&
      box.right > 0 &&
      box.left < vw
    );
  });
  const inBottomNav = sized.find(
    (el) => el.closest(".bottom-nav-plus-anchor") || el.closest("nav"),
  );
  if (inBottomNav) return inBottomNav;
  return [...sized].sort(
    (a, b) => a.getBoundingClientRect().width - b.getBoundingClientRect().width,
  )[0] ?? null;
}

export function NewUserFirstPostPopup() {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const [snoozed, setSnoozed] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [subcategory, setSubcategory] = useState<string | null>(null);
  const [spotlightSettled, setSpotlightSettled] = useState(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);

  const isHelper = profile?.role === "freelancer";
  const composingOffer = search.includes("compose=1");
  const createLabel = t("common.create");
  const { data: hasListings, isFetched: listingsFetched } = useQuery({
    queryKey: ["user-has-posted-listings", user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: () => fetchUserHasPostedListings(user!.id),
  });

  useEffect(() => {
    if (!user?.id || !hasListings) return;
    closeAnnouncement(user.id, NEW_USER_FIRST_POST_ID);
    setOpen(false);
  }, [hasListings, user?.id]);

  useEffect(() => {
    const sync = () => {
      setSpotlightSettled(
        !!user?.id &&
          !isCommunitySpotlightPending(user.id) &&
          !isCommunitySpotlightSessionActive(),
      );
    };
    sync();
    window.addEventListener(COMMUNITY_SPOTLIGHT_CLOSED_EVENT, sync);
    return () => window.removeEventListener(COMMUNITY_SPOTLIGHT_CLOSED_EVENT, sync);
  }, [user?.id]);

  const eligible =
    !!user?.id &&
    (profile?.role === "client" || profile?.role === "freelancer") &&
    profileHasCurrentLegalAcceptance(profile) &&
    isRecentlyJoined(user.created_at) &&
    listingsFetched &&
    !hasListings &&
    spotlightSettled &&
    !snoozed &&
    !composingOffer &&
    !HIDDEN_ON.some((path) => pathname.startsWith(path));

  useEffect(() => {
    if (!eligible || !user?.id || !isAnnouncementOpen(user.id, NEW_USER_FIRST_POST_ID)) {
      setOpen(false);
      return;
    }
    const id = window.setTimeout(() => {
      closeAnnouncement(user.id, NEW_USER_FIRST_POST_ID);
      setOpen(true);
    }, SHOW_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [eligible, user?.id]);

  useLayoutEffect(() => {
    if (!open) {
      setAnchor(null);
      return;
    }
    const measure = () => {
      const el = findCreateButton();
      setAnchor(el ? el.getBoundingClientRect() : null);
    };
    measure();
    const frame = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") snooze();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const markDone = () => {
    if (user?.id) closeAnnouncement(user.id, NEW_USER_FIRST_POST_ID);
    setOpen(false);
  };

  const snooze = () => {
    if (user?.id) closeAnnouncement(user.id, NEW_USER_FIRST_POST_ID);
    setSnoozed(true);
    setOpen(false);
  };

  const startAction = () => {
    if (!category) return;
    if (category === "other_help" && !subcategory) return;
    markDone();
    if (isHelper) {
      navigate(offerComposeHref(category, subcategory));
      return;
    }
    navigate(createRequestHref({ category, sub: subcategory }));
  };

  const canStart = !!category && (category !== "other_help" || !!subcategory);

  const pickCategory = (id: string) => {
    setCategory(id);
    setSubcategory(null);
  };

  if (!open) return null;

  const selectedRing = isHelper
    ? "scale-[1.04] shadow-lg shadow-emerald-500/25"
    : "scale-[1.04] shadow-lg shadow-orange-500/25";
  const selectedCheck = isHelper ? "bg-emerald-600" : "bg-orange-500";
  const selectedLabel = isHelper
    ? "font-bold text-emerald-700 dark:text-emerald-400"
    : "font-bold text-orange-700 dark:text-orange-400";
  const ctaClass = isHelper
    ? "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-emerald-500/30"
    : "bg-gradient-to-r from-orange-500 via-orange-500 to-rose-500 shadow-orange-500/30";

  const vw = typeof window !== "undefined" ? window.innerWidth : 400;
  const vh = typeof window !== "undefined" ? window.innerHeight : 700;
  const cardWidth = Math.min(420, vw - 24);
  const pad = 10;
  const hole = anchor
    ? {
        top: Math.max(6, anchor.top - pad),
        left: Math.max(6, anchor.left - pad),
        width: Math.min(anchor.width + pad * 2, vw - 12),
        height: anchor.height + pad * 2,
      }
    : null;
  const preferBelow = !anchor || anchor.top < vh * 0.45;
  let cardTop = preferBelow
    ? (hole ? hole.top + hole.height + 18 : vh * 0.18)
    : (hole ? hole.top - 18 : vh * 0.12);
  let cardLeft = hole ? hole.left + hole.width / 2 - cardWidth / 2 : (vw - cardWidth) / 2;
  cardLeft = Math.min(Math.max(12, cardLeft), vw - cardWidth - 12);
  if (!preferBelow) {
    cardTop = Math.max(12, cardTop - Math.min(520, vh * 0.62));
  }
  cardTop = Math.min(Math.max(12, cardTop), vh - 24);

  const popup = (
    <div className="fixed inset-0 z-[170]">
      <button
        type="button"
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
        aria-label={t("common.close")}
        onClick={snooze}
      />
      {anchor ? (
        <div
          className="pointer-events-none absolute z-[1] flex items-center justify-center"
          style={{
            top: anchor.top,
            left: anchor.left,
            width: anchor.width,
            height: anchor.height,
          }}
        >
          <span className="absolute inset-[-6px] rounded-full bg-orange-500/25 ring-2 ring-orange-400 animate-pulse" />
          {anchor.width > 72 ? (
            <CreateActionButton
              label={createLabel}
              decorative
              className="relative scale-105 shadow-xl shadow-orange-500/50"
            />
          ) : (
            <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-xl shadow-orange-500/40 ring-4 ring-white">
              <span className="text-lg font-black">+</span>
            </span>
          )}
        </div>
      ) : null}
      {anchor && preferBelow ? (
        <div
          aria-hidden
          className="pointer-events-none absolute z-[1] h-4 w-4 rotate-45 bg-white dark:bg-zinc-900"
          style={{
            top: cardTop - 8,
            left: Math.min(
              Math.max(cardLeft + 28, anchor.left + anchor.width / 2 - 8),
              cardLeft + cardWidth - 36,
            ),
          }}
        />
      ) : null}

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="first-post-prompt-title"
        className="absolute z-[2] flex max-h-[min(78vh,640px)] w-full flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-2xl dark:bg-zinc-900"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
          transformOrigin: preferBelow ? "top center" : "bottom center",
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className={cn(
            "relative flex shrink-0 flex-col items-center px-5 pb-3 pt-5 text-center",
            isHelper
              ? "bg-gradient-to-br from-emerald-50 via-white to-teal-50 dark:from-emerald-500/10 dark:via-zinc-900 dark:to-teal-500/10"
              : "bg-gradient-to-br from-orange-50 via-white to-rose-50 dark:from-orange-500/10 dark:via-zinc-900 dark:to-rose-500/10",
          )}
        >
          <button
            type="button"
            onClick={snooze}
            aria-label={t("common.close")}
            className="absolute end-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
          <h2
            id="first-post-prompt-title"
            className="max-w-[18rem] text-[1.25rem] font-black leading-snug tracking-tight text-foreground"
          >
            {t("firstPostPrompt.title", {
              defaultValue: "Let's get started with your first post",
            })}
          </h2>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-background px-5 pb-3 pt-4">
          <p className="mb-3 text-center text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
            {isHelper
              ? t("firstPostPrompt.pickOffer", { defaultValue: "Where can you help soon, or usually?" })
              : t("firstPostPrompt.pickRequest", { defaultValue: "Where do you need help soon, or usually?" })}
          </p>
          <div className="grid grid-cols-3 gap-x-2 gap-y-3">
            {SERVICE_CATEGORIES.map((item) => {
              const selected = category === item.id;
              const label = t(`feed.categories.${item.id}`, { defaultValue: item.label });
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => pickCategory(item.id)}
                  aria-pressed={selected}
                  className="group flex flex-col items-center gap-1.5 bg-transparent p-1 text-center focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      "relative h-[4.25rem] w-[4.25rem] shrink-0 rounded-full transition-all duration-200",
                      selected ? selectedRing : "shadow-sm group-hover:scale-[1.03] group-hover:shadow-md",
                    )}
                  >
                    <img
                      src={categoryIllustrationSrc(item.id)}
                      alt=""
                      className="h-full w-full rounded-full object-cover"
                    />
                    {selected ? (
                      <span
                        className={cn(
                          "absolute -end-0.5 -top-0.5 z-10 flex h-5 w-5 items-center justify-center rounded-full text-white shadow-md",
                          selectedCheck,
                        )}
                      >
                        <Check className="h-3 w-3" strokeWidth={2.6} />
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      "max-w-[6.5rem] text-[11.5px] leading-tight",
                      selected ? selectedLabel : "font-semibold text-zinc-700 dark:text-zinc-300",
                    )}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          {category === "other_help" ? (
            <div className="mt-4 border-t border-border/50 pt-4">
              <p className="mb-3 text-center text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {t("firstPostPrompt.pickOther", {
                  defaultValue: "What kind of other help?",
                })}
              </p>
              <div className="grid grid-cols-3 gap-x-2 gap-y-3">
                {OTHER_HELP_SUBCATEGORIES.map((item) => {
                  const selected = subcategory === item.id;
                  const label = t(`otherHelpSubcategories.${item.id}`, {
                    defaultValue: item.label,
                  });
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSubcategory(item.id)}
                      aria-pressed={selected}
                      className="group flex flex-col items-center gap-1.5 bg-transparent p-1 text-center focus-visible:outline-none"
                    >
                      <span
                        className={cn(
                          "relative h-[4.25rem] w-[4.25rem] shrink-0 rounded-full transition-all duration-200",
                          selected
                            ? selectedRing
                            : "shadow-sm group-hover:scale-[1.03] group-hover:shadow-md",
                        )}
                      >
                        <img
                          src={categoryIllustrationSrc(item.id)}
                          alt=""
                          className="h-full w-full rounded-full object-cover"
                        />
                        {selected ? (
                          <span
                            className={cn(
                              "absolute -end-0.5 -top-0.5 z-10 flex h-5 w-5 items-center justify-center rounded-full text-white shadow-md",
                              selectedCheck,
                            )}
                          >
                            <Check className="h-3 w-3" strokeWidth={2.6} />
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          "max-w-[6.5rem] text-[11.5px] leading-tight",
                          selected
                            ? selectedLabel
                            : "font-semibold text-zinc-700 dark:text-zinc-300",
                        )}
                      >
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-border/50 bg-white px-5 pb-4 pt-3 dark:bg-zinc-900">
          <button
            type="button"
            disabled={!canStart}
            onClick={startAction}
            className={cn(
              "flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white shadow-md transition-all hover:brightness-105 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-45",
              ctaClass,
            )}
          >
            {t("firstPostPrompt.getStarted", { defaultValue: "Get started" })}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(popup, document.body);
}
