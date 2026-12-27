import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { GalleryHorizontal, Home, MessageCircle, Plus, Users } from "lucide-react";
import { openOfferComposeModal } from "@/lib/offerComposeBridge";
import { GLOBAL_POSTS_PATH } from "@/lib/profilePostShare";
import { cn } from "@/lib/utils";

const GUEST_NAV = [
  { to: "/community/feed", labelKey: "siteNav.postFeed", icon: GalleryHorizontal, match: (path: string) => path === "/community/feed" },
  { to: "/about", labelKey: "siteNav.aboutUs", icon: Users, match: (path: string) => path === "/about" },
  { to: "/contact", labelKey: "siteNav.contact", icon: MessageCircle, match: (path: string) => path === "/contact" },
  { to: "/", labelKey: "siteNav.home", icon: Home, match: (path: string) => path === "/" },
] as const;

export const GUEST_ASIDE_COLLAPSED_WIDTH_CLASS = "w-[6.5rem] lg:w-[7rem]";
export const GUEST_ASIDE_EXPANDED_WIDTH_CLASS = "w-[13.5rem]";

const itemClass = (active: boolean, expanded: boolean) =>
  cn(
    "group rounded-2xl transition-all duration-200 hover:translate-x-1 hover:shadow-sm active:scale-[0.98]",
    expanded
      ? "flex w-full flex-row items-center gap-3 px-3 py-2.5 text-left"
      : "flex flex-col items-center gap-2 px-1.5 py-2.5 text-center",
    "text-zinc-600 hover:bg-white hover:text-zinc-950",
    "dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white",
    active && "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white",
  );

