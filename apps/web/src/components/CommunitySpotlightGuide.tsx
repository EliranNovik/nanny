import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/AuthContext";
import {
  closeCommunitySpotlight,
  COMMUNITY_WELCOME_CLOSED_EVENT,
  isCommunitySpotlightPending,
  setCommunitySpotlightSessionActive,
} from "@/lib/featureAnnouncements";
import { profileHasCurrentLegalAcceptance } from "@/lib/legalAcceptance";
import { fetchUserHasPostedListings } from "@/lib/userHasPostedListings";

const NEW_USER_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

function isRecentlyJoined(createdAt?: string | null) {
  if (!createdAt) return false;
  const createdMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdMs)) return false;
  return Date.now() - createdMs < NEW_USER_WINDOW_MS;
}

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
];

type GuideStep = {
  target: string;
  title: string;
  body: string;
};

function findGuideTarget(name: string): HTMLElement | null {
  const nodes = [...document.querySelectorAll<HTMLElement>(`[data-guide="${name}"]`)];
  const sized = nodes.filter((el) => {
    const box = el.getBoundingClientRect();
    return box.width > 8 && box.height > 8;
  });
  return sized.find((el) => el.dataset.guideRank === "primary") ?? sized[0] ?? null;
}

function overlaps(
  a: { top: number; left: number; width: number; height: number },
  b: { top: number; left: number; width: number; height: number },
) {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}

function placeCard(
  hole: { top: number; left: number; width: number; height: number },
  cardWidth: number,
  cardHeight: number,
) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 16;
  const clampX = (x: number) => Math.min(Math.max(12, x), Math.max(12, vw - cardWidth - 12));
  const clampY = (y: number) => Math.min(Math.max(12, y), Math.max(12, vh - cardHeight - 12));

  const candidates = [
    { top: hole.top + hole.height + gap, left: hole.left },
    { top: hole.top, left: hole.left + hole.width + gap },
    { top: hole.top, left: hole.left - cardWidth - gap },
    { top: hole.top - cardHeight - gap, left: hole.left + hole.width - cardWidth },
    { top: hole.top - cardHeight - gap, left: hole.left },
  ];

  for (const raw of candidates) {
    const placed = {
      top: clampY(raw.top),
      left: clampX(raw.left),
      width: cardWidth,
      height: cardHeight,
    };
    const fits =
      placed.top >= 8 &&
      placed.left >= 8 &&
      placed.top + placed.height <= vh - 8 &&
      placed.left + placed.width <= vw - 8;
    if (fits && !overlaps(placed, hole)) return placed;
  }

  return {
    top: clampY(12),
    left: clampX(vw - cardWidth - 12),
    width: cardWidth,
    height: cardHeight,
  };
}

