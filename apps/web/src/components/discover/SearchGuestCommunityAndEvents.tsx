import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  BadgeCheck,
  CalendarDays,
  ChevronRight,
  MapPin,
  MessageSquare,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { dateFnsLocaleFor } from "@/lib/dateFnsLocale";
import { parseGeneratedPostCopy } from "@/lib/generatedPostCopy";
import { avatarUrl } from "@/lib/imageTransform";
import { personInitials } from "@/lib/personInitials";
import { isolatedOfferPostPath } from "@/lib/profilePostShare";
import { loadProfilePostTranslationOverlays } from "@/lib/profilePostTranslations";
import { publicProfileMediaUrl } from "@/lib/publicProfileMedia";
import { supabase } from "@/lib/supabase";

type PostRow = {
  id: string;
  author_id: string;
  post_type_id: "event" | "community";
  caption: string | null;
  media_type: string | null;
  storage_path: string | null;
  post_metadata: Record<string, unknown> | null;
  ai_generated_copy: unknown;
  created_at: string | null;
  original_language: string | null;
};

type AuthorRow = {
  id: string;
  full_name: string | null;
  photo_url: string | null;
  is_verified: boolean | null;
};

type SectionPostCard = {
  id: string;
  kind: "event" | "community";
  title: string;
  imageUrl: string | null;
  authorName: string;
  authorPhotoUrl: string | null;
  authorVerified: boolean;
  location: string | null;
  eventDate: string | null;
  postedAgo: string | null;
};

function extractRawTitle(row: PostRow): string {
  const parsed = parseGeneratedPostCopy(row.ai_generated_copy);
  if (parsed?.title?.trim()) return parsed.title.trim();
  if (row.ai_generated_copy && typeof row.ai_generated_copy === "object") {
    const title = (row.ai_generated_copy as { title?: unknown }).title;
    if (typeof title === "string" && title.trim()) return title.trim();
  }
  return row.caption?.trim() || "";
}