/** Desktop left column for unsigned users on `/community/feed`. */
export function GuestCommunityFeedAside({
  className,
  expanded = false,
  showSiteNav = true,
  flushTop = false,
  onFindHelp,
  onOfferHelp,
}: {
  className?: string;
  expanded?: boolean;
  showSiteNav?: boolean;
  /** Sit at the top of the viewport when the page has no header. */
  flushTop?: boolean;
  onFindHelp?: () => void;
  onOfferHelp?: () => void;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const widthClass = expanded
    ? GUEST_ASIDE_EXPANDED_WIDTH_CLASS
    : GUEST_ASIDE_COLLAPSED_WIDTH_CLASS;

  return (
    <>
      <div className={cn("hidden shrink-0 md:block", widthClass)} aria-hidden />
      <aside
        className={cn(
          "hidden md:fixed md:bottom-0 md:left-0 md:z-40 md:flex",
          flushTop ? "md:top-0" : "md:top-[4.75rem]",
          widthClass,
          "flex-col overflow-hidden px-2 pb-4 pt-3 transition-[width] duration-200",
          className,
        )}
      >
        <nav
          className={cn(
            "grid shrink-0 transition-[grid-template-rows,opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            showSiteNav
              ? "grid-rows-[1fr] translate-y-0 opacity-100"
              : "pointer-events-none grid-rows-[0fr] -translate-y-1 opacity-0",
          )}
          aria-label="Site"
          aria-hidden={!showSiteNav}
        >
          <div className="overflow-hidden">
          <div className="flex flex-col items-stretch gap-1">
          {GUEST_NAV.map(({ to, labelKey, icon: Icon, match }) => {
            const active = match(pathname);
            const label = t(labelKey);
            return (
              <Link
                key={to}
                to={to}
                title={label}
                className={itemClass(active, expanded)}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="h-6 w-6 shrink-0" strokeWidth={2.2} aria-hidden />
                <span
                  className={cn(
                    "leading-tight tracking-tight",
                    expanded ? "text-sm font-bold" : "text-[10px] font-semibold",
                  )}
                >
                  {label}
                </span>
              </Link>
            );
          })}
          </div>
          </div>
        </nav>

        <div className="mt-auto flex min-h-0 w-full flex-col items-center overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {onFindHelp && onOfferHelp ? (
          <div className="flex w-full flex-col items-center gap-2.5 pb-1 pt-3">
            <button
              type="button"
              onClick={() => navigate("/client/create?postType=request_help")}
              title={t("nav.postRequest", { defaultValue: "Post a request" })}
              className={cn(
                "group inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-600 to-orange-500 text-[13px] font-bold tracking-tight text-white shadow-[0_12px_24px_-10px_rgba(234,88,12,0.65)] ring-1 ring-orange-400/30 transition-all duration-200 hover:-translate-y-0.5 hover:from-orange-500 hover:to-orange-600 active:scale-[0.98]",
                expanded ? "h-11 w-[90%] px-3" : "h-11 w-11",
              )}
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/25 transition-transform duration-200 group-hover:scale-105">
                <Plus className="h-4 w-4 shrink-0" strokeWidth={2.75} aria-hidden />
              </span>
              {expanded ? (
                <span className="truncate">
                  {t("nav.postRequest", { defaultValue: "Post a request" })}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!openOfferComposeModal()) {
                  navigate(`${GLOBAL_POSTS_PATH}?compose=1&postType=offer_service`);
                }
              }}
              title={t("nav.postOffer", { defaultValue: "Post an offer" })}
              className={cn(
                "group inline-flex items-center justify-center gap-2 rounded-full bg-white text-[13px] font-bold tracking-tight text-zinc-900 shadow-[0_8px_20px_-8px_rgba(28,25,23,0.18)] ring-1 ring-zinc-900/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-50 active:scale-[0.98] dark:bg-white dark:text-zinc-900 dark:ring-white/25 dark:hover:bg-zinc-100",
                expanded ? "h-11 w-[90%] px-3" : "h-11 w-11",
              )}
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-900/[0.06] text-zinc-900 ring-1 ring-zinc-900/10 transition-transform duration-200 group-hover:scale-105">
                <Plus className="h-4 w-4 shrink-0" strokeWidth={2.75} aria-hidden />
              </span>
              {expanded ? (
                <span className="truncate">
                  {t("nav.postOffer", { defaultValue: "Post an offer" })}
                </span>
              ) : null}
            </button>
          </div>
        ) : null}

        {expanded ? (
          <section className="mx-auto mt-3 w-[90%] overflow-hidden rounded-[22px] bg-gradient-to-b from-orange-50 to-white px-3 pb-4 pt-4 text-center shadow-sm dark:from-zinc-800 dark:to-zinc-900">
            <p className="text-[18px] font-black leading-[1.05] tracking-[-0.04em] text-zinc-900 dark:text-white">
              Help is closer
              <span className="mt-1 block bg-gradient-to-r from-orange-500 to-rose-500 bg-clip-text italic text-transparent">
                in the app
              </span>
            </p>
            <p className="mt-1 text-[11px] font-medium leading-snug text-zinc-500 dark:text-zinc-400">
              Find people nearby wherever you are
            </p>
            <div className="mt-3 h-64 overflow-hidden">
              <img
                src="/images/landing-app-home-screenshot.png"
                alt="Tebnu mobile app"
                className="mx-auto w-[168px] rounded-[24px] object-contain object-top drop-shadow-lg"
                loading="lazy"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              <a
                href="https://apps.apple.com/il/app/tebnu/id6811976369"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-black px-2 text-white transition hover:bg-zinc-900 active:scale-[0.98]"
              >
                <img src="/app-store-apple.svg" alt="" className="h-4 w-4 shrink-0" />
                <span className="text-[12px] font-semibold">Apple</span>
              </a>
              <a
                href="https://play.google.com/store/apps/details?id=com.tebnu.app"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 items-center justify-center gap-1.5 rounded-lg border-2 border-white bg-black px-2 text-white transition hover:bg-zinc-900 active:scale-[0.98]"
              >
                <img src="/google-play-logo.svg" alt="" className="h-4 w-4 shrink-0" />
                <span className="text-[12px] font-semibold">Android</span>
              </a>
            </div>
          </section>
        ) : null}
        </div>

      </aside>
    </>
  );
}
