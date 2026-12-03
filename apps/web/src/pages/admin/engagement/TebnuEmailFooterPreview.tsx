import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import {
  ANDROID_PLAY_STORE_URL,
  IOS_TESTFLIGHT_URL,
} from "@/lib/appStoreLinks";

/** Admin preview of the Tebnu engagement email footer (matches send-time wrap). */
export function TebnuEmailFooterPreview() {
  const year = new Date().getFullYear();
  return (
    <div className="bg-[#0B1220] px-4 pb-6 pt-5 text-white">
      <div className="flex items-center justify-center gap-2.5 text-left">
        <img
          src={BRAND_LOGO_SRC}
          alt="Tebnu"
          className="h-12 w-12 rounded-xl object-cover"
        />
        <div className="min-w-0">
          <div className="text-lg font-extrabold tracking-tight text-orange-500">
            Tebnu
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
            Give yourself more time.
          </p>
        </div>
      </div>
      <div className="my-3 h-px bg-white/10" />
      <div className="space-y-3 text-center text-[11px] leading-relaxed text-slate-400">
        <div>
          <div className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
            Download the app
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={IOS_TESTFLIGHT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-[10px] border border-white/70 bg-black px-3 py-2.5 no-underline"
            >
              <img
                src="/email/apple-logo.png"
                alt=""
                className="h-[22px] w-[22px] object-contain"
              />
              <span className="leading-none text-left">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
                  Download on the
                </span>
                <span className="mt-0.5 block text-[15px] font-bold tracking-tight text-white">
                  App Store
                </span>
              </span>
            </a>
            <a
              href={ANDROID_PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 rounded-[10px] border border-white/70 bg-black px-3 py-2.5 no-underline"
            >
              <img
                src="/email/google-play-logo.png"
                alt=""
                className="h-[22px] w-[22px] object-contain"
              />
              <span className="leading-none text-left">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
                  Get it on
                </span>
                <span className="mt-0.5 block text-[15px] font-bold tracking-tight text-white">
                  Google Play
                </span>
              </span>
            </a>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {(
            [
              {
                href: "https://www.instagram.com/tebnu_com/",
                label: "Instagram",
                icon: "/email/social-instagram.png",
              },
              {
                href: "https://x.com/tebnu_com",
                label: "X",
                icon: "/email/social-x.png",
              },
              {
                href: "https://www.facebook.com/groups/1030872452773051",
                label: "Facebook",
                icon: "/email/social-facebook.png",
              },
              {
                href: "https://www.youtube.com/channel/UCCpk55cUsehbHyp7HVhpXtw/community",
                label: "YouTube",
                icon: "/email/social-youtube.png",
              },
              {
                href: "https://www.linkedin.com/company/tebnu/about/?viewAsMember=true",
                label: "LinkedIn",
                icon: "/email/social-linkedin.png",
              },
            ] as const
          ).map((s) => (
            <a
              key={s.label}
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={s.label}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5"
            >
              <img src={s.icon} alt="" className="h-4 w-4 object-contain" />
            </a>
          ))}
        </div>
        <div>
          <span className="font-semibold text-slate-100">www.tebnu.com</span>
          {" · "}
          <span className="font-semibold text-slate-100">info@tebnu.com</span>
        </div>
        <div>About · Contact · Privacy · Terms</div>
        <div>
          <a
            href="/unsubscribe"
            className="font-semibold text-slate-400 no-underline"
          >
            Unsubscribe
          </a>
        </div>
        <div className="text-slate-500">
          © {year} Tebnu. All rights reserved.
        </div>
      </div>
    </div>
  );
}
