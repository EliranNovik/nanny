import { AdminEngagementPanel } from "@/pages/admin/engagement/AdminEngagementPanel";
import { Mail } from "lucide-react";

export default function AdminEngagementPage() {
  return (
    <div className="admin-page relative min-h-screen overflow-y-auto overscroll-contain bg-[#F6F4F1] pb-12 dark:bg-zinc-950 md:h-[calc(100dvh-4rem)] md:min-h-0">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.14),_transparent_60%)]"
      />
      <div className="relative mx-auto max-w-7xl space-y-6 p-4 md:p-6 lg:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-200/80 bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-orange-700 shadow-sm backdrop-blur dark:border-orange-500/30 dark:bg-zinc-900/70 dark:text-orange-300">
              <Mail className="h-3.5 w-3.5" />
              Lifecycle emails
            </div>
            <h1 className="text-3xl font-black tracking-tight text-zinc-950 dark:text-zinc-50 md:text-4xl">
              Engagement Center
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Launch and monitor the 14-day onboarding journey, edit templates,
              test sends to real members, and keep delivery under control.
            </p>
          </div>
        </header>

        <AdminEngagementPanel compact />
      </div>
    </div>
  );
}
