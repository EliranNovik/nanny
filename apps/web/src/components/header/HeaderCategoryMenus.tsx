import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight, ClipboardList, HeartHandshake, Megaphone, PenSquare, Search, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import {
  OTHER_HELP_SUBCATEGORIES,
  SERVICE_CATEGORIES,
  type ServiceCategoryId,
} from "@/lib/serviceCategories";
import { GLOBAL_POSTS_PATH } from "@/lib/profilePostShare";
import { categoryIllustrationSrc } from "@/lib/discoverCategoryTileIcons";
import { writeDiscoverHomeIntent } from "@/lib/discoverHomeIntent";
import { discoverCategoryBrowsePath } from "@/lib/discoverHomeCategoryFilter";
import {
  GuestCategoryComposeDialog,
  type GuestComposeKind,
} from "@/components/header/GuestCategoryComposeDialog";

type Mode = "hire" | "work";

type Action = {
  key: "find_helpers" | "post_request" | "find_offers" | "find_requests" | "post_offer";
  modes: Mode[];
  icon: LucideIcon;
  to: (id: ServiceCategoryId, sub: string | null) => string;
};

const subQuery = (sub: string | null) => (sub ? `&sub=${encodeURIComponent(sub)}` : "");

const ACTIONS: Action[] = [
  {
    key: "find_helpers",
    modes: ["hire"],
    icon: Search,
    to: (id, sub) => `/client/helpers?category=${encodeURIComponent(id)}${subQuery(sub)}`,
  },
  {
    key: "post_request",
    modes: ["hire"],
    icon: PenSquare,
    to: (id, sub) =>
      `/client/create?postType=request_help&service=${encodeURIComponent(id)}${subQuery(sub)}`,
  },
  {
    key: "find_offers",
    modes: ["hire"],
    icon: HeartHandshake,
    to: () => "",
  },
  {
    key: "find_requests",
    modes: ["work"],
    icon: ClipboardList,
    to: () => "",
  },
  {
    key: "post_offer",
    modes: ["work"],
    icon: Megaphone,
    to: () => `${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`,
  },
];

const ACTION_COPY: Record<Action["key"], { label: string; hint: string }> = {
  find_helpers: {
    label: "discoverHome.headerMenu.findHelpers",
    hint: "discoverHome.headerMenu.findHelpersHint",
  },
  post_request: {
    label: "discoverHome.headerMenu.postRequest",
    hint: "discoverHome.headerMenu.postRequestHint",
  },
  find_offers: {
    label: "discoverHome.headerMenu.findOffers",
    hint: "discoverHome.headerMenu.findOffersHint",
  },
  find_requests: {
    label: "discoverHome.headerMenu.findRequests",
    hint: "discoverHome.headerMenu.findRequestsHint",
  },
  post_offer: {
    label: "discoverHome.headerMenu.postOffer",
    hint: "discoverHome.headerMenu.postOfferHint",
  },
};

function discoverHomeCategoryPath(
  intent: Mode,
  id: ServiceCategoryId,
  sub: string | null,
  role: string | null | undefined,
) {
  const path = role === "freelancer" ? "/freelancer/home" : "/client/home";
  const params = new URLSearchParams();
  params.set("category", id);
  if (sub) params.set("sub", sub);
  params.set("home", intent);
  return `${path}?${params.toString()}`;
}

const GUEST_ACTION_KEYS = ["find_helpers", "post_offer", "post_request"] as const;

