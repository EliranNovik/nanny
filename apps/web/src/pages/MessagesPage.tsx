import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useDesktopSidePanel } from "@/context/DesktopSidePanelContext";
import { supabase } from "@/lib/supabase";
import {
  fetchInboxActivityAlerts,
  inboxActivityKindLabel,
  type NotificationAlert,
} from "@/lib/inboxActivityAlerts";
import {
  loadDismissedActivityIds,
  persistDismissedActivityIds,
} from "@/lib/inboxDismissedActivity";
import {
  persistHiddenChatUserIds,
} from "@/lib/inboxHiddenChats";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MessagesPageSkeleton } from "@/components/loading/PageSkeletons";
import {
  MessageCircle,
  Bell,
  Briefcase,
  MessageSquare,
  Search,
  Trash2,
  X,
  Bookmark,
  Check,
  BadgeCheck,
  ShieldCheck,
  Sparkles,
  ChevronDown,
  Menu,
} from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { inboxAvatarFallbackClass } from "@/lib/inboxAvatarFallback";
import {
  mobileTallBottomSheetDialogClass,
  mobileBottomSheetSlideAnimationClass,
} from "@/lib/mobileModalLayout";
import { glassBadgeClass } from "@/lib/glassBadge";
import ChatPage from "./ChatPage";
import { useSearchParams } from "react-router-dom";
import {
  useMessagesInbox,
  type InboxConversation,
} from "@/hooks/data/useMessagesInbox";
import { prefetchChatThread } from "@/hooks/data/useChatThread";
import { prefetchChatLinkPreviews } from "@/lib/chatLinkPreviewApi";
import { ChatSimpleHeader } from "@/components/messages/ChatSimpleHeader";
import { SupportAiToggle } from "@/components/messages/SupportAiToggle";
import {
  MessagesInboxFloatingHeader,
} from "@/components/messages/MessagesInboxFloatingHeader";
import { useChatHeaderAvatarStatus } from "@/hooks/useChatHeaderAvatarStatus";
import { chatContactPreview } from "@/lib/chatSharePayloads";
import { memberModerationNotice } from "@/lib/moderationChatCopy";
import { messageBodyForDisplay } from "@/components/chat/AiSentAvatar";
import { chatMessagePlainText } from "@/lib/linkifyMessageBody";
import { maskAdminProfile } from "@/lib/adminProfiles";
import {
  fetchAdminHandoffWaiting,
  type AdminHandoffWaiting,
} from "@/lib/adminHandoffInbox";
import { useTabletViewport } from "@/hooks/useIsTabletViewport";

function trimPreviewNoise(body: string | null | undefined): string {
  if (!body) return "";
  return chatMessagePlainText(body.trim().replace(/^✓+\s*/u, "").trimStart());
}

type Conversation = InboxConversation;

type InboxRow =
  | { kind: "chat"; key: string; sortAt: number; conversation: Conversation }
  | { kind: "activity"; key: string; sortAt: number; alert: NotificationAlert };

function shouldOpenMobileChatPane(): boolean {
  if (typeof window === "undefined") return false;
  if (window.innerWidth >= 768) return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get("conversation")) return true;
  return /\/messages\/[^/]+/.test(window.location.pathname);
}

function InboxSecuredFooter() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-center gap-2.5 px-4 py-8 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] md:py-10">
      <ShieldCheck
        className="h-[1.375rem] w-[1.375rem] shrink-0 text-emerald-500 dark:text-emerald-400 md:h-6 md:w-6"
        aria-hidden
      />
      <p className="text-center text-sm font-medium leading-snug text-muted-foreground md:text-[15px]">
        {t("messagesPage.securedWithin")}{" "}
        <span className="text-foreground/75 dark:text-white/70">tebnu.com</span>
      </p>
    </div>
  );
}