function readMetaString(meta: Record<string, unknown> | null, keys: string[]): string | null {
  if (!meta) return null;
  for (const key of keys) {
    const val = meta[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return null;
}

export function SearchGuestCommunityAndEvents() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ["searchGuestCommunityAndEvents", i18n.language],
    staleTime: 60_000,
    queryFn: async (): Promise<{ events: SectionPostCard[]; community: SectionPostCard[] }> => {
      const select =
        "id, author_id, post_type_id, caption, media_type, storage_path, post_metadata, ai_generated_copy, created_at, original_language";
      const [eventsRes, communityRes] = await Promise.all([
        supabase
          .from("profile_posts")
          .select(select)
          .eq("post_type_id", "event")
          .order("created_at", { ascending: false })
          .limit(6),
        supabase
          .from("profile_posts")
          .select(select)
          .eq("post_type_id", "community")
          .order("created_at", { ascending: false })
          .limit(6),
      ]);

      const rawEvents = (eventsRes.data ?? []) as PostRow[];
      const rawCommunity = (communityRes.data ?? []) as PostRow[];
      const allRows = [...rawEvents, ...rawCommunity];
      if (allRows.length === 0) return { events: [], community: [] };

      const authorIds = [...new Set(allRows.map((r) => r.author_id).filter(Boolean))];
      const postIds = allRows.map((r) => r.id);

      const [profilesRes, overlays] = await Promise.all([
        authorIds.length > 0
          ? supabase
              .from("profiles")
              .select("id, full_name, photo_url, is_verified")
              .in("id", authorIds)
          : Promise.resolve({ data: [] as AuthorRow[] }),
        loadProfilePostTranslationOverlays(postIds, i18n.language),
      ]);

      const authors = new Map<string, AuthorRow>();
      for (const a of (profilesRes.data ?? []) as AuthorRow[]) {
        authors.set(a.id, a);
      }

      const toCard = (row: PostRow): SectionPostCard => {
        const author = authors.get(row.author_id);
        const overlay = overlays.get(row.id);
        const translated =
          overlay?.provider === "google_translate"
            ? overlay.title?.trim() || overlay.caption?.trim() || null
            : null;
        const title = translated || extractRawTitle(row);
        const imageUrl =
          row.media_type === "image" && row.storage_path?.trim()
            ? publicProfileMediaUrl(row.storage_path, {
                width: 480,
                height: 320,
                quality: 72,
                resize: "cover",
              })
            : null;
        const postedAgo = row.created_at
          ? formatDistanceToNow(new Date(row.created_at), {
              addSuffix: true,
              locale: dateFnsLocaleFor(i18n.language),
            })
          : null;
        return {
          id: row.id,
          kind: row.post_type_id,
          title,
          imageUrl,
          authorName: author?.full_name?.trim() || t("common.unknownUser", { defaultValue: "Member" }),
          authorPhotoUrl: author?.photo_url?.trim() || null,
          authorVerified: author?.is_verified === true,
          location: readMetaString(row.post_metadata, ["location", "city", "area", "address"]),
          eventDate: readMetaString(row.post_metadata, ["event_date", "date", "when"]),
          postedAgo,
        };
      };

      return {
        events: rawEvents.map(toCard).filter((c) => c.title.length > 0),
        community: rawCommunity.map(toCard).filter((c) => c.title.length > 0),
      };
    },
  });

  const events = data?.events ?? [];
  const community = data?.community ?? [];
  if (!isLoading && events.length === 0 && community.length === 0) return null;

  const renderSection = (
    kind: "event" | "community",
    items: SectionPostCard[],
    opts: {
      badge: string;
      title: string;
      subtitle: string;
      seeAllTo: string;
      badgeClass: string;
      fallbackBgClass: string;
      Icon: typeof CalendarDays;
    },
  ) => {
    if (!isLoading && items.length === 0) return null;
    const { badge, title, subtitle, seeAllTo, badgeClass, fallbackBgClass, Icon } = opts;

    return (
      <section className={kind === "community" ? "mt-8 border-t border-zinc-200/70 pt-8 dark:border-white/10" : ""}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}
              >
                <Icon className="h-3 w-3" aria-hidden />
                <span>{badge}</span>
              </span>
              <h2 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                {title}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(seeAllTo)}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-2.5 py-1 text-xs font-semibold text-orange-600 transition-colors hover:bg-orange-50 hover:text-orange-700 dark:text-orange-400 dark:hover:bg-orange-500/10"
          >
            <span>{t("common.showMore", { defaultValue: "Show more" })}</span>
            <ChevronRight className="h-3.5 w-3.5 rtl-flip-icon" aria-hidden />
          </button>
        </div>

        {isLoading ? (
          <div className="flex gap-3.5 overflow-hidden">
            {Array.from({ length: 3 }, (_, idx) => (
              <div
                key={idx}
                className="h-56 w-64 shrink-0 animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-800"
              />
            ))}
          </div>
        ) : (
          <div className="flex gap-3.5 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(isolatedOfferPostPath(item.id))}
                className="group flex w-64 shrink-0 flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white text-left shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-white/10 dark:bg-zinc-900/80"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center ${fallbackBgClass}`}
                    >
                      <Icon className="h-9 w-9 opacity-80" aria-hidden />
                    </div>
                  )}
                  <span
                    className={`absolute start-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold shadow-xs backdrop-blur-sm ${badgeClass}`}
                  >
                    <Icon className="h-3 w-3" aria-hidden />
                    <span>{badge}</span>
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-3">
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <Avatar className="h-5 w-5 shrink-0 border border-zinc-200/70 dark:border-white/15">
                      <AvatarImage
                        src={avatarUrl.xs(item.authorPhotoUrl || "") || undefined}
                        alt=""
                      />
                      <AvatarFallback className="text-[9px] font-bold">
                        {personInitials(item.authorName)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                      {item.authorName}
                    </span>
                    {item.authorVerified ? (
                      <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-sky-500" aria-hidden />
                    ) : null}
                  </div>

                  <p className="line-clamp-2 text-[13.5px] font-bold leading-snug text-zinc-900 dark:text-zinc-50">
                    {item.title}
                  </p>

                  <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {item.eventDate ? (
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {item.eventDate}
                      </span>
                    ) : null}
                    {item.location ? (
                      <span className="inline-flex items-center gap-0.5 truncate">
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                        <span className="truncate">{item.location}</span>
                      </span>
                    ) : null}
                    {item.postedAgo ? <span>{item.postedAgo}</span> : null}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="mt-10 border-t border-zinc-200/80 pt-8 dark:border-white/10">
      {renderSection("event", events, {
        badge: t("discoverHome.search.kindEvent", { defaultValue: "Event" }),
        title: t("discoverHome.search.guestEventsTitle", {
          defaultValue: "Community Events",
        }),
        subtitle: t("discoverHome.search.guestEventsSubtitle", {
          defaultValue: "Local meetups, workshops & neighborhood gatherings",
        }),
        seeAllTo: "/community/feed?type=event",
        badgeClass:
          "bg-indigo-50/95 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-500/20 dark:text-indigo-200 dark:ring-indigo-400/30",
        fallbackBgClass:
          "bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-500 dark:from-indigo-950/60 dark:to-violet-950/60 dark:text-indigo-300",
        Icon: CalendarDays,
      })}

      {renderSection("community", community, {
        badge: t("discoverHome.search.kindCommunity", { defaultValue: "Community" }),
        title: t("discoverHome.search.guestCommunityTitle", {
          defaultValue: "Community Posts",
        }),
        subtitle: t("discoverHome.search.guestCommunitySubtitle", {
          defaultValue: "Questions, recommendations & updates from neighbors",
        }),
        seeAllTo: "/community/feed?type=community",
        badgeClass:
          "bg-emerald-50/95 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-500/20 dark:text-emerald-200 dark:ring-emerald-400/30",
        fallbackBgClass:
          "bg-gradient-to-br from-emerald-50 to-teal-100 text-emerald-600 dark:from-emerald-950/60 dark:to-teal-950/60 dark:text-emerald-300",
        Icon: MessageSquare,
      })}
    </div>
  );
}