export function HeaderCategoryMenus({
  mode,
  className,
  vertical = false,
  onActionDone,
}: {
  mode: Mode;
  className?: string;
  vertical?: boolean;
  onActionDone?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile, user } = useAuth();
  const guest = !user;
  const actions = guest
    ? GUEST_ACTION_KEYS.map((key) => ACTIONS.find((action) => action.key === key)).filter(
        (action): action is Action => Boolean(action),
      )
    : ACTIONS.filter((a) => a.modes.includes(mode));
  const [openId, setOpenId] = useState<ServiceCategoryId | null>(null);
  const [otherSub, setOtherSub] = useState<string | null>(null);
  const [compose, setCompose] = useState<{
    kind: GuestComposeKind;
    categoryId: ServiceCategoryId;
    imageCategoryId: string;
    categoryLabel: string;
  } | null>(null);

  useEffect(() => {
    if (openId !== "other_help") setOtherSub(null);
  }, [openId]);
  const rootRef = useRef<HTMLElement>(null);
  const closeTimer = useRef<number | null>(null);

  const cancelClose = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const openNow = (id: ServiceCategoryId) => {
    cancelClose();
    setOpenId(id);
  };
  const closeSoon = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpenId(null), 180);
  };

  useEffect(() => cancelClose, []);

  useEffect(() => {
    if (!openId) return;
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpenId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [openId]);

  return (
    <nav
      ref={rootRef}
      aria-label={t("discoverHome.headerMenu.ariaLabel")}
      className={cn(vertical ? "flex flex-col gap-0.5" : "items-center gap-0.5", className)}
    >
      {SERVICE_CATEGORIES.map((cat) => {
        const id = cat.id as ServiceCategoryId;
        const open = openId === id;
        const label = t(`discoverHome.filters.${id}`, { defaultValue: cat.label });
        return (
          <div
            key={id}
            className="relative"
            onMouseEnter={() => openNow(id)}
            onMouseLeave={closeSoon}
          >
            <button
              type="button"
              onClick={() => openNow(id)}
              aria-haspopup="menu"
              aria-expanded={open}
              className={cn(
                vertical
                  ? "flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-start text-[15px] font-medium transition-colors"
                  : "inline-flex h-9 items-center whitespace-nowrap rounded-full px-3 text-[14px] font-semibold transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/70",
                open && mode === "work"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                  : open
                  ? "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400"
                  : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white",
              )}
            >
              {vertical ? (
                <>
                  <span className="flex min-w-0 items-center gap-3.5">
                    <img
                      src={categoryIllustrationSrc(id)}
                      alt=""
                      className="h-8 w-8 shrink-0 rounded-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400 rtl-flip-icon" aria-hidden />
                </>
              ) : (
                label
              )}
            </button>
            {open ? (
              <div
                role="menu"
                className={cn(
                  vertical
                    ? cn(
                        "absolute start-full z-[220] ms-1.5 max-h-[min(32rem,calc(100dvh-6rem))] overflow-y-auto rounded-2xl p-1.5",
                        id === "other_help" || id === "home_maintenance" ? "bottom-0" : "top-0",
                      )
                    : "absolute start-0 top-[calc(100%+10px)] z-[220] overflow-hidden rounded-2xl p-1.5",
                  id === "other_help" ? "w-[25rem]" : "w-[17.5rem]",
                  "border border-border/40 bg-background/95 shadow-xl backdrop-blur-xl",
                  "animate-in fade-in zoom-in-95 duration-150",
                )}
              >
                <div className="flex items-center gap-2.5 px-2.5 pb-2 pt-1.5">
                  <img
                    src={categoryIllustrationSrc(id)}
                    alt=""
                    className="h-8 w-8 rounded-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="text-[15px] font-bold text-foreground">
                    {t(`feed.categories.${id}`, { defaultValue: cat.label })}
                  </span>
                </div>
                {id === "other_help" ? (
                  <div className="mb-1.5 border-b border-border/50 px-1.5 pb-2.5">
                    <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                      {t("discoverHome.headerMenu.pickType")}
                    </p>
                    <div className="grid max-h-[15rem] grid-cols-2 gap-1 overflow-y-auto">
                      {[{ id: null as string | null }, ...OTHER_HELP_SUBCATEGORIES].map((sub) => {
                        const selected = otherSub === sub.id;
                        return (
                          <button
                            key={sub.id ?? "all"}
                            type="button"
                            onClick={() => setOtherSub(sub.id)}
                            aria-pressed={selected}
                            className={cn(
                              "flex min-w-0 items-center gap-2 rounded-xl px-2 py-1.5 text-left text-[13px] font-semibold transition-colors",
                              selected
                                ? mode === "work"
                                  ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                                  : "bg-orange-50 text-orange-700 ring-1 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30"
                                : "text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800",
                            )}
                          >
                            <img
                              src={categoryIllustrationSrc(sub.id ?? "other_help")}
                              alt=""
                              className="h-6 w-6 shrink-0 rounded-full object-cover"
                              loading="lazy"
                              decoding="async"
                            />
                            <span className="truncate">
                              {sub.id
                                ? t(`otherHelpSubcategories.${sub.id}`)
                                : t("discoverHome.filters.allOther", { defaultValue: "All other" })}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                {actions.map(({ key, icon: Icon, to }) => {
                  const copy = ACTION_COPY[key];
                  const labelKey =
                    guest && key === "post_request"
                      ? "discoverHome.headerMenu.guest.startRequest"
                      : copy.label;
                  const hintKey =
                    guest && key === "post_request"
                      ? "discoverHome.headerMenu.guest.startRequestHint"
                      : copy.hint;
                  return (
                  <button
                    key={key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenId(null);
                      const sub = id === "other_help" ? otherSub : null;
                      if (guest && (key === "post_offer" || key === "post_request")) {
                        const categoryLabel =
                          id === "other_help" && sub
                            ? t(`otherHelpSubcategories.${sub}`)
                            : t(`feed.categories.${id}`, { defaultValue: cat.label });
                        setCompose({
                          kind: key === "post_offer" ? "offer" : "request",
                          categoryId: id,
                          imageCategoryId: sub || id,
                          categoryLabel,
                        });
                        return;
                      }
                      if (key === "find_helpers") {
                        onActionDone?.();
                        navigate(to(id, sub));
                        return;
                      }
                      if (key === "find_offers") {
                        writeDiscoverHomeIntent("hire");
                        onActionDone?.();
                        navigate(discoverCategoryBrowsePath(id, "hire", sub));
                        return;
                      }
                      if (key === "find_requests") {
                        writeDiscoverHomeIntent("work");
                        onActionDone?.();
                        navigate(discoverHomeCategoryPath("work", id, sub, profile?.role));
                        return;
                      }
                      onActionDone?.();
                      navigate(to(id, sub));
                    }}
                    className={cn(
                      "group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-all duration-200",
                      "focus-visible:outline-none",
                      mode === "work"
                        ? "hover:bg-emerald-50 focus-visible:bg-emerald-50 dark:hover:bg-emerald-500/10 dark:focus-visible:bg-emerald-500/10"
                        : "hover:bg-orange-50 focus-visible:bg-orange-50 dark:hover:bg-orange-500/10 dark:focus-visible:bg-orange-500/10",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-6 w-6 shrink-0 transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110",
                        mode === "work"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-orange-500 dark:text-orange-400",
                      )}
                      strokeWidth={2}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-[14px] font-semibold leading-tight text-foreground transition-colors",
                          mode === "work"
                            ? "group-hover:text-emerald-800 dark:group-hover:text-emerald-300"
                            : "group-hover:text-orange-700 dark:group-hover:text-orange-300",
                        )}
                      >
                        {t(labelKey)}
                      </span>
                      <span className="block truncate text-[12px] text-muted-foreground">
                        {t(hintKey)}
                      </span>
                    </span>
                    <ChevronRight
                      className={cn(
                        "h-4 w-4 shrink-0 -translate-x-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 rtl-flip-icon",
                        mode === "work" ? "text-emerald-700 dark:text-emerald-400" : "text-orange-500 dark:text-orange-400",
                      )}
                      strokeWidth={2.5}
                    />
                  </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
      <GuestCategoryComposeDialog
        open={compose !== null}
        kind={compose?.kind ?? "request"}
        categoryId={compose?.categoryId ?? "cleaning"}
        imageCategoryId={compose?.imageCategoryId ?? compose?.categoryId ?? "cleaning"}
        categoryLabel={compose?.categoryLabel ?? ""}
        onOpenChange={(next) => {
          if (!next) setCompose(null);
        }}
      />
    </nav>
  );
}
