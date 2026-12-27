import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronRight, ClipboardList, HeartHandshake, Megaphone, PenSquare, Search, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import {
  OTHER_HELP_SUBCATEGORIES,
  SERVICE_CATEGORIES,
  type ServiceCategoryId,
} from "@/lib/serviceCategories";
import { GLOBAL_POSTS_PATH } from "@/lib/profilePostShare";
import { openOfferComposeModal } from "@/lib/offerComposeBridge";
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
    to: (id: string, sub?: string | null) =>
      `${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service&service=${encodeURIComponent(id)}${subQuery(sub ?? null)}`,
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
  inlineSubmenu = false,
  portalSideMenu = false,
  onActionDone,
}: {
  mode: Mode;
  className?: string;
  vertical?: boolean;
  inlineSubmenu?: boolean;
  portalSideMenu?: boolean;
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
  const [openId, setOpenId] = useState<string | null>(null);
  const [otherSub, setOtherSub] = useState<string | null>(null);
  const [otherExpanded, setOtherExpanded] = useState(false);
  const [flyoutStyle, setFlyoutStyle] = useState<{
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  } | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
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
  const portalMenuRef = useRef<HTMLDivElement | null>(null);
  const closeTimer = useRef<number | null>(null);

  const cancelClose = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const openNow = (key: string) => {
    cancelClose();
    if (openId === key) return;
    if (portalSideMenu && typeof window !== "undefined") {
      const rect = buttonRefs.current[key]?.getBoundingClientRect();
      if (rect) {
        const isRtl = document.documentElement.dir === "rtl";
        const anchorBottom = rect.top > window.innerHeight * 0.52;
        setFlyoutStyle({
          ...(isRtl
            ? { right: Math.max(8, window.innerWidth - rect.left + 2) }
            : { left: Math.max(8, rect.right + 2) }),
          ...(anchorBottom
            ? { bottom: Math.max(12, window.innerHeight - rect.bottom) }
            : { top: Math.max(12, Math.min(rect.top, window.innerHeight - 360)) }),
        });
      }
    }
    setOpenId(key);
  };
  const closeSoon = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpenId(null), 180);
  };

  useEffect(() => cancelClose, []);

  useEffect(() => {
    if (!openId) return;
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        !(portalMenuRef.current && portalMenuRef.current.contains(target))
      ) {
        setOpenId(null);
      }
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

  type MenuItemEntry = {
    key: string;
    id: ServiceCategoryId;
    subId: string | null;
    imageId: string;
    label: string;
    headerTitle: string;
  };

  const mainMenuItems: MenuItemEntry[] = (
    vertical ? SERVICE_CATEGORIES.filter((c) => c.id !== "other_help") : SERVICE_CATEGORIES
  ).map((c) => ({
    key: c.id,
    id: c.id as ServiceCategoryId,
    subId: null as string | null,
    imageId: c.id,
    label: t(`discoverHome.filters.${c.id}`, { defaultValue: c.label }),
    headerTitle: t(`feed.categories.${c.id}`, { defaultValue: c.label }),
  }));

  const otherSubItems: MenuItemEntry[] = vertical
    ? OTHER_HELP_SUBCATEGORIES.map((sub) => ({
      key: sub.id,
      id: "other_help" as ServiceCategoryId,
      subId: sub.id as string | null,
      imageId: sub.id,
      label: t(`otherHelpSubcategories.${sub.id}`, { defaultValue: sub.label }),
      headerTitle: t(`otherHelpSubcategories.${sub.id}`, { defaultValue: sub.label }),
    }))
    : [];

  const renderMenuItem = (item: MenuItemEntry) => {
    const { key: itemKey, id, subId, imageId, label, headerTitle } = item;
    const open = openId === itemKey;
    return (
      <div
        key={itemKey}
        className="relative"
        onMouseEnter={() => {
          if (!inlineSubmenu) openNow(itemKey);
        }}
        onMouseLeave={() => {
          if (!inlineSubmenu) closeSoon();
        }}
      >
        <button
          ref={(el) => {
            buttonRefs.current[itemKey] = el;
          }}
          type="button"
          onClick={() => {
            if (inlineSubmenu) {
              setOpenId((prev) => (prev === itemKey ? null : itemKey));
            } else {
              openNow(itemKey);
            }
          }}
          aria-haspopup="menu"
          aria-expanded={open}
          className={cn(
            vertical
              ? "flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-start text-[13.5px] font-medium transition-colors"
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
              <span className="flex min-w-0 items-center gap-2.5">
                <img
                  src={categoryIllustrationSrc(imageId)}
                  alt=""
                  className={cn("shrink-0 rounded-full object-cover", inlineSubmenu ? "h-6 w-6" : "h-9 w-9")}
                  loading="lazy"
                  decoding="async"
                />
                <span className="truncate">{label}</span>
              </span>
              {inlineSubmenu ? (
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-zinc-400 transition-transform",
                    open && "rotate-180 text-orange-500",
                  )}
                  aria-hidden
                />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400 rtl-flip-icon" aria-hidden />
              )}
            </>
          ) : (
            label
          )}
        </button>
        {open ? (() => {
          const menuNode = (
            <div
              ref={portalSideMenu ? portalMenuRef : undefined}
              data-header-category-portal-menu={portalSideMenu ? "" : undefined}
              role="menu"
              style={portalSideMenu && flyoutStyle ? flyoutStyle : undefined}
              onMouseEnter={portalSideMenu ? cancelClose : undefined}
              onMouseLeave={portalSideMenu ? closeSoon : undefined}
              className={cn(
                inlineSubmenu
                  ? "mt-1 w-full rounded-xl border border-border/40 bg-zinc-50/90 p-1.5 dark:bg-white/[0.04]"
                  : portalSideMenu
                    ? cn(
                      "fixed z-[260] max-h-[min(32rem,calc(100dvh-2rem))] overflow-y-auto rounded-2xl p-1.5",
                      id === "other_help" && !subId ? "w-[25rem]" : "w-[17.5rem]",
                      "border border-zinc-200/90 bg-white shadow-2xl dark:border-white/10 dark:bg-zinc-900",
                    )
                    : vertical
                      ? cn(
                        "absolute start-full z-[220] ms-1.5 max-h-[min(32rem,calc(100dvh-6rem))] overflow-y-auto rounded-2xl p-1.5",
                        id === "other_help" || id === "home_maintenance" ? "bottom-0" : "top-0",
                        id === "other_help" && !subId ? "w-[25rem]" : "w-[17.5rem]",
                        "border border-border/40 bg-background/95 shadow-xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150",
                      )
                      : cn(
                        "absolute start-0 top-[calc(100%+10px)] z-[220] overflow-hidden rounded-2xl p-1.5",
                        id === "other_help" ? "w-[25rem]" : "w-[17.5rem]",
                        "border border-border/40 bg-background/95 shadow-xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150",
                      ),
              )}
            >
              <div className="flex items-center gap-2.5 px-2.5 pb-2 pt-1.5">
                <img
                  src={categoryIllustrationSrc(imageId)}
                  alt=""
                  className="h-8 w-8 rounded-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
                <span className="text-[15px] font-bold text-foreground">
                  {headerTitle}
                </span>
              </div>
              {id === "other_help" && !subId ? (
                <div className="mb-1.5 border-b border-border/50 px-1.5 pb-2.5">
                  <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    {t("discoverHome.headerMenu.pickType")}
                  </p>
                  <div className={cn("grid max-h-[15rem] gap-1 overflow-y-auto", inlineSubmenu ? "grid-cols-1" : "grid-cols-2")}>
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
                  const sub = subId ?? (id === "other_help" ? otherSub : null);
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
                  if (key === "post_offer") {
                    onActionDone?.();
                    if (!openOfferComposeModal({ category: sub || id })) {
                      navigate(to(id, sub));
                    }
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
          );
          return portalSideMenu && typeof document !== "undefined"
            ? createPortal(menuNode, document.body)
            : menuNode;
        })() : null}
      </div>
    );
  };

  return (
    <nav
      ref={rootRef}
      aria-label={t("discoverHome.headerMenu.ariaLabel")}
      className={cn(vertical ? "flex flex-col gap-0.5" : "items-center gap-0.5", className)}
    >
      {mainMenuItems.map(renderMenuItem)}
      {vertical ? (
        <>
          <button
            type="button"
            onClick={() => setOtherExpanded((prev) => !prev)}
            aria-expanded={otherExpanded}
            className={cn(
              "flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-start text-[13.5px] font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/70",
              otherExpanded
                ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-white"
                : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white",
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <img
                src={categoryIllustrationSrc("other_help")}
                alt=""
                className={cn("shrink-0 rounded-full object-cover", inlineSubmenu ? "h-6 w-6" : "h-9 w-9")}
                loading="lazy"
                decoding="async"
              />
              <span className="truncate">
                {t("discoverHome.headerMenu.others", { defaultValue: "Others" })}
              </span>
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200",
                otherExpanded && "rotate-180",
              )}
              aria-hidden
            />
          </button>
          {otherExpanded ? (
            <div className="flex flex-col gap-0.5 ps-2">
              {otherSubItems.map(renderMenuItem)}
            </div>
          ) : null}
        </>
      ) : null}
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
