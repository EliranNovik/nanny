import { Link } from "react-router-dom";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";
import { ShieldCheck, Instagram, Facebook, Twitter, Youtube, Linkedin } from "lucide-react";
import { TelegramIcon, TikTokIcon, WhatsAppIcon } from "@/components/BrandIcons";
import { useTranslation } from "react-i18next";

export function Footer({ showStoreQr = true }: { showStoreQr?: boolean }) {
  const { t } = useTranslation();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="relative w-full overflow-hidden bg-slate-950 text-white py-16 px-6 sm:px-8 lg:px-12">
      {/* Decorative Gradient Blur */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-[120px] -translate-y-1/2"></div>

      <div className="relative z-10 w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
          {/* Brand Section */}
          <div className="space-y-6">
            <Link to="/" className="flex items-center gap-3 group/footer-logo">
              <img
                src={BRAND_LOGO_SRC}
                alt="Tebnu"
                className="h-14 w-auto transition-transform duration-500 group-hover/footer-logo:scale-105"
              />
              <span className="text-2xl font-black tracking-tighter text-primary">
                Tebnu
              </span>
            </Link>
            <p className="text-slate-400 font-medium leading-relaxed max-w-xs">
              {t("footer.description")}
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href="https://www.instagram.com/tebnu_com/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="h-10 w-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-primary/20 hover:border-primary/50 transition-all"
              >
                <Instagram className="w-5 h-5 text-slate-300" />
              </a>
              <a
                href="https://www.facebook.com/groups/1030872452773051"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="h-10 w-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-primary/20 hover:border-primary/50 transition-all"
              >
                <Facebook className="w-5 h-5 text-slate-300" />
              </a>
              <a
                href="https://t.me/tebnucom"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Telegram"
                className="h-10 w-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-primary/20 hover:border-primary/50 transition-all"
              >
                <TelegramIcon size={20} className="text-slate-300" />
              </a>
              <a
                href="https://x.com/tebnu_com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X"
                className="h-10 w-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-primary/20 hover:border-primary/50 transition-all"
              >
                <Twitter className="w-5 h-5 text-slate-300" />
              </a>
              <a
                href="https://www.youtube.com/channel/UCCpk55cUsehbHyp7HVhpXtw/community"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="h-10 w-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-primary/20 hover:border-primary/50 transition-all"
              >
                <Youtube className="w-5 h-5 text-slate-300" />
              </a>
              <a
                href="https://www.linkedin.com/company/tebnu/about/?viewAsMember=true"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="h-10 w-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-primary/20 hover:border-primary/50 transition-all"
              >
                <Linkedin className="w-5 h-5 text-slate-300" />
              </a>
              <a
                href="https://www.tiktok.com/@tebnu.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TikTok"
                className="h-10 w-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-primary/20 hover:border-primary/50 transition-all"
              >
                <TikTokIcon size={18} className="text-slate-300" />
              </a>
              <a
                href="https://chat.whatsapp.com/HcXggYu7iD47kldkMbfzYb"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                className="h-10 w-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-primary/20 hover:border-primary/50 transition-all"
              >
                <WhatsAppIcon size={20} className="text-slate-300" />
              </a>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <a
                href="https://apps.apple.com/il/app/tebnu/id6811976369"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 items-center gap-2 rounded-[0.6rem] border border-white/80 bg-black px-2.5 text-left text-white transition hover:bg-zinc-900 active:scale-[0.98]"
              >
                <img src="/app-store-apple.svg" alt="" className="h-6 w-6 shrink-0 object-contain" />
                <span className="leading-none">
                  <span className="block text-[8px] font-medium tracking-wide">{t("landing.creamHero.appStoreOn")}</span>
                  <span className="mt-0.5 block text-[15px] font-semibold tracking-[-0.02em]">{t("landing.creamHero.appStoreName")}</span>
                </span>
              </a>
              <a
                href="https://play.google.com/store/apps/details?id=com.tebnu.app"
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 items-center gap-2 rounded-[0.6rem] border-2 border-white bg-black px-2.5 text-left text-white transition hover:bg-zinc-900 active:scale-[0.98]"
              >
                <img src="/google-play-logo.svg" alt="" className="h-5 w-5 shrink-0 object-contain" />
                <span className="leading-none">
                  <span className="block text-[8px] font-medium uppercase tracking-[0.04em]">{t("landing.creamHero.playOn")}</span>
                  <span className="mt-0.5 block text-[15px] font-semibold tracking-[-0.02em]">{t("landing.creamHero.playName")}</span>
                </span>
              </a>
            </div>
            {showStoreQr ? (
              <div className="flex flex-wrap items-center gap-4 pt-1">
                {[
                  {
                    key: "apple",
                    qr: "/images/landing-qr-apple.svg?v=3",
                    label: t("landing.creamHero.appStoreName"),
                  },
                  {
                    key: "google",
                    qr: "/images/landing-qr-google.svg?v=2",
                    label: t("landing.creamHero.playName"),
                  },
                ].map((item) => (
                  <div key={item.key} className="flex flex-col items-center gap-1.5">
                    <img
                      src={item.qr}
                      alt={item.label}
                      className="h-20 w-20 rounded-xl bg-white p-1.5 shadow-sm"
                      loading="lazy"
                    />
                    <span className="text-[11px] font-semibold text-slate-300">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-sm font-black uppercase tracking-widest text-primary mb-6">
              {t("footer.product")}
            </h4>
            <ul className="space-y-4">
              <li>
                <Link
                  to="/onboarding?role=client"
                  className="text-slate-400 hover:text-white font-bold transition-colors"
                >
                  {t("footer.hireHelper")}
                </Link>
              </li>
              <li>
                <Link
                  to="/onboarding?role=freelancer"
                  className="text-slate-400 hover:text-white font-bold transition-colors"
                >
                  {t("footer.beHelper")}
                </Link>
              </li>
              <li>
                <Link to="/disclaimer" className="text-slate-400 hover:text-white font-bold transition-colors flex items-center gap-2">
                  {t("footer.safety")} <ShieldCheck className="w-4 h-4 text-green-500" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Company */}
          <div>
            <h4 className="text-sm font-black uppercase tracking-widest text-primary mb-6">
              {t("footer.company")}
            </h4>
            <ul className="space-y-4">
              <li>
                <Link
                  to="/about"
                  className="text-slate-400 hover:text-white font-bold transition-colors"
                >
                  {t("siteNav.aboutUs")}
                </Link>
              </li>
              <li>
                <Link
                  to="/contact"
                  className="text-slate-400 hover:text-white font-bold transition-colors"
                >
                  {t("siteNav.contact")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & App */}
          <div>
            <h4 className="text-sm font-black uppercase tracking-widest text-primary mb-6">
              {t("footer.official")}
            </h4>
            <ul className="space-y-4">
              <li>
                <Link
                  to="/terms"
                  className="text-slate-400 hover:text-white font-bold transition-colors"
                >
                  {t("legalHub.documents.terms")}
                </Link>
              </li>
              <li>
                <Link
                  to="/privacy"
                  className="text-slate-400 hover:text-white font-bold transition-colors"
                >
                  {t("legalHub.documents.privacy")}
                </Link>
              </li>
              <li>
                <Link
                  to="/cookies"
                  className="text-slate-400 hover:text-white font-bold transition-colors"
                >
                  {t("legalHub.documents.cookies")}
                </Link>
              </li>
              <li>
                <Link to="/disclaimer" className="text-slate-400 hover:text-white font-bold transition-colors">
                  {t("legalHub.documents.disclaimer")}
                </Link>
              </li>
            </ul>
            <div className="mt-8 pt-8 border-t border-white/5">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3">
                Supported by
              </p>
              <div className="flex items-center gap-2 grayscale opacity-50">
                <img
                  src={BRAND_LOGO_SRC}
                  alt=""
                  className="h-6 w-auto"
                />
                <span className="font-bold text-xs text-slate-200">
                  {t("footer.optionalVerification")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-6">
          <p className="text-slate-400 text-sm font-medium">
            &copy; {currentYear} Tebnu. {t("footer.rights")}
          </p>
          <div className="flex items-center gap-8 text-slate-400 text-xs font-bold uppercase tracking-widest">
            <Link
              to="/terms"
              className="hover:text-white transition-colors"
            >
              Legal
            </Link>
            <Link
              to="/privacy"
              className="hover:text-white transition-colors"
            >
              Privacy
            </Link>
            <Link
              to="/contact"
              className="hover:text-white transition-colors"
            >
              Support
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
