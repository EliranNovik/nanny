import type { MouseEvent, ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useGuestAuthPrompt } from "@/context/GuestAuthPromptContext";
import { cn } from "@/lib/utils";

type GuestAwareProfileLinkProps = {
  userId: string;
  children: ReactNode;
  className?: string;
  onClick?: (e: MouseEvent) => void;
  title?: string;
  "aria-label"?: string;
};

function guestCanOpenProfile(pathname: string) {
  return (
    pathname === "/community/feed" ||
    pathname.startsWith("/offers/") ||
    pathname.startsWith("/open-requests/") ||
    pathname.startsWith("/posts/") ||
    pathname.startsWith("/requests/") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/r/")
  );
}

/** Profile link for signed-in users. Guests on a post can open the public profile too. */
export function GuestAwareProfileLink({
  userId,
  children,
  className,
  onClick,
  title,
  "aria-label": ariaLabel,
}: GuestAwareProfileLinkProps) {
  const { user } = useAuth();
  const { openGuestAuthPrompt } = useGuestAuthPrompt();
  const location = useLocation();

  if (user || guestCanOpenProfile(location.pathname)) {
    return (
      <Link
        to={`/profile/${userId}`}
        className={className}
        onClick={(e) => {
          if (!user) e.stopPropagation();
          onClick?.(e);
        }}
        title={title}
        aria-label={ariaLabel ?? (user ? undefined : "View profile")}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={cn("cursor-pointer", className)}
      title={title}
      aria-label={ariaLabel ?? "View profile"}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openGuestAuthPrompt({ variant: "profile" });
      }}
    >
      {children}
    </button>
  );
}
