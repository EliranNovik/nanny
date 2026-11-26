import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { LandingSiteHeader } from "@/components/LandingSiteHeader";
import { PageFrame } from "@/components/page-frame";
import { Button } from "@/components/ui/button";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import {
  ANDROID_PLAY_STORE_URL,
  detectMobileStorePlatform,
  groupInviteAppSchemeUrl,
  IOS_TESTFLIGHT_URL,
  isInAppBrowser,
  storeUrlForPlatform,
} from "@/lib/appStoreLinks";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseGroupId(raw: string | undefined): string | null {
  const id = raw?.trim();
  if (!id || !UUID_RE.test(id)) return null;
  return id.toLowerCase();
}

export default function GroupInviteLandingPage() {
  const { id: rawId } = useParams<{ id: string }>();
  const groupId = useMemo(() => parseGroupId(rawId), [rawId]);
  const [platform] = useState(() => detectMobileStorePlatform());
  const storeUrl = storeUrlForPlatform(platform);
  const [status, setStatus] = useState<"opening" | "store">("opening");

  useEffect(() => {
    if (!groupId) return;
    if (
      /bot|crawler|spider|facebookexternalhit|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|applebot/i.test(
        navigator.userAgent,
      )
    ) {
      return;
    }

    const goToStore = () => {
      setStatus("store");
      if (platform === "other") return;
      window.location.replace(storeUrl);
    };

    // App is already missing if this HTTPS page loaded (universal / app links
    // would have opened Tebnu). In WhatsApp etc, try the app scheme first.
    if (isInAppBrowser()) {
      const appUrl = groupInviteAppSchemeUrl(groupId);
      const started = Date.now();
      const timer = window.setTimeout(() => {
        if (document.visibilityState === "visible" && Date.now() - started > 400) {
          goToStore();
        }
      }, 900);
      const onHide = () => {
        if (document.hidden) window.clearTimeout(timer);
      };
      document.addEventListener("visibilitychange", onHide);
      window.location.href = appUrl;
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener("visibilitychange", onHide);
      };
    }

    goToStore();
    return undefined;
  }, [groupId, platform, storeUrl]);

  return (
    <PageFrame
      variant="fullBleed"
      className="bg-[#FAF6EF] dark:bg-[#09090b]"
      frameName="group-invite"
    >
      <LandingSiteHeader
        hidePostFeedLink
        hideLeftLogo
        mobileMatchLanding
        fixedOnMobile
        hideBackButtonMobile
        variant="brand"
      />

      <div className="mx-auto flex min-h-[70vh] w-full max-w-lg flex-col items-center justify-center px-6 pb-16 pt-[5.5rem] text-center">
        <img src={BRAND_LOGO_SRC} alt="Tebnu" className="h-16 w-auto" />
        <h1 className="mt-6 text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Join this group on Tebnu
        </h1>
        <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400">
          {status === "opening"
            ? "Opening Tebnu…"
            : platform === "ios"
              ? "Get Tebnu on TestFlight to open this invite."
              : platform === "android"
                ? "Get Tebnu on Google Play to open this invite."
                : "Get the Tebnu app to open this invite."}
        </p>

        <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
          {platform !== "android" ? (
            <Button asChild className="rounded-full px-6 font-bold">
              <a href={IOS_TESTFLIGHT_URL}>Download for iPhone</a>
            </Button>
          ) : null}
          {platform !== "ios" ? (
            <Button
              asChild
              variant={platform === "android" ? "default" : "outline"}
              className="rounded-full px-6 font-bold"
            >
              <a href={ANDROID_PLAY_STORE_URL}>Get it on Google Play</a>
            </Button>
          ) : null}
        </div>
      </div>
    </PageFrame>
  );
}
