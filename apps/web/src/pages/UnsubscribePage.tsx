import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  guestSiteHeaderChromeProps,
  LandingSiteHeader,
} from "@/components/LandingSiteHeader";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { usePageSeo } from "@/lib/seo";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { CheckCircle2, Loader2, MailX } from "lucide-react";

function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (import.meta.env.DEV) {
    if (
      !configured ||
      configured.includes("localhost:4000") ||
      configured.includes("127.0.0.1:4000")
    ) {
      return "";
    }
    return configured;
  }
  return configured || "";
}

const API_BASE = resolveApiBase();

export default function UnsubscribePage() {
  const [params] = useSearchParams();
  const token = useMemo(() => params.get("token")?.trim() || "", [params]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [already, setAlready] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);

  usePageSeo({
    title: "Unsubscribe · Tebnu",
    description: "Stop automated Tebnu engagement emails.",
    path: "/unsubscribe",
  });

  useEffect(() => {
    if (!token) return;
    void fetch(
      `${API_BASE}/api/engagement/unsubscribe?token=${encodeURIComponent(token)}`,
    )
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          email?: string;
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || "This unsubscribe link is invalid.");
          return;
        }
        setMaskedEmail(data.email || null);
      })
      .catch(() => setError("Could not verify this unsubscribe link."));
  }, [token]);

  async function confirm() {
    if (!token || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/engagement/unsubscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        alreadyUnsubscribed?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not unsubscribe. Please try again.");
        return;
      }
      setAlready(Boolean(data.alreadyUnsubscribed));
      setDone(true);
    } catch {
      setError("Could not unsubscribe. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6EF] text-slate-900 dark:bg-[#09090b] dark:text-zinc-100">
      <LandingSiteHeader
        {...guestSiteHeaderChromeProps}
        className="!bg-[#FAF6EF] dark:!bg-background"
      />
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-[0_18px_50px_-28px_rgba(15,23,42,0.35)] dark:bg-zinc-900 md:p-8">
          <div className="flex items-center gap-3">
            <img
              src={BRAND_LOGO_SRC}
              alt="Tebnu"
              className="h-11 w-11 rounded-xl object-cover"
            />
            <div>
              <div className="text-lg font-extrabold tracking-tight text-orange-500">
                Tebnu
              </div>
              <div className="text-xs text-muted-foreground">
                Email preferences
              </div>
            </div>
          </div>

          {!token ? (
            <div className="mt-6 space-y-3">
              <h1 className="text-2xl font-black tracking-tight">
                Missing unsubscribe link
              </h1>
              <p className="text-sm text-muted-foreground">
                Open the unsubscribe link from a Tebnu email to stop automated
                messages for your account.
              </p>
            </div>
          ) : done ? (
            <div className="mt-6 space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {already ? "Already unsubscribed" : "Unsubscribed"}
              </div>
              <h1 className="text-2xl font-black tracking-tight">
                You won’t get automated emails
              </h1>
              <p className="text-sm text-muted-foreground">
                We stopped engagement and onboarding emails
                {maskedEmail ? ` for ${maskedEmail}` : ""}. Transactional
                messages about your account may still be sent when needed.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800">
                <MailX className="h-5 w-5 text-zinc-600 dark:text-zinc-300" />
              </div>
              <h1 className="text-2xl font-black tracking-tight">
                Unsubscribe from automated emails?
              </h1>
              <p className="text-sm text-muted-foreground">
                This stops Tebnu onboarding and engagement emails
                {maskedEmail ? ` for ${maskedEmail}` : ""}. You can keep using
                the app as usual.
              </p>
              {error ? (
                <div className="rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">
                  {error}
                </div>
              ) : null}
              <Button
                className="h-11 w-full rounded-full"
                disabled={busy || Boolean(error && !maskedEmail)}
                onClick={() => void confirm()}
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Unsubscribing…
                  </>
                ) : (
                  "Confirm unsubscribe"
                )}
              </Button>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