export default function MessagesPage() {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const { adminMenuOpen, setAdminMenuOpen } = useDesktopSidePanel();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isTablet } = useTabletViewport();
  const params = useParams<{ conversationId?: string }>();
  /** `/messages?conversation=` or `/messages/:conversationId` (both routes render this page) */
  const conversationId =
    searchParams.get("conversation") ?? params.conversationId ?? null;

  const inboxQuery = useMessagesInbox(user?.id, profile?.role);
  const conversations = inboxQuery.data ?? [];
  const [activityAlerts, setActivityAlerts] = useState<NotificationAlert[]>([]);
  const [dismissedActivityIds, setDismissedActivityIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [hiddenChatUserIds, setHiddenChatUserIds] = useState<Set<string>>(
    () => new Set(),
  );
  const loading = inboxQuery.isPending && conversations.length === 0;
  const [isManageMode, setIsManageMode] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userSearchResults, setUserSearchResults] = useState<any[]>([]);
  const [contactSearchQuery, setContactSearchQuery] = useState("");
  const [contactFilterUnread, setContactFilterUnread] = useState(false);
  const [contactFilterWaiting, setContactFilterWaiting] = useState(false);
  const [contactFilterFavorites, setContactFilterFavorites] = useState(false);
  const [adminFilterMenuOpen, setAdminFilterMenuOpen] = useState(false);
  const adminFilterMenuRef = useRef<HTMLDivElement>(null);
  const [handoffWaiting, setHandoffWaiting] = useState<AdminHandoffWaiting>({
    userIds: new Set(),
    conversationByUserId: new Map(),
  });
  const [favoriteUserIds, setFavoriteUserIds] = useState<Set<string>>(
    () => new Set(),
  );

  const { pathname } = useLocation();
  const onMessagesRoute = pathname === "/messages" || pathname.startsWith("/messages/");

  useEffect(() => {
    if (!adminFilterMenuOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!adminFilterMenuRef.current?.contains(event.target as Node)) {
        setAdminFilterMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAdminFilterMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [adminFilterMenuOpen]);

  // Native tablet messages always opens the newest available thread.
  // This page stays mounted on other routes, so only touch the URL while it is showing.
  useEffect(() => {
    if (
      onMessagesRoute &&
      isTablet &&
      !conversationId &&
      conversations.length > 0 &&
      !inboxQuery.isPending
    ) {
      setSearchParams({ conversation: conversations[0].id }, { replace: true });
    }
  }, [
    conversationId,
    conversations,
    inboxQuery.isPending,
    isTablet,
    onMessagesRoute,
    setSearchParams,
  ]);

  useEffect(() => {
    if (!userSearchQuery.trim()) {
      setUserSearchResults([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, photo_url, role")
        .ilike("full_name", `%${userSearchQuery}%`)
        .neq("id", user?.id || "")
        .or("is_admin.eq.false,is_admin.is.null")
        .limit(10);
      if (!cancelled && data) {
        setUserSearchResults(data);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userSearchQuery, user?.id]);

  useEffect(() => {
    if (!user?.id || profile?.is_admin !== true) {
      setHandoffWaiting({ userIds: new Set(), conversationByUserId: new Map() });
      return;
    }
    let cancelled = false;
    void fetchAdminHandoffWaiting(user.id).then((waiting) => {
      if (!cancelled) setHandoffWaiting(waiting);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, profile?.is_admin, inboxQuery.dataUpdatedAt]);

  useEffect(() => {
    if (!user?.id) {
      setFavoriteUserIds(new Set());
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("profile_favorites")
        .select("favorite_user_id")
        .eq("user_id", user.id);
      if (cancelled) return;
      if (error) {
        console.warn("[MessagesPage] profile_favorites:", error);
        setFavoriteUserIds(new Set());
        return;
      }
      setFavoriteUserIds(
        new Set((data ?? []).map((row) => row.favorite_user_id as string)),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!newChatOpen) {
      setUserSearchQuery("");
      setUserSearchResults([]);
    }
  }, [newChatOpen]);

  const handleCreateChat = async (selectedUserId: string) => {
    if (!user) return;
    setNewChatOpen(false);
    setUserSearchQuery("");

    try {
      const { data: existing } = await supabase
        .from("conversations")
        .select("id")
        .or(`and(client_id.eq.${user.id},freelancer_id.eq.${selectedUserId}),and(client_id.eq.${selectedUserId},freelancer_id.eq.${user.id})`)
        .maybeSingle();

      if (existing) {
        handleConversationClick(existing.id);
      } else {


        // Deterministic assignment to ensure unique conversation record
        const [idA, idB] = [user.id, selectedUserId].sort();
        const client_id = idA;
        const freelancer_id = idB;

        const { data: created } = await supabase
          .from("conversations")
          .insert({ client_id, freelancer_id, job_id: null })
          .select("id")
          .single();

        if (created) {
          handleConversationClick(created.id);
        }
      }
    } catch (err) {
      console.error("[MessagesPage] Error starting chat:", err);
    }
  };

  const visibleActivityAlerts = useMemo(
    () => activityAlerts.filter((a) => !dismissedActivityIds.has(a.id)),
    [activityAlerts, dismissedActivityIds],
  );

  const chatInboxRows = useMemo((): Extract<InboxRow, { kind: "chat" }>[] => {
    const rows: Extract<InboxRow, { kind: "chat" }>[] = [];
    for (const c of conversations) {
      const oid = c.other_user_id;
      if (oid && hiddenChatUserIds.has(oid)) continue;
      const sortAt = c.last_message?.created_at
        ? new Date(c.last_message.created_at).getTime()
        : new Date(c.created_at).getTime();
      rows.push({ kind: "chat", key: `chat-${c.id}`, sortAt, conversation: c });
    }
    rows.sort((x, y) => {
      const xHasMessage = Boolean(x.conversation.last_message);
      const yHasMessage = Boolean(y.conversation.last_message);
      if (xHasMessage !== yHasMessage) return xHasMessage ? -1 : 1;
      return y.sortAt - x.sortAt;
    });
    return rows;
  }, [conversations, hiddenChatUserIds]);

  const filteredChatInboxRows = useMemo(() => {
    const q = contactSearchQuery.trim().toLowerCase();
    return chatInboxRows.filter((row) => {
      const convo = row.conversation;
      if (contactFilterUnread && !(convo.unread_count > 0)) return false;
      if (contactFilterWaiting) {
        const oid = convo.other_user_id;
        if (!oid || !handoffWaiting.userIds.has(oid)) return false;
      }
      if (contactFilterFavorites) {
        const oid = convo.other_user_id;
        if (!oid || !favoriteUserIds.has(oid)) return false;
      }
      if (!q) return true;
      const name = convo.other_user_profile?.full_name?.toLowerCase() ?? "";
      const preview = trimPreviewNoise(convo.last_message?.body).toLowerCase();
      return name.includes(q) || preview.includes(q);
    });
  }, [
    chatInboxRows,
    contactFilterFavorites,
    contactFilterUnread,
    contactFilterWaiting,
    contactSearchQuery,
    favoriteUserIds,
    handoffWaiting.userIds,
  ]);

  const handoffWaitingCount = useMemo(() => {
    if (profile?.is_admin !== true) return 0;
    return chatInboxRows.filter((row) => {
      const oid = row.conversation.other_user_id;
      return Boolean(oid && handoffWaiting.userIds.has(oid));
    }).length;
  }, [chatInboxRows, handoffWaiting.userIds, profile?.is_admin]);

  const hasContactListFilters =
    contactFilterUnread ||
    contactFilterWaiting ||
    contactFilterFavorites ||
    contactSearchQuery.trim().length > 0;

  const contactFilterChipClass = (active: boolean) =>
    cn(
      "inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-white px-3.5 py-2 text-[13px] font-semibold transition-colors dark:bg-zinc-900",
      active
        ? "border-orange-500 text-orange-700 dark:border-orange-500 dark:text-orange-400"
        : "border-orange-200 text-orange-600 hover:border-orange-400 hover:text-orange-700 dark:border-orange-900/70 dark:text-orange-400 dark:hover:border-orange-600",
    );

  const activityInboxRows = useMemo((): Extract<InboxRow, { kind: "activity" }>[] => {
    const rows: Extract<InboxRow, { kind: "activity" }>[] = [];
    for (const a of visibleActivityAlerts) {
      const sortAt = a.created_at ? new Date(a.created_at).getTime() : 0;
      rows.push({ kind: "activity", key: `act-${a.id}`, sortAt, alert: a });
    }
    rows.sort((x, y) => y.sortAt - x.sortAt);
    return rows;
  }, [visibleActivityAlerts]);

  const [inboxTab, setInboxTab] = useState<"messages" | "news">("messages");

  const inboxUnreadTotal = useMemo(
    () => conversations.reduce((s, c) => s + (c.unread_count || 0), 0),
    [conversations],
  );

  const activeConversationForChat = useMemo(() => {
    if (!conversationId) return null;
    return conversations.find((c) => c.id === conversationId) ?? null;
  }, [conversationId, conversations]);

  /** Resolves job from `conversations.id` in DB — inbox row may not match URL conversation id */

  const [mobileView, setMobileView] = useState<"contacts" | "chat">(() =>
    shouldOpenMobileChatPane() ? "chat" : "contacts",
  );
  /** When URL has ?conversation= but list has not loaded that row yet (e.g. new direct chat). */
  const [directChatHeader, setDirectChatHeader] = useState<{
    otherUserId: string;
    other_user_profile: {
      full_name: string | null;
      photo_url: string | null;
      city?: string | null;
      is_verified?: boolean | null;
      is_admin?: boolean | null;
    };
  } | null>(null);

  const activeChatOtherUserId = useMemo(() => {
    if (!conversationId) return null;
    return (
      activeConversationForChat?.other_user_id ??
      directChatHeader?.otherUserId ??
      null
    );
  }, [conversationId, activeConversationForChat, directChatHeader]);

  const chatAvatarStatus = useChatHeaderAvatarStatus(activeChatOtherUserId);

  // Keep mobile pane in sync with URL (useLayoutEffect avoids one frame with chat hidden).
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    if (isTablet) return;
    if (conversationId) {
      setInboxTab("messages");
      setMobileView("chat");
    } else {
      setMobileView("contacts");
    }
  }, [conversationId, isTablet]);

  useEffect(() => {
    if (!conversationId || !user) {
      setDirectChatHeader(null);
      return;
    }
    if (conversations.some((c) => c.id === conversationId)) {
      setDirectChatHeader(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: convo } = await supabase
        .from("conversations")
        .select("client_id, freelancer_id")
        .eq("id", conversationId)
        .single();
      if (!convo || cancelled) return;
      const otherId =
        convo.client_id === user.id ? convo.freelancer_id : convo.client_id;
      const { data: p } = await supabase
        .from("profiles")
        .select("id, full_name, photo_url, city, is_verified, is_admin")
        .eq("id", otherId)
        .single();
      if (!cancelled) {
        setDirectChatHeader({
          otherUserId: otherId,
          other_user_profile: maskAdminProfile({
            id: otherId,
            full_name: p?.full_name ?? null,
            photo_url: p?.photo_url ?? null,
            city: p?.city ?? null,
            is_verified: p?.is_verified ?? null,
            is_admin: p?.is_admin ?? null,
          }),
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId, user, conversations]);

  useEffect(() => {
    if (!user?.id || !profile) {
      setActivityAlerts([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const rows = await fetchInboxActivityAlerts(user, profile, {
          includeUnreadMessageAlerts: false,
        });
        if (!cancelled) setActivityAlerts(rows);
      } catch (e) {
        console.error("[MessagesPage] activity", e);
        if (!cancelled) setActivityAlerts([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, profile]);

  useEffect(() => {
    if (!user?.id || !profile) return;

    const channel = supabase
      .channel(`messages-inbox-unhide-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        async (payload) => {
          const newMsg = payload.new as { conversation_id: string; sender_id: string };
          const { data: convoData } = await supabase
            .from("conversations")
            .select("client_id, freelancer_id")
            .eq("id", newMsg.conversation_id)
            .maybeSingle();

          if (!convoData) return;
          const otherUserId =
            convoData.client_id === user.id
              ? convoData.freelancer_id
              : convoData.client_id;

          if (newMsg.sender_id === otherUserId) {
            setHiddenChatUserIds((prev) => {
              if (!prev.has(otherUserId)) return prev;
              const next = new Set(prev);
              next.delete(otherUserId);
              persistHiddenChatUserIds(user.id, next);
              return next;
            });
          }
        },
      )
      .subscribe();

    let activityCh: ReturnType<typeof supabase.channel> | null = null;
    const onActivityChange = () => {
      void inboxQuery.refetch();
    };

    if (profile.role === "freelancer") {
      activityCh = supabase
        .channel(`inbox-activity-${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "job_candidate_notifications",
            filter: `freelancer_id=eq.${user.id}`,
          },
          onActivityChange,
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "job_requests",
            filter: `selected_freelancer_id=eq.${user.id}`,
          },
          onActivityChange,
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "job_confirmations",
            filter: `freelancer_id=eq.${user.id}`,
          },
          onActivityChange,
        );
      activityCh.subscribe();
    } else if (profile.role === "client") {
      activityCh = supabase
        .channel(`inbox-activity-${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "job_requests",
            filter: `client_id=eq.${user.id}`,
          },
          onActivityChange,
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "job_confirmations",
          },
          onActivityChange,
        );
      activityCh.subscribe();
    }

    return () => {
      void supabase.removeChannel(channel);
      if (activityCh) void supabase.removeChannel(activityCh);
    };
  }, [user?.id, profile, inboxQuery]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") {
        if (user?.id) {
          setDismissedActivityIds(loadDismissedActivityIds(user.id));
        }
        void inboxQuery.refetch();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [user?.id, inboxQuery]);

  function formatTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return t("messagesPage.justNow");
    if (minutes < 60) return t("messagesPage.minutesAgo", { count: minutes });
    if (hours < 24) return t("messagesPage.hoursAgo", { count: hours });
    if (days < 7) return t("messagesPage.daysAgo", { count: days });
    // Compact so inbox timestamps fit on narrow screens (avoid full locale string clipping)
    return date.toLocaleDateString(i18n.language, {
      month: "short",
      day: "numeric",
      ...(date.getFullYear() !== now.getFullYear()
        ? { year: "2-digit" as const }
        : {}),
    });
  }

  // Handle selecting a conversation
  const prefetchConversationThread = useCallback(
    (convoId: string, otherUserId?: string) => {
      if (!user?.id) return;
      void prefetchChatThread(queryClient, convoId, user.id, otherUserId);
      const row = conversations.find((item) => item.id === convoId);
      prefetchChatLinkPreviews([row?.last_message?.body]);
    },
    [conversations, queryClient, user?.id],
  );

  const handleConversationClick = (convoId: string, otherUserId?: string) => {
    prefetchConversationThread(convoId, otherUserId);
    setSearchParams({ conversation: convoId }, { replace: isTablet });
    // On mobile, switch to chat view
    if (!isTablet) {
      setMobileView("chat");
    }
  };

  function handleBackToContacts() {
    if (isTablet) {
      navigate(
        profile?.role === "freelancer" ? "/freelancer/home" : "/client/home",
      );
      return;
    }
    setSearchParams({});
    setMobileView("contacts");
  }

  function hideChatForUser(otherUserId: string) {
    if (!user?.id) return;
    const active = conversations.find((c) => c.id === conversationId);
    if (active?.other_user_id === otherUserId) {
      handleBackToContacts();
    }
    setHiddenChatUserIds((prev) => {
      if (prev.has(otherUserId)) return prev;
      const next = new Set(prev);
      next.add(otherUserId);
      persistHiddenChatUserIds(user.id, next);
      return next;
    });
  }

  function handleActivityClick(alert: NotificationAlert) {
    setDismissedActivityIds((prev) => {
      if (prev.has(alert.id)) return prev;
      const next = new Set(prev);
      next.add(alert.id);
      if (user?.id) persistDismissedActivityIds(user.id, next);
      return next;
    });

    if (alert.type === "job_request" && user?.id) {
      void supabase
        .from("job_candidate_notifications")
        .update({ status: "closed" })
        .eq("id", alert.id)
        .eq("freelancer_id", user.id);
    }

    navigate(alert.link);
  }

  if (loading) {
    return <MessagesPageSkeleton />;
  }

  // Show contact panel with conversation list and chat inline
  return (
    <div
      data-messages-page=""
      className="flex h-[100dvh] max-h-[100dvh] min-h-0 overflow-hidden bg-white md:h-full md:max-h-full md:bg-[#F4F4F5] dark:bg-black md:dark:bg-[#0c0a09]"
    >
      {/* Contact Panel - Left Sidebar - Always visible on desktop, full page on mobile */}
      <div
        className={cn(
          "relative h-full min-h-0 flex-shrink-0 flex-col overflow-hidden bg-[var(--messages-bg,#ffffff)]",
          isTablet
            ? "flex w-[340px] border-r-0"
            : "w-full",
          !isTablet && mobileView !== "contacts" ? "hidden" : "flex",
        )}
      >
        {/* Messages list or activity / news list — title + tabs scroll with the list on desktop */}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden max-md:min-h-0">
          {mobileView === "contacts" ? (
            <MessagesInboxFloatingHeader
              section={inboxTab}
              onSectionChange={setInboxTab}
              messagesUnread={inboxUnreadTotal}
              notificationsCount={visibleActivityAlerts.length}
              composeOpen={newChatOpen}
              onToggleCompose={() => setNewChatOpen((open) => !open)}
            />
          ) : null}
          <ScrollArea
            className={cn(
              "min-h-0 flex-1 bg-transparent",
              "[&>[data-orientation=vertical]]:hidden",
              "[&_[data-radix-scroll-area-viewport]]:min-w-0",
              "[&_[data-radix-scroll-area-viewport]]:max-w-full",
              "[&_[data-radix-scroll-area-viewport]]:bg-transparent",
              "[&_[data-radix-scroll-area-viewport]]:[scrollbar-width:none]",
              "[&_[data-radix-scroll-area-viewport]]:[-ms-overflow-style:none]",
              "[&_[data-radix-scroll-area-viewport]]:[&::-webkit-scrollbar]:hidden",
              "[&_[data-radix-scroll-area-viewport]]:max-md:pt-0",
              "[&_[data-radix-scroll-area-viewport]]:max-md:pb-[calc(3.125rem+env(safe-area-inset-bottom,0px)+0.75rem)]",
            )}
          >
            {/* Desktop: title + Messages/News tabs scroll with inbox content */}
            <div className="relative z-20 hidden flex-col px-5 pb-3 pt-3 md:flex">
              <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                {profile?.is_admin ? (
                  <button
                    type="button"
                    onClick={() => setAdminMenuOpen(!adminMenuOpen)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-800 transition-colors hover:bg-black/[0.05] dark:text-zinc-100 dark:hover:bg-white/10"
                    aria-label={adminMenuOpen ? "Close menu" : "Open menu"}
                    aria-expanded={adminMenuOpen}
                  >
                    <Menu className="h-6 w-6" strokeWidth={2.15} aria-hidden />
                  </button>
                ) : null}
              <h1 className="truncate text-[28px] font-extrabold leading-tight tracking-tight">
                {t("messagesPage.messages")}
              </h1>
              </div>
              <div ref={adminFilterMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAdminFilterMenuOpen((open) => !open)}
                    className={cn(
                      "inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-colors",
                      contactFilterUnread || contactFilterWaiting || contactFilterFavorites || isManageMode
                        ? "border-orange-500 bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400"
                        : "border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800",
                    )}
                    aria-expanded={adminFilterMenuOpen}
                    aria-haspopup="menu"
                  >
                    {t("messagesPage.filters", { defaultValue: "Filters" })}
                    <ChevronDown className={cn("h-4 w-4 transition-transform", adminFilterMenuOpen && "rotate-180")} />
                  </button>
                  {adminFilterMenuOpen ? (
                    <div
                      role="menu"
                      className="absolute end-0 top-full z-30 mt-2 w-52 overflow-hidden rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      {(
                        [
                          {
                            key: "unread",
                            active: contactFilterUnread,
                            toggle: () => setContactFilterUnread((v) => !v),
                            label: t("messagesPage.unread"),
                            icon: <MessageCircle className="h-4 w-4" />,
                            count: inboxUnreadTotal,
                          },
                          {
                            key: "waiting",
                            active: contactFilterWaiting,
                            toggle: () => setContactFilterWaiting((v) => !v),
                            label: t("messagesPage.waiting"),
                            icon: <Sparkles className="h-4 w-4" />,
                            count: handoffWaitingCount,
                          },
                          {
                            key: "favorites",
                            active: contactFilterFavorites,
                            toggle: () => setContactFilterFavorites((v) => !v),
                            label: t("messagesPage.favorites"),
                            icon: <Bookmark className="h-4 w-4" />,
                            count: 0,
                          },
                          {
                            key: "remove",
                            active: isManageMode,
                            toggle: () => setIsManageMode((v) => !v),
                            label: isManageMode ? t("messagesPage.done") : t("messagesPage.remove"),
                            icon: isManageMode ? <Check className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />,
                            count: 0,
                          },
                        ] as const
                      ).filter((item) => item.key !== "waiting" || profile?.is_admin === true).map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={item.active}
                          onClick={item.toggle}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold",
                            item.active
                              ? "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400"
                              : "text-zinc-800 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-white/5",
                          )}
                        >
                          {item.icon}
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          {item.count > 0 ? (
                            <span className="rounded-full bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-orange-400">
                              {item.count > 99 ? "99+" : item.count}
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
              {profile?.is_admin === true ? null : (
              <div
                className={cn(
                  "flex w-auto gap-0.5 rounded-full p-1 md:min-w-0 md:flex-1 md:gap-0",
                  glassBadgeClass,
                )}
                role="tablist"
                aria-label={t("messagesPage.inboxSections")}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inboxTab === "messages"}
                  aria-label={
                    inboxUnreadTotal > 0
                      ? t("messagesPage.messagesUnread", {
                          count: inboxUnreadTotal,
                        })
                      : t("messagesPage.messages")
                  }
                  onClick={() => setInboxTab("messages")}
                  className={cn(
                    "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors md:min-w-0 md:flex-1 md:gap-2 md:py-2.5 md:text-sm md:font-semibold",
                    inboxTab === "messages"
                      ? "bg-background/75 text-foreground shadow-sm backdrop-blur-sm dark:bg-zinc-800/90 dark:text-white"
                      : "text-muted-foreground hover:bg-white/10 hover:text-foreground dark:hover:bg-white/[0.06]",
                  )}
                >
                  <MessageCircle className="h-5 w-5 shrink-0 md:h-4 md:w-4" aria-hidden />
                  <span className="hidden md:inline">{t("messagesPage.messages")}</span>
                  {inboxUnreadTotal > 0 ? (
                    <span className="absolute -right-0.5 -top-0.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold leading-none text-primary-foreground md:static md:translate-none">
                      {inboxUnreadTotal > 99 ? "99+" : inboxUnreadTotal}
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inboxTab === "news"}
                  aria-label={
                    visibleActivityAlerts.length > 0
                      ? t("messagesPage.newsItems", {
                          count: visibleActivityAlerts.length,
                        })
                      : t("messagesPage.news")
                  }
                  onClick={() => setInboxTab("news")}
                  className={cn(
                    "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors md:min-w-0 md:flex-1 md:gap-2 md:py-2.5 md:text-sm md:font-semibold",
                    inboxTab === "news"
                      ? "bg-background/75 text-foreground shadow-sm backdrop-blur-sm dark:bg-zinc-800/90 dark:text-white"
                      : "text-muted-foreground hover:bg-white/10 hover:text-foreground dark:hover:bg-white/[0.06]",
                  )}
                >
                  <Bell className="h-5 w-5 shrink-0 md:h-4 md:w-4" aria-hidden />
                  <span className="hidden md:inline">{t("messagesPage.news")}</span>
                  {visibleActivityAlerts.length > 0 ? (
                    <span className="absolute -right-0.5 -top-0.5 rounded-full bg-muted-foreground/20 px-1.5 py-0.5 text-[10px] font-bold leading-none text-foreground dark:bg-white/15 md:static md:translate-none">
                      {visibleActivityAlerts.length > 99
                        ? "99+"
                        : visibleActivityAlerts.length}
                    </span>
                  ) : null}
                </button>
              </div>
              )}
            </div>
            {inboxTab === "messages" || profile?.is_admin === true ? (
              chatInboxRows.length === 0 ? (
              <>
              <h1 className="messages-inbox-section-title shrink-0 md:hidden">
                {t("messagesPage.messages")}
              </h1>
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                  <MessageCircle className="h-8 w-8 text-muted-foreground" />
                </div>
                <h3 className="mb-2 text-lg font-semibold text-foreground">
                  {t("messagesPage.emptyTitle")}
                </h3>
                <p className="mb-6 max-w-sm text-sm leading-relaxed text-muted-foreground">
                  {t("messagesPage.emptyBody")}
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    className="font-semibold"
                    onClick={() =>
                      navigate(
                        profile?.role === "client"
                          ? "/client/explore"
                          : profile?.role === "freelancer"
                            ? "/freelancer/explore"
                            : "/client/home",
                      )
                    }
                  >
                    {profile?.role === "client"
                      ? t("messagesPage.browseHelpers")
                      : profile?.role === "freelancer"
                        ? t("messagesPage.browseJobs")
                        : t("messagesPage.goHome")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="font-semibold"
                    onClick={() =>
                      navigate(
                        profile?.role === "client"
                          ? "/client/home"
                          : "/freelancer/home",
                      )
                    }
                  >
                    {t("messagesPage.startRequest")}
                  </Button>
                </div>
              </div>
              <InboxSecuredFooter />
              </>
            ) : (
              <>
                <h1 className="messages-inbox-section-title shrink-0 md:hidden">
                  {t("messagesPage.messages")}
                </h1>
                <div className="relative shrink-0 md:px-4 md:pb-3 md:pt-3">
                  <div className="messages-inbox-search">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden
                      />
                      <input
                        type="search"
                        placeholder={t("messagesPage.search")}
                        autoComplete="off"
                        value={contactSearchQuery}
                        onChange={(e) => setContactSearchQuery(e.target.value)}
                        className="h-full w-full border-0 bg-transparent pl-8 pr-10 text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-0 md:text-sm"
                      />
                      {contactSearchQuery.trim() ? (
                        <button
                          type="button"
                          onClick={() => setContactSearchQuery("")}
                          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                          aria-label={t("messagesPage.clearSearch")}
                        >
                          <X className="h-4 w-4" aria-hidden />
                        </button>
                      ) : null}
                  </div>
                  <div className="-mx-4 mt-2.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:hidden">
                    <div className="flex w-max min-w-full gap-2">
                      <button
                        type="button"
                        aria-pressed={contactFilterUnread}
                        onClick={() => setContactFilterUnread((v) => !v)}
                        className={contactFilterChipClass(contactFilterUnread)}
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>{t("messagesPage.unread")}</span>
                        {inboxUnreadTotal > 0 ? (
                          <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none text-primary dark:bg-primary/25">
                            {inboxUnreadTotal > 99 ? "99+" : inboxUnreadTotal}
                          </span>
                        ) : null}
                      </button>
                      {profile?.is_admin === true ? (
                        <button
                          type="button"
                          aria-pressed={contactFilterWaiting}
                          aria-label={t("messagesPage.waitingCount", {
                            count: handoffWaitingCount,
                          })}
                          onClick={() => setContactFilterWaiting((v) => !v)}
                          className={contactFilterChipClass(contactFilterWaiting)}
                        >
                          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
                          <span>{t("messagesPage.waiting")}</span>
                          <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none text-primary dark:bg-primary/25">
                            {handoffWaitingCount > 99 ? "99+" : handoffWaitingCount}
                          </span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        aria-pressed={contactFilterFavorites}
                        onClick={() => setContactFilterFavorites((v) => !v)}
                        className={contactFilterChipClass(contactFilterFavorites)}
                      >
                        <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>{t("messagesPage.favorites")}</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={isManageMode}
                        onClick={() => setIsManageMode((v) => !v)}
                        className={cn(
                          contactFilterChipClass(isManageMode),
                          isManageMode &&
                            "border-red-200 bg-red-50 text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-400",
                        )}
                      >
                        {isManageMode ? (
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        )}
                        <span>{isManageMode ? t("messagesPage.done") : t("messagesPage.remove")}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {filteredChatInboxRows.length === 0 ? (
                  <div className="flex flex-col items-center px-6 py-10 text-center">
                    <p className="text-sm font-semibold text-foreground">
                      {t("messagesPage.noMatchTitle")}
                    </p>
                    <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                      {t("messagesPage.noMatchBody")}
                    </p>
                    {hasContactListFilters ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-4 font-semibold"
                        onClick={() => {
                          setContactSearchQuery("");
                          setContactFilterUnread(false);
                          setContactFilterWaiting(false);
                          setContactFilterFavorites(false);
                        }}
                      >
                        {t("messagesPage.clearFilters")}
                      </Button>
                    ) : null}
                  </div>
                ) : (
              <div className="w-full min-w-0 max-w-full overflow-x-hidden">
                {filteredChatInboxRows.map((row) => {
                  const convo = row.conversation;
                  const initials =
                    convo.other_user_profile?.full_name
                      ?.split(" ")
                      .map((n) => n[0])
                      .join("")
                      .toUpperCase() || "?";

                  const waitingConversationId = convo.other_user_id
                    ? handoffWaiting.conversationByUserId.get(convo.other_user_id)
                    : undefined;
                  const isActive =
                    conversationId === convo.id ||
                    (waitingConversationId != null &&
                      conversationId === waitingConversationId);
                  return (
                    <div
                      key={row.key}
                      className={cn(
                        "messages-conversation-row border border-transparent",
                        isActive &&
                          (isTablet
                            ? "border-transparent bg-black/[0.06] dark:bg-[#27272a]"
                            : "border-orange-200/80 bg-orange-50/90 dark:border-transparent dark:bg-[#27272a]"),
                        convo.unread_count > 0 && !isActive && "is-unread",
                      )}
                      onClick={() =>
                        handleConversationClick(
                          contactFilterWaiting && waitingConversationId
                            ? waitingConversationId
                            : convo.id,
                          convo.other_user_id,
                        )
                      }
                      onTouchStart={() =>
                        prefetchConversationThread(
                          convo.id,
                          convo.other_user_id,
                        )
                      }
                      onMouseEnter={() =>
                        prefetchConversationThread(
                          convo.id,
                          convo.other_user_id,
                        )
                      }
                    >
                      <div className="relative shrink-0">
                        <Avatar
                          className={cn(
                            "flex-shrink-0",
                            isTablet ? "h-[50px] w-[50px]" : "h-[62px] w-[62px]",
                            convo.other_user_profile?.is_admin &&
                              "bg-white ring-1 ring-slate-200",
                          )}
                        >
                          <AvatarImage
                            src={
                              convo.other_user_profile?.photo_url ||
                              undefined
                            }
                            className={cn(
                              convo.other_user_profile?.is_admin &&
                                "!object-cover !object-center scale-100",
                            )}
                          />
                          <AvatarFallback className={cn("text-lg font-bold", inboxAvatarFallbackClass(convo.other_user_id))}>
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                        {convo.other_user_profile?.is_admin !== true ? (
                        <span
                          className={cn(
                            "absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-[2.5px] border-white shadow-sm dark:border-zinc-900",
                            convo.other_user_profile?.presence_status === "online"
                              ? "bg-emerald-500"
                              : "bg-orange-500",
                          )}
                          aria-label={
                            convo.other_user_profile?.presence_status === "online"
                              ? "Online"
                              : "Busy"
                          }
                        />
                        ) : null}
                      </div>
                      <div className="relative min-w-0 flex-1">
                        <div className="min-w-0 max-w-full">
                          <p
                            className={cn(
                              "flex min-w-0 items-center gap-x-1.5 text-[17px] font-bold leading-snug text-foreground md:text-base",
                              convo.unread_count > 0 && "text-foreground",
                            )}
                          >
                            <span className="min-w-0 truncate">
                              {convo.other_user_profile?.full_name ||
                                t("messagesPage.user")}
                            </span>
                            {convo.other_user_profile?.is_verified ? (
                              <BadgeCheck
                                className="h-[18px] w-[18px] shrink-0 fill-sky-500 text-white dark:fill-sky-400"
                                aria-label={t("messagesPage.verified")}
                              />
                            ) : null}
                          </p>
                          {convo.last_message && (
                            <p
                              className={cn(
                                "mt-1 truncate text-[14px] leading-snug text-[var(--messages-text-muted,rgba(15,23,42,0.55))] md:text-sm",
                                convo.unread_count > 0 &&
                                  "font-semibold text-[var(--messages-text,#0f172a)]",
                              )}
                            >
                              {convo.last_message.sender_id === user?.id
                                ? t("messagesPage.youPrefix")
                                : ""}
                              {convo.last_message.attachment_type === "deleted"
                                ? t("messagesPage.messageDeleted", {
                                    defaultValue: "This message was deleted",
                                  })
                                : convo.last_message.attachment_type
                                ? convo.last_message.attachment_type ===
                                  "image"
                                  ? t("messagesPage.photo")
                                  : convo.last_message.attachment_name ||
                                    t("messagesPage.file")
                                : (() => {
                                    const raw =
                                      chatContactPreview(
                                        convo.last_message.body,
                                      ) ?? convo.last_message.body;
                                    if (profile?.is_admin !== true && raw) {
                                      const notice = memberModerationNotice(
                                        messageBodyForDisplay(raw),
                                      );
                                      if (notice) return `${notice.title}. ${notice.body}`;
                                    }
                                    return trimPreviewNoise(raw);
                                  })()}
                            </p>
                          )}
                        </div>
                        {isManageMode && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (convo.other_user_id) {
                                hideChatForUser(convo.other_user_id);
                              }
                            }}
                            className="absolute right-0 top-1/2 z-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-red-500 text-white shadow-md transition-colors hover:bg-red-600"
                            aria-label={t("messagesPage.removeConversation")}
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end justify-center gap-1 self-center">
                        {convo.last_message ? (
                          <span
                            className={cn(
                              "whitespace-nowrap text-right text-sm font-medium tabular-nums text-muted-foreground",
                              convo.unread_count > 0 &&
                                "font-semibold text-orange-600 dark:text-orange-400",
                            )}
                          >
                            {formatTime(convo.last_message.created_at)}
                          </span>
                        ) : null}
                        {convo.unread_count > 0 ? (
                          <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-orange-600 px-1.5 text-[11px] font-bold leading-none text-white">
                            {convo.unread_count > 9 ? "9+" : convo.unread_count}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    );
                  })}
              </div>
                )}
                <InboxSecuredFooter />
              </>
            )
          ) : activityInboxRows.length === 0 ? (
              <>
              <h1 className="messages-inbox-section-title shrink-0 md:hidden">
                {t("messagesPage.notifications")}
              </h1>
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                  <Bell className="h-8 w-8 text-muted-foreground" />
                </div>
                <h3 className="mb-2 text-lg font-semibold text-foreground">
                  {t("messagesPage.newsEmptyTitle")}
                </h3>
                <p className="mb-6 max-w-sm text-sm leading-relaxed text-muted-foreground">
                  {t("messagesPage.newsEmptyBody")}
                </p>
              </div>
              <InboxSecuredFooter />
              </>
            ) : (
              <>
              <h1 className="messages-inbox-section-title shrink-0 md:hidden">
                {t("messagesPage.notifications")}
              </h1>
              <div className="w-full min-w-0 max-w-full space-y-0.5 overflow-x-hidden">
                {activityInboxRows.map((row) => {
                  const a = row.alert;
                  const kind = t(`messagesPage.kinds.${a.type}`, {
                    defaultValue: inboxActivityKindLabel(a.type),
                  });
                  const ActivityIcon =
                    a.type === "message"
                      ? MessageSquare
                      : a.type === "job_request"
                        ? Bell
                        : Briefcase;
                  return (
                    <div
                      key={row.key}
                      role="button"
                      tabIndex={0}
                      className="cursor-pointer px-4 py-3 pr-[max(1rem,env(safe-area-inset-right,0px))] text-left transition-colors hover:bg-muted/30 dark:hover:bg-zinc-900/50 w-full"
                      onClick={() => handleActivityClick(a)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleActivityClick(a);
                        }
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative shrink-0">
                          {a.sender_photo ? (
                            <Avatar className="h-12 w-12 flex-shrink-0">
                              <AvatarImage src={a.sender_photo} />
                              <AvatarFallback className="bg-primary/10 text-primary text-sm font-bold">
                                {a.title.charAt(0)}
                              </AvatarFallback>
                            </Avatar>
                          ) : (
                            <div
                              className={cn(
                                "h-12 w-12 rounded-full flex items-center justify-center",
                                a.type === "job_request" &&
                                  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
                                a.type === "confirmation" &&
                                  "bg-sky-500/15 text-sky-700 dark:text-sky-400",
                                a.type === "job_update" &&
                                  "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                                a.type === "message" &&
                                  "bg-blue-500/15 text-blue-700 dark:text-blue-400",
                              )}
                            >
                              <ActivityIcon className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="relative min-w-0 flex-1">
                          {a.created_at && (
                            <span className="pointer-events-none absolute right-0 top-0 z-[1] max-w-[6rem] whitespace-nowrap text-right text-[12px] font-semibold tabular-nums text-muted-foreground/80">
                              {formatTime(a.created_at)}
                            </span>
                          )}
                          <div className="min-w-0 max-w-full pr-24">
                            <p className="mb-0.5 truncate text-[12px] font-medium text-muted-foreground">
                              {kind}
                            </p>
                            <p className="truncate text-[17px] font-semibold text-foreground">
                              {a.title}
                            </p>
                            {a.description && (
                              <p className="mt-0.5 truncate text-[14px] text-muted-foreground">
                                {a.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <InboxSecuredFooter />
              </>
            )}
          </ScrollArea>

        </div>
      </div>

      {/* Chat Area - Right Side */}
      <div
        className={cn(
          "min-h-0 flex-1 flex-col overflow-hidden bg-white dark:bg-zinc-950",
          "md:my-3 md:me-3 md:rounded-[1.75rem] md:shadow-[0_10px_30px_-18px_rgba(24,24,27,0.35)]",
          isTablet || mobileView === "chat" ? "flex" : "hidden",
        )}
      >
        {conversationId ? (
          (() => {
            const selectedConvo = activeConversationForChat;
            const otherUserId =
              selectedConvo?.other_user_id ?? directChatHeader?.otherUserId;
            const otherUserProfile =
              selectedConvo?.other_user_profile ??
              directChatHeader?.other_user_profile;
            const otherInitials =
              otherUserProfile?.full_name
                ?.split(" ")
                .map((n) => n[0])
                .join("")
                .toUpperCase() || "?";

            return (
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden chat-screen">
                <ChatSimpleHeader
                  userId={otherUserId}
                  displayName={otherUserProfile?.full_name || t("messagesPage.user")}
                  initials={otherInitials}
                  photoUrl={otherUserProfile?.photo_url}
                  isVerified={Boolean(otherUserProfile?.is_verified)}
                  isLive24h={
                    otherUserProfile?.is_admin === true
                      ? false
                      : chatAvatarStatus.isLive24h
                  }
                  hasPostedRequest={
                    otherUserProfile?.is_admin === true
                      ? false
                      : chatAvatarStatus.hasPostedRequest
                  }
                  isAdmin={otherUserProfile?.is_admin === true}
                  preview={
                    otherUserProfile
                      ? {
                          full_name: otherUserProfile.full_name,
                          photo_url: otherUserProfile.photo_url,
                          city: otherUserProfile.city ?? null,
                        }
                      : null
                  }
                  showBackButton={!isTablet}
                  onBack={handleBackToContacts}
                  trailing={
                    profile?.is_admin === true &&
                    otherUserProfile?.is_admin !== true ? (
                      <SupportAiToggle conversationId={conversationId} />
                    ) : null
                  }
                  className={cn(
                    "inset-x-0 top-0 z-40",
                    isTablet ? "absolute" : "fixed",
                  )}
                />

                <div className="relative min-h-0 flex-1 overflow-hidden">
                  <div className="messages-chat-container h-full min-h-0 bg-white dark:bg-transparent">
                    <ChatPage
                      key={conversationId || "none"}
                      conversationId={conversationId}
                      hideBackButton={true}
                      otherUserId={otherUserId}
                      chatPaneVisible={
                        mobileView === "chat" || isTablet
                      }
                    />
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          <div className="hidden flex-1 items-center justify-center bg-transparent md:flex">
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-muted mx-auto mb-4 flex items-center justify-center">
                <MessageCircle className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="font-semibold text-lg mb-2">{t("messagesPage.selectChat")}</h3>
              <p className="text-sm text-muted-foreground">
                {t("messagesPage.selectChatHint")}
              </p>
            </div>
          </div>
        )}
      </div>

      <Dialog open={newChatOpen} onOpenChange={setNewChatOpen}>
        <DialogContent
          overlayClassName="max-md:bg-black/45"
          className={cn(
            "flex w-full flex-col gap-0 overflow-hidden border-0 p-0 shadow-2xl",
            mobileTallBottomSheetDialogClass,
            mobileBottomSheetSlideAnimationClass,
            "md:max-h-[min(88dvh,640px)] md:max-w-md md:rounded-2xl md:p-6",
          )}
        >
          <DialogTitle className="sr-only">{t("messagesPage.newChatTitle")}</DialogTitle>

          <div className="flex shrink-0 justify-center pt-3 pb-1 md:hidden">
            <div
              className="h-1 w-10 rounded-full bg-muted-foreground/35"
              aria-hidden
            />
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/40 px-5 py-3.5 md:border-0 md:px-0 md:pb-2 md:pt-0">
            <h2 className="text-lg font-semibold tracking-tight text-foreground md:text-base">
              {t("messagesPage.newChat")}
            </h2>
            <DialogClose asChild>
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                aria-label={t("common.close")}
              >
                <X className="h-5 w-5" />
              </button>
            </DialogClose>
          </div>

          <div className="flex min-h-0 flex-1 flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] pt-1 md:px-0 md:pb-0 md:pt-0">
            <div className="relative shrink-0">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="search"
                placeholder={t("messagesPage.searchByName")}
                autoComplete="off"
                className="h-12 w-full rounded-2xl border border-border/50 bg-muted/30 pl-10 pr-4 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 md:h-11 md:text-sm"
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
              />
            </div>

            <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] md:max-h-60">
              {userSearchQuery.trim() && userSearchResults.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {t("messagesPage.noUsersFound")}
                </p>
              ) : null}
              <div className="space-y-1">
                {userSearchResults.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted/70"
                    onClick={() => void handleCreateChat(u.id)}
                  >
                    <Avatar className="h-11 w-11 shrink-0">
                      <AvatarImage src={u.photo_url || ""} />
                      <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
                        {u.full_name?.[0] || "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold text-foreground">
                        {u.full_name || t("messagesPage.user")}
                      </p>
                      {u.role ? (
                        <p className="truncate text-sm capitalize text-muted-foreground">
                          {u.role}
                        </p>
                      ) : null}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