export function CommunitySpotlightGuide() {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const { pathname } = useLocation();
  const [revision, setRevision] = useState(0);
  const [session, setSession] = useState(0);
  const [step, setStep] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardSize, setCardSize] = useState({ width: 320, height: 188 });

  useEffect(() => {
    const bump = () => setRevision((value) => value + 1);
    window.addEventListener(COMMUNITY_WELCOME_CLOSED_EVENT, bump);
    return () => window.removeEventListener(COMMUNITY_WELCOME_CLOSED_EVENT, bump);
  }, []);

  const { data: hasListings, isFetched: listingsFetched } = useQuery({
    queryKey: ["user-has-posted-listings", user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: () => fetchUserHasPostedListings(user!.id),
  });

  useEffect(() => {
    if (!user?.id || !hasListings) return;
    closeCommunitySpotlight(user.id);
    setCommunitySpotlightSessionActive(false);
    setStep(null);
  }, [hasListings, user?.id]);

  const isFreelancer = profile?.role === "freelancer";
  const isClient = profile?.role === "client";
  const hidden = HIDDEN_ON.some((path) => pathname.startsWith(path));
  const pending = !!user?.id && isCommunitySpotlightPending(user.id);
  const legalOk = !!profile && profileHasCurrentLegalAcceptance(profile);
  const ready =
    (isClient || isFreelancer) &&
    pending &&
    legalOk &&
    !hidden &&
    listingsFetched &&
    !hasListings &&
    isRecentlyJoined(user?.created_at) &&
    revision >= 0;
  const home = isFreelancer ? "/freelancer/home" : "/client/home";

  const steps = useMemo<GuideStep[]>(
    () =>
      isFreelancer
        ? [
            {
              target: "post-offer",
              title: t("communityGuide.helperOfferTitle"),
              body: t("communityGuide.helperOfferBody"),
            },
            {
              target: "find-requests",
              title: t("communityGuide.helperRequestsTitle"),
              body: t("communityGuide.helperRequestsBody"),
            },
          ]
        : [
            {
              target: "post-request",
              title: t("communityGuide.clientPostTitle"),
              body: t("communityGuide.clientPostBody"),
            },
            {
              target: "find-helpers",
              title: t("communityGuide.clientFindTitle"),
              body: t("communityGuide.clientFindBody"),
            },
            {
              target: "search",
              title: t("communityGuide.clientSearchTitle"),
              body: t("communityGuide.clientSearchBody"),
            },
          ],
    [isFreelancer, t],
  );

  const finish = () => {
    if (user?.id) closeCommunitySpotlight(user.id);
    setCommunitySpotlightSessionActive(false);
    setStep(null);
    setRect(null);
    setSession((value) => value + 1);
  };

  useEffect(() => {
    if (step == null) {
      setCommunitySpotlightSessionActive(false);
      return;
    }
    setCommunitySpotlightSessionActive(true);
    if (user?.id) closeCommunitySpotlight(user.id);
  }, [step, user?.id]);

  useEffect(() => {
    if (step == null) return;
    if (pathname !== home) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dismiss once they leave home
  }, [home, pathname, step]);

  useEffect(() => {
    if (!ready) return;
    if (pathname !== home) return;
    let cancelled = false;
    let tries = 0;
    let timer = 0;
    const look = () => {
      if (cancelled) return;
      if (findGuideTarget(steps[0]?.target ?? "")) {
        setStep(0);
        return;
      }
      tries += 1;
      if (tries > 24) {
        finish();
        return;
      }
      timer = window.setTimeout(look, 150);
    };
    timer = window.setTimeout(look, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start once home is ready
  }, [home, pathname, ready, session, steps, user?.id]);

  useEffect(() => {
    if (step == null) return;
    const target = steps[step]?.target;
    if (!target) {
      setRect(null);
      return;
    }
    let frame = 0;
    const measure = () => {
      const el = findGuideTarget(target);
      setRect(el ? el.getBoundingClientRect() : null);
    };
    findGuideTarget(target)?.scrollIntoView({ block: "center", inline: "nearest" });
    frame = window.requestAnimationFrame(() => {
      measure();
      frame = window.requestAnimationFrame(measure);
    });
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step, steps]);

  useEffect(() => {
    if (step == null) return;
    const targetName = steps[step]?.target;
    if (!targetName) return;
    const el = findGuideTarget(targetName);
    if (!el) return;
    const onClick = () => finish();
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, steps, rect?.top, rect?.left]);

  useEffect(() => {
    if (step == null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, user?.id]);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || step == null) return;
    const box = el.getBoundingClientRect();
    if (box.width > 8 && box.height > 8) {
      setCardSize({ width: box.width, height: box.height });
    }
  }, [step, rect?.top, rect?.left]);

  if (step == null) return null;

  const current = steps[step];
  if (!current) return null;
  const accent = isFreelancer ? "bg-emerald-600 hover:bg-emerald-700" : "bg-orange-600 hover:bg-orange-700";
  const last = step >= steps.length - 1;

  const goNext = () => {
    if (last) {
      finish();
      return;
    }
    const upcoming = steps[step + 1];
    if (!upcoming) {
      finish();
      return;
    }
    if (upcoming.target && !findGuideTarget(upcoming.target)) {
      finish();
      return;
    }
    setStep(step + 1);
  };

  if (!rect) return null;

  const pad = 8;
  const hole = {
    top: Math.max(8, rect.top - pad),
    left: Math.max(8, rect.left - pad),
    width: Math.min(rect.width + pad * 2, window.innerWidth - 16),
    height: rect.height + pad * 2,
  };
  const cardWidth = Math.min(cardSize.width || 320, window.innerWidth - 24);
  const placed = placeCard(hole, cardWidth, cardSize.height || 188);

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[340]">
      <div className="absolute inset-x-0 top-0 bg-black/55" style={{ height: hole.top }} />
      <div
        className="absolute bg-black/55"
        style={{ top: hole.top, left: 0, width: hole.left, height: hole.height }}
      />
      <div
        className="absolute bg-black/55"
        style={{ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height }}
      />
      <div
        className="absolute inset-x-0 bg-black/55"
        style={{ top: hole.top + hole.height, bottom: 0 }}
      />
      <div
        className="pointer-events-none absolute rounded-2xl"
        style={{
          top: hole.top,
          left: hole.left,
          width: hole.width,
          height: hole.height,
          outline: "2px solid white",
          boxShadow: isFreelancer
            ? "0 0 0 6px rgba(16,185,129,0.9)"
            : "0 0 0 6px rgba(249,115,22,0.9)",
        }}
      />
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="community-guide-title"
        className="pointer-events-auto absolute rounded-3xl bg-white p-4 shadow-2xl dark:bg-zinc-900"
        style={{ top: placed.top, left: placed.left, width: cardWidth }}
      >
        <p className="text-[11px] font-black uppercase tracking-[0.16em] text-muted-foreground">
          {step + 1} / {steps.filter((item) => item.target).length}
        </p>
        <h2 id="community-guide-title" className="mt-1 text-[18px] font-black tracking-tight text-foreground">
          {current.title}
        </h2>
        <p className="mt-1 text-[14px] leading-snug text-muted-foreground">{current.body}</p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={finish}
            className="text-[13px] font-semibold text-muted-foreground hover:text-foreground"
          >
            {t("communityGuide.skip")}
          </button>
          <button
            type="button"
            onClick={goNext}
            className={`h-10 rounded-full px-5 text-[14px] font-bold text-white ${accent}`}
          >
            {last ? t("communityGuide.done") : t("communityGuide.next")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
