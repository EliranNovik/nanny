import { cn } from "@/lib/utils";
import { BRAND_LOGO_SRC } from "@/lib/brandLogo";

/** Centered logo shown while auth / session is initializing (replaces generic spinner). */
export function AppBootSplashLogo({
  className,
}: {
  className?: string;
}) {
  return (
    <img
      src={BRAND_LOGO_SRC}
      alt=""
      decoding="async"
      className={cn(
        "h-24 w-24 rounded-[1.4rem] object-cover shadow-md sm:h-28 sm:w-28 motion-safe:animate-pulse",
        className,
      )}
    />
  );
}

export function AppBootSplash() {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center bg-white dark:bg-background px-6"
      role="status"
      aria-label="Loading"
    >
      <AppBootSplashLogo />
    </div>
  );
}
