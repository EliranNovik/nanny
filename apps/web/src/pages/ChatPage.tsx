import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import type { ReactNode, TouchEvent } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Send,
  Loader2,
  Clock,
  MapPin,
  Baby,
  FileText,
  Star,
  Repeat,
  ArrowUpCircle,
  ArrowDownCircle,
  Package,
  Home,
  AlignLeft,
  Sparkles,
  UtensilsCrossed,
  Truck,
  Briefcase,
  Hourglass,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  REQUEST_HELP_HIDDEN_DETAIL_KEYS,
  requestHelpSuggestionChips,
  requestHelpSuggestionTitle,
} from "@/lib/requestHelpSuggestionDisplay";
import { postServiceCategoryLabel } from "@/lib/serviceCategories";
import { glassBadgeClass, glassIconButtonClass } from "@/lib/glassBadge";
import { useToast } from "@/components/ui/toast";
import { WhatsAppIcon, TelegramIcon } from "@/components/BrandIcons";
import { SimpleCalendar } from "@/components/SimpleCalendar";
import { ImageModal } from "@/components/ImageModal";
import { Badge } from "@/components/ui/badge";
import { ExpiryCountdown } from "@/components/ExpiryCountdown";
import { useQueryClient } from "@tanstack/react-query";
import { useMessagesRealtime, usePaymentsRealtime } from "@/hooks/useMessagesRealtime";
import {
  patchChatThreadMessages,
  useChatThread,
  type ChatThreadPayload,
} from "@/hooks/data/useChatThread";
import {
  fetchOlderChatMessages,
} from "@/hooks/data/chatThreadApi";
import { useMessagesInbox } from "@/hooks/data/useMessagesInbox";
import { queryKeys } from "@/hooks/data/keys";
import { readThreadCache, writeThreadCache } from "@/lib/messagesCache";
import { useJobRequestsRealtime } from "@/hooks/useJobRequestsRealtime";
import {
  isServiceCategoryId,
  serviceCategoryLabel,
} from "@/lib/serviceCategories";
import { HeaderBackChevron } from "@/components/HeaderBackChevron";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { ChatFloatingProfileHeader } from "@/components/messages/ChatFloatingProfileHeader";
import { useChatHeaderAvatarStatus } from "@/hooks/useChatHeaderAvatarStatus";
import {
  ChatParticipantProfilePeek,
  type ChatParticipantProfile,
} from "@/components/messages/ChatParticipantProfilePeek";
import { getTelegramLink, getWhatsAppLink } from "@/lib/socialContactLinks";
import { ChatLinkPreviewCards } from "@/components/chat/ChatLinkPreviewCards";
import { ChatMessageMedia } from "@/components/chat/ChatMessageMedia";
import { warmChatImages } from "@/lib/chatMediaCache";
import { ChatVoiceMessage } from "@/components/chat/ChatVoiceMessage";
import { ChatDocumentPreview } from "@/components/chat/ChatDocumentPreview";
import { ChatSharedContactCard } from "@/components/chat/ChatSharedContactCard";
import { ChatDateSeparator } from "@/components/chat/ChatDateSeparator";
import {
  ChatBubbleMeta,
  getChatReadReceiptStatus,
} from "@/components/chat/ChatBubbleMeta";
import {
  AiSentAvatar,
  isAiSentBody,
  messageBodyForDisplay,
} from "@/components/chat/AiSentAvatar";
import { memberModerationNotice } from "@/lib/moderationChatCopy";
import { ChatLocationMap } from "@/components/chat/ChatLocationMap";
import { ChatTypingIndicator } from "@/components/chat/ChatTypingIndicator";
import { useChatTyping } from "@/hooks/useChatTyping";
import {
  chatAreaBgClass,
  chatChromeBarClass,
  chatBubbleBodyTextCn,
  chatBubbleInnerMetaWrapCn,
  chatBubbleLinkCn,
  chatSentBubbleLinkCn,
  chatMessageColumnCn,
  chatMediaMessageColumnCn,
  chatReceivedBubbleCn,
  chatReceivedMessageTextCn,
  chatSentBubbleCn,
  chatSystemLinkCn,
} from "@/lib/chatTheme";
import { MatchContextBanner } from "@/components/messages/MatchContextBanner";
import { ChatJobContextStrip } from "@/components/messages/ChatJobContextStrip";
import {
  isLikelySystemMessage,
  jobCategoryLabel,
  type JobSummaryRow,
} from "@/lib/chatJobContext";
import { getLiveJobBannerFromRow } from "@/lib/liveJobConversationBanner";
import { parseMatchIntroBody } from "@/lib/matchIntroMessage";
import { trackEvent } from "@/lib/analytics";
import { consumePendingChatOpen } from "@/lib/sessionConversionAnalytics";
import { bidirectionalTextProps } from "@/lib/textDirection";
import { TranslatableChatMessage } from "@/components/translate/TranslateTextControl";
import {
  extractChatUrlsFromText,
  linkifyMessageBody,
  previewHrefOmitSet,
} from "@/lib/linkifyMessageBody";
import { prefetchChatLinkPreviews } from "@/lib/chatLinkPreviewApi";
import {
  chatContactPreview,
  formatChatContactMessage,
  parseChatContactMessage,
} from "@/lib/chatSharePayloads";
import { parseChatLocation } from "@/lib/chatLocationMessage";

interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  created_at: string;
  read_at: string | null;
  read_by: string | null;
  attachment_url?: string | null;
  attachment_type?: string | null;
  attachment_name?: string | null;
  attachment_size?: number | null;
  reply_to_id?: string | null;
  reply_preview?: string | null;
  edited_at?: string | null;
  is_deleted?: boolean;
  deleted_at?: string | null;
  is_forwarded?: boolean;
}

type MessageReaction = {
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
};

function chatBodyWithoutPreviewUrls(body: string, urls: readonly string[]): string {
  let text = body;
  for (const href of urls) {
    const noScheme = href.replace(/^https?:\/\//i, "");
    text = text.split(href).join(" ");
    if (noScheme && noScheme !== href) text = text.split(noScheme).join(" ");
  }
  return text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function CollapsibleChatMessage({
  text,
  textClassName,
  content,
  meta,
}: {
  text: string;
  textClassName: string;
  content: ReactNode;
  meta: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > 360 || text.split("\n").length > 7;

  return (
    <div className="min-w-0 max-w-full">
      <p
        {...bidirectionalTextProps(
          text,
          cn(
            textClassName,
            isLong && !expanded && "max-h-36 overflow-hidden",
          ),
        )}
      >
        {content}
      </p>
      {isLong ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="mt-1 block text-[13px] font-bold leading-5 text-sky-500 underline decoration-sky-500/70 underline-offset-2 hover:text-sky-600 dark:text-sky-400 dark:decoration-sky-400/70 dark:hover:text-sky-300"
        >
          {expanded ? "See less" : "See more"}
        </button>
      ) : null}
      <div className="flex justify-end">{meta}</div>
    </div>
  );
}

interface Conversation {
  id: string;
  job_id: string | null;
  client_id: string;
  freelancer_id: string;
  created_at: string;
}

interface Profile {
  id: string;
  full_name: string | null;
  photo_url: string | null;
  city: string | null;
  phone: string | null;
  whatsapp_number_e164?: string | null;
  telegram_username?: string | null;
  share_whatsapp?: boolean;
  share_telegram?: boolean;
  bio?: string | null;
  role?: "client" | "freelancer";
  rating_avg?: number;
  rating_count?: number;
  categories?: string[];
  is_verified?: boolean | null;
  app_locale?: "en" | "he" | "ru" | "fr" | null;
  is_admin?: boolean | null;
}

interface Job {
  id: string;
  client_id: string;
  selected_freelancer_id: string | null;
  status: string;
  stage: string | null;
  care_type: string;
  children_count: number;
  children_age_group: string;
  location_city: string;
  start_at: string | null;
  created_at: string;
  schedule_confirmed?: boolean;
  offered_hourly_rate?: number | null;
  price_offer_status?: string | null;
  service_type?: string | null;
  service_details?: any | null;
  time_duration?: string | null;
  care_frequency?: string | null;
  community_post_id?: string | null;
  community_post_expires_at?: string | null;
  notes?: string | null;
}

type CommunityPostCardState =
  | { status: "loading"; postId: string }
  | {
      status: "ready";
      postId: string;
      title: string;
      blurb: string;
      coverUrl: string | null;
      expiresAt: string | null;
      categoryLabel: string | null;
    };

interface ReportConversation {
  id: string;
  client: Profile;
  lastMessage?: Message;
  unreadCount: number;
}

interface ChatPageProps {
  conversationId?: string;
  hideBackButton?: boolean;
  otherUserId?: string; // When provided, fetch messages from all conversations with this user
  /** When embedded in Messages, false while the mobile chat column is `display:none`. */
  chatPaneVisible?: boolean;
}

function mergeThreadMessages(
  prev: Message[],
  incoming: Message[],
  preserveOlder: boolean,
): Message[] {
  if (!preserveOlder || prev.length === 0) return incoming;
  if (incoming.length === 0) return prev;

  const incomingIds = new Set(incoming.map((m) => m.id));
  const oldestIncomingAt = incoming[0]?.created_at;
  if (!oldestIncomingAt) return incoming;

  const older = prev.filter(
    (m) => m.created_at < oldestIncomingAt && !incomingIds.has(m.id),
  );
  if (older.length === 0) return incoming;

  const merged = [...older, ...incoming];
  const seen = new Set<string>();
  return merged.filter((m) => {
    if (seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  });
}

/** Keeps optimistic rows that the server has not echoed back yet. */
function withPendingSends(prev: Message[], next: Message[]): Message[] {
  const pending = prev.filter((m) => {
    if (!m.id.startsWith("temp-")) return false;
    const sentAt = Date.parse(m.created_at) - 60_000;
    return !next.some(
      (n) =>
        n.sender_id === m.sender_id &&
        (n.body ?? "") === (m.body ?? "") &&
        Date.parse(n.created_at) >= sentAt,
    );
  });
  return pending.length > 0 ? [...next, ...pending] : next;
}

/** Adds a live row once, replacing the matching optimistic bubble if it is ours. */
function upsertLiveMessage(prev: Message[], incoming: Message): Message[] {
  if (prev.some((m) => m.id === incoming.id)) {
    return prev.filter(
      (m) =>
        !(
          m.id.startsWith("temp-") &&
          m.sender_id === incoming.sender_id &&
          (m.body ?? "") === (incoming.body ?? "")
        ),
    );
  }
  const tempIndex = prev.findIndex(
    (m) =>
      m.id.startsWith("temp-") &&
      m.sender_id === incoming.sender_id &&
      (m.body ?? "") === (incoming.body ?? ""),
  );
  if (tempIndex >= 0) {
    const next = prev.slice();
    next[tempIndex] = incoming;
    return next;
  }
  return [...prev, incoming];
}

export default function ChatPage({
  conversationId: propConversationId,
  hideBackButton = false,
  otherUserId: propOtherUserId,
  chatPaneVisible = true,
}: ChatPageProps = {}) {
  const { t } = useTranslation();
  const { conversationId: paramConversationId } = useParams<{
    conversationId?: string;
  }>();
  const conversationId = propConversationId || paramConversationId;
  const { user, profile: currentUserProfile } = useAuth();
  const { peerTyping, selfTyping, setTyping, clearPeerTyping } = useChatTyping({
    conversationId,
    userId: user?.id,
    enabled: chatPaneVisible,
  });
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const matchBannerActive = searchParams.get("mma") === "1";
  const matchCatRaw = searchParams.get("mc");
  const matchLocRaw = searchParams.get("ml");
  const matchTimeRaw = searchParams.get("mt");
  const matchCategoryLabel = matchCatRaw
    ? decodeURIComponent(matchCatRaw)
    : "";
  const matchLocationLabel = matchLocRaw
    ? decodeURIComponent(matchLocRaw)
    : "";
  const matchTimeLabel = matchTimeRaw
    ? decodeURIComponent(matchTimeRaw)
    : "";
  const [matchActionBusy, setMatchActionBusy] = useState(false);

  useEffect(() => {
    if (conversationId) consumePendingChatOpen(conversationId);
  }, [conversationId]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const mobileComposerRef = useRef<HTMLTextAreaElement>(null);
  const desktopComposerRef = useRef<HTMLTextAreaElement>(null);

  function focusComposer() {
    requestAnimationFrame(() => {
      const isLg =
        typeof window !== "undefined" &&
        window.matchMedia("(min-width: 1024px)").matches;
      if (isLg) desktopComposerRef.current?.focus();
      else mobileComposerRef.current?.focus();
    });
  }



  function adjustComposerHeight() {
    const maxPx =
      typeof window !== "undefined"
        ? Math.min(window.innerHeight * 0.4, 280)
        : 280;
    const isLg =
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 1024px)").matches;
    const el = isLg ? desktopComposerRef.current : mobileComposerRef.current;
    if (!el) return;
    // Match the 40px action buttons on mobile while empty / single-line.
    const minPx = isLg ? 28 : 20;
    el.style.height = `${minPx}px`;
    el.style.height = "auto";
    const h = Math.max(minPx, Math.min(el.scrollHeight, maxPx));
    el.style.height = `${h}px`;
    el.style.overflowY = el.scrollHeight > maxPx ? "auto" : "hidden";
  }
  const { addToast } = useToast();
  const [showContactPanel, setShowContactPanel] = useState(false);
  const [mobileView, setMobileView] = useState<"steps" | "chat">("steps"); // Default to steps on mobile

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [otherUser, setOtherUser] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");

  useEffect(() => {
    const urls = messages
      .filter(
        (message) =>
          message.attachment_url &&
          (message.attachment_type === "image" ||
            message.attachment_type?.startsWith("image/")),
      )
      .map((message) => message.attachment_url as string);
    warmChatImages(urls);
  }, [messages]);

  useEffect(() => {
    prefetchChatLinkPreviews(messages.map((message) => message.body));
  }, [messages]);

  useEffect(() => {
    setTyping(newMessage.trim().length > 0);
  }, [newMessage, setTyping]);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [actionMessage, setActionMessage] = useState<Message | null>(null);
  const [forwardMessage, setForwardMessage] = useState<Message | null>(null);
  const [forwardConversationIds, setForwardConversationIds] = useState<
    Set<string>
  >(new Set());
  const [forwarding, setForwarding] = useState(false);
  const [shareContactOpen, setShareContactOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState("");
  const [contactSearchResults, setContactSearchResults] = useState<
    Array<{ id: string; full_name: string | null; photo_url: string | null }>
  >([]);
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const forwardInboxQuery = useMessagesInbox(
    user?.id,
    currentUserProfile?.role,
    false,
  );

  useEffect(() => {
    if (!shareContactOpen || contactSearch.trim().length < 2) {
      setContactSearchResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void supabase
        .from("profiles")
        .select("id, full_name, photo_url")
        .ilike("full_name", `%${contactSearch.trim()}%`)
        .or("is_admin.eq.false,is_admin.is.null")
        .neq("id", user?.id ?? "")
        .limit(20)
        .then(({ data }) => {
          if (!cancelled) setContactSearchResults(data ?? []);
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [contactSearch, shareContactOpen, user?.id]);

  const clearMatchUrlParams = useCallback(() => {
    const n = new URLSearchParams(searchParams);
    n.delete("mma");
    n.delete("mc");
    n.delete("ml");
    n.delete("mt");
    setSearchParams(n, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleMatchAccept = useCallback(async () => {
    if (!conversationId || !user?.id) return;
    setMatchActionBusy(true);
    try {
      await supabase.from("messages").insert({
        conversation_id: conversationId,
        sender_id: user.id,
        body: "✓ Match accepted. Let's coordinate!",
      });
      trackEvent("match_accept", {});
      clearMatchUrlParams();
    } catch (e) {
      console.error(e);
    } finally {
      setMatchActionBusy(false);
    }
  }, [conversationId, user?.id, clearMatchUrlParams]);

  const handleMatchDecline = useCallback(async () => {
    if (!conversationId || !user?.id) return;
    setMatchActionBusy(true);
    try {
      await supabase.from("messages").insert({
        conversation_id: conversationId,
        sender_id: user.id,
        body: "Declined this match for now.",
      });
      trackEvent("match_decline", {});
      clearMatchUrlParams();
    } finally {
      setMatchActionBusy(false);
    }
  }, [conversationId, user?.id, clearMatchUrlParams]);

  const queryClient = useQueryClient();
  const threadQuery = useChatThread(conversationId, user?.id, propOtherUserId);
  const threadKey = queryKeys.chatThread(user?.id, conversationId);

  const [realtimeConvoIds, setRealtimeConvoIds] = useState<string[]>(
    conversationId ? [conversationId] : [],
  );
  const [realtimeJobId, setRealtimeJobId] = useState<string | null>(null);

  const loading =
    threadQuery.isPending && !threadQuery.data && messages.length === 0;

  const otherUserIdRef = useRef<string | null>(null);
  const hasLoadedOlderRef = useRef(false);
  const isInitialLoadRef = useRef(true);
  const stickToBottomRef = useRef(true);
  const anchorBottomUntilRef = useRef(0);
  const lastHydratedConversationRef = useRef<string | null>(null);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const refetchThread = threadQuery.refetch;
  const catchUpThread = useCallback(() => {
    if (!conversationId || !user?.id) return;
    void refetchThread();
  }, [conversationId, refetchThread, user?.id]);

  const paneWasVisibleRef = useRef(chatPaneVisible);
  useEffect(() => {
    if (chatPaneVisible && !paneWasVisibleRef.current) catchUpThread();
    paneWasVisibleRef.current = chatPaneVisible;
  }, [catchUpThread, chatPaneVisible]);

  useMessagesRealtime({
    conversationIds: realtimeConvoIds,
    onResubscribed: catchUpThread,
    onMessageChange: async (_payload) => {
      const payload = _payload as any;
      const eventType = payload.eventType ?? payload.event;
      if (eventType === "INSERT") {
        const newMsg = payload.new as Message;
        patchChatThreadMessages(queryClient, threadKey, (prev) =>
          upsertLiveMessage(prev as Message[], newMsg),
        );
        setMessages((prev) => upsertLiveMessage(prev, newMsg));

        if (newMsg.sender_id !== user?.id) {
          clearPeerTyping();
          markMessagesAsRead([newMsg.id]);
        }

        if (
          newMsg.body?.includes("Schedule confirmed") ||
          newMsg.body?.includes("✓ Schedule confirmed")
        ) {
          const jSch = jobRef.current;
          if (currentUserProfile?.role === "client" && jSch) {
            supabase
              .from("job_requests")
              .update({ schedule_confirmed: true, stage: "Schedule" })
              .eq("id", jSch.id)
              .then(({ error }) => {
                if (error)
                  console.error(
                    "Error updating schedule_confirmed:",
                    error,
                  );
              });
          }
        }

        if (newMsg.body?.includes("💰 Price Offer")) {
          const priceMatch = newMsg.body?.match(/Price Offer: \$?(\d+)/);
          if (priceMatch) {
            setPriceOffer(parseInt(priceMatch[1]));
          }
        }

        if (newMsg.body?.includes("💰 Payment Request")) {
          const jReq = jobRef.current;
          if (currentUserProfile?.role === "client" && jReq) {
            const { data: paymentData } = await supabase
              .from("payments")
              .select("*")
              .eq("job_id", jReq.id)
              .eq("status", "pending")
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();

            if (paymentData) {
              setPaymentHourlyRate(paymentData.hourly_rate);
              setPaymentTotal(paymentData.total_amount);
            }
          }
        }

        if (
          newMsg.body?.includes("Payment accepted") ||
          newMsg.body?.includes("✓ Payment accepted") ||
          newMsg.body?.includes("Payment completed") ||
          newMsg.body?.includes("✓ Payment completed")
        ) {
          const jAcc = jobRef.current;
          if (jAcc) {
            const { data: paymentData } = await supabase
              .from("payments")
              .select("*")
              .eq("job_id", jAcc.id)
              .in("status", ["accepted", "paid"])
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();

            if (paymentData) {
              setPaymentTotal(paymentData.total_amount);
            }
          }
        }
      } else if (eventType === "UPDATE") {
        const updatedMsg = payload.new as Message;
        patchChatThreadMessages(queryClient, threadKey, (prev) =>
          prev.map((msg) => (msg.id === updatedMsg.id ? updatedMsg : msg)),
        );
        setMessages((prev) =>
          prev.map((msg) => (msg.id === updatedMsg.id ? updatedMsg : msg)),
        );
      }
    }
  });

  const messageIdsKey = useMemo(
    () =>
      messages
        .map((message) => message.id)
        .filter((id) => !id.startsWith("temp-"))
        .sort()
        .join(","),
    [messages],
  );

  useEffect(() => {
    const messageIds = messageIdsKey ? messageIdsKey.split(",") : [];
    if (messageIds.length === 0) {
      setReactions([]);
      return;
    }

    let cancelled = false;
    void supabase
      .from("message_reactions")
      .select("message_id, user_id, emoji, created_at")
      .in("message_id", messageIds)
      .then(({ data, error }) => {
        if (!cancelled && !error) {
          setReactions((data ?? []) as MessageReaction[]);
        }
      });

    const channel = supabase
      .channel(`message-reactions:${conversationId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reactions" },
        (payload) => {
          const next = (payload.new ?? payload.old) as Partial<MessageReaction>;
          if (!next.message_id || !messageIds.includes(next.message_id)) return;
          setReactions((current) => {
            const withoutRow = current.filter(
              (reaction) =>
                !(
                  reaction.message_id === next.message_id &&
                  reaction.user_id === next.user_id
                ),
            );
            return payload.eventType === "DELETE" || !payload.new
              ? withoutRow
              : [...withoutRow, payload.new as MessageReaction];
          });
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [conversationId, messageIdsKey]);

  usePaymentsRealtime({
    conversationIds: realtimeConvoIds,
    onPaymentChange: async (payload) => {
      const paymentJobId = payload.new.job_id;
      const j = jobRef.current;
      if (j && paymentJobId === j.id) {
        const paymentData = payload.new;
        setPaymentHourlyRate(paymentData.hourly_rate);
        setPaymentTotal(paymentData.total_amount);

        if (
          (payload.eventType ?? payload.event) === "UPDATE" &&
          paymentData.status === "paid" &&
          j.stage !== "Completed"
        ) {
          const { error: jobError } = await supabase
            .from("job_requests")
            .update({ stage: "Completed" })
            .eq("id", j.id);

          if (!jobError) {
            setJob((prev) =>
              prev ? { ...prev, stage: "Completed" } : prev,
            );
          }
        }
      }
    }
  });

  useJobRequestsRealtime({
    jobId: realtimeJobId ?? undefined,
    onJobUpdate: async (payload) => {
      const j = jobRef.current;
      if (
        j &&
        payload.new.id === j.id &&
        (payload.new.stage === "Payment" ||
          payload.new.stage === "Completed")
      ) {
        setJob((prev) =>
          prev ? { ...prev, stage: payload.new.stage as string } : prev,
        );

        const { data: existingPayment } = await supabase
          .from("payments")
          .select("*")
          .eq("job_id", j.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (existingPayment) {
          setPaymentHourlyRate(existingPayment.hourly_rate);
          setPaymentTotal(existingPayment.total_amount);
        }
      }
    }
  });

  useLayoutEffect(() => {
    adjustComposerHeight();
  }, [newMessage]);
  useEffect(() => {
    const onResize = () => adjustComposerHeight();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const [sending, setSending] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedImage, setSelectedImage] = useState<Message | null>(null);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  // Job details state
  const [job, setJob] = useState<Job | null>(null);
  const [communityPostCard, setCommunityPostCard] =
    useState<CommunityPostCardState | null>(null);
  const [priceOffer, setPriceOffer] = useState<number | null>(null);

  // Revise schedule state
  const [showReviseModal, setShowReviseModal] = useState(false);
  const [reviseDate, setReviseDate] = useState<Date | null>(null);
  const [reviseTime, setReviseTime] = useState("");
  const [revisePending, setRevisePending] = useState(false);
  const [freelancerUnavailableTimeSlots, setFreelancerUnavailableTimeSlots] =
    useState<string[]>([]);
  const [scheduledJobs, setScheduledJobs] = useState<Job[]>([]);

  // Revise Price state
  const [showRevisePriceModal, setShowRevisePriceModal] = useState(false);
  const [priceOfferInput, setPriceOfferInput] = useState("");
  const [priceOfferPending, setPriceOfferPending] = useState(false);

  // Payment state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentHoursInput, setPaymentHoursInput] = useState("");
  const [paymentHourlyRateInput, setPaymentHourlyRateInput] = useState("");
  const [paymentHourlyRate, setPaymentHourlyRate] = useState(0);
  const [paymentTotal, setPaymentTotal] = useState(0);
  const [paymentPending, setPaymentPending] = useState(false);
  const [selectedCurrencyId, setSelectedCurrencyId] = useState<string>("");
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [reportConversations, setReportConversations] = useState<
    ReportConversation[]
  >([]);

  /** Latest job for realtime handlers — do NOT put `job` in the main subscription effect deps (causes refetch loops). */
  const jobRef = useRef<Job | null>(null);
  useEffect(() => {
    jobRef.current = job;
  }, [job]);

  const liveJobBanner = useMemo(
    () =>
      job && user?.id && job.client_id
        ? getLiveJobBannerFromRow(
            {
              status: job.status,
              service_type: job.service_type,
              care_type: job.care_type,
              client_id: job.client_id,
              selected_freelancer_id: job.selected_freelancer_id,
            },
            user.id,
          )
        : null,
    [job, user?.id],
  );

  useEffect(() => {
    if (threadQuery.isError && conversationId) {
      navigate("/");
    }
  }, [threadQuery.isError, conversationId, navigate]);

  useLayoutEffect(() => {
    if (!conversationId || !user?.id) {
      setMessages([]);
      setConversation(null);
      setOtherUser(null);
      setJob(null);
      setHasMoreOlder(false);
      hasLoadedOlderRef.current = false;
      otherUserIdRef.current = null;
      lastHydratedConversationRef.current = null;
      return;
    }

    if (lastHydratedConversationRef.current === conversationId) return;

    lastHydratedConversationRef.current = conversationId;
    hasLoadedOlderRef.current = false;
    isInitialLoadRef.current = true;
    stickToBottomRef.current = true;
    userHoldingAwayRef.current = false;
    lastUserScrollDirRef.current = null;
    scrollAnchorRef.current = null;
    anchorBottomUntilRef.current = Date.now() + 4500;

    const cached = readThreadCache<ChatThreadPayload>(user.id, conversationId);
    if (cached) {
      setConversation(cached.conversation as Conversation);
      setOtherUser(cached.otherUser as Profile | null);
      setJob((cached.job as Job | null) ?? null);
      setMessages(cached.messages as Message[]);
      setHasMoreOlder(cached.hasMoreOlder ?? false);
      setRealtimeJobId(cached.conversation.job_id);
      setRealtimeConvoIds(
        cached.realtimeConvoIds.length > 0
          ? cached.realtimeConvoIds
          : [conversationId],
      );
      otherUserIdRef.current = cached.otherUserId;
    } else {
      setMessages([]);
      setConversation(null);
      setOtherUser(null);
      setJob(null);
      setHasMoreOlder(false);
      otherUserIdRef.current = null;
    }
  }, [conversationId, user?.id]);

  useLayoutEffect(() => {
    const payload = threadQuery.data;
    if (!payload || !user?.id || !conversationId) return;

    setConversation(payload.conversation as Conversation);
    setOtherUser(payload.otherUser as Profile | null);
    setJob((payload.job as Job | null) ?? null);
    let nextHasMoreOlder = payload.hasMoreOlder;
    setMessages((prev) => {
      const preserveOlder =
        hasLoadedOlderRef.current ||
        (prev.length > payload.messages.length && prev.length > 0);
      const merged = withPendingSends(
        prev,
        mergeThreadMessages(prev, payload.messages as Message[], preserveOlder),
      );
      if (
        preserveOlder &&
        !hasLoadedOlderRef.current &&
        merged.length > payload.messages.length
      ) {
        nextHasMoreOlder = true;
      }
      writeThreadCache(user.id, conversationId, {
        ...payload,
        messages: merged,
        hasMoreOlder: nextHasMoreOlder,
      });
      return merged;
    });
    if (!hasLoadedOlderRef.current) {
      setHasMoreOlder(nextHasMoreOlder);
    }
    otherUserIdRef.current = payload.otherUserId;
    setRealtimeJobId(payload.conversation.job_id);

    setRealtimeConvoIds((prev) => {
      const next =
        payload.realtimeConvoIds.length > 0
          ? payload.realtimeConvoIds
          : [conversationId];
      if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
      return next;
    });
  }, [threadQuery.data, conversationId, user?.id]);

  useEffect(() => {
    const payload = threadQuery.data;
    if (!payload || !user?.id || !conversationId) return;

    void fetchCurrencies();
    if (currentUserProfile?.is_admin && payload.conversation.job_id === null) {
      void fetchReportConversations();
    }

    const otherId = payload.otherUserId;
    if (payload.conversation.job_id && payload.otherUser?.role === "freelancer") {
      void (async () => {
        const [{ data: unavailableDates }, { data: schedJobs }] =
          await Promise.all([
            supabase
              .from("freelancer_unavailable_dates")
              .select("unavailable_date, start_time, end_time")
              .eq("freelancer_id", otherId),
            supabase
              .from("job_requests")
              .select("*")
              .eq("selected_freelancer_id", otherId)
              .eq("status", "locked"),
          ]);
        if (unavailableDates?.length) {
          const days = Array.from(
            new Set(
              unavailableDates
                .map(
                  (d: { unavailable_date: string | null }) =>
                    d.unavailable_date,
                )
                .filter(Boolean),
            ),
          ) as string[];
          setFreelancerUnavailableTimeSlots(days);
        }
        if (schedJobs) setScheduledJobs(schedJobs);
      })();
    } else if (!payload.conversation.job_id) {
      setFreelancerUnavailableTimeSlots([]);
      setScheduledJobs([]);
    }
  }, [
    threadQuery.data,
    conversationId,
    user?.id,
    currentUserProfile?.is_admin,
  ]);

  async function fetchCurrencies() {
    const { data, error } = await supabase
      .from("currencies")
      .select("*")
      .order("name");
    if (error) {
      console.error("Error fetching currencies:", error);
    } else if (data) {
      setCurrencies(data);
      // Auto-select first currency if none selected
      if (data.length > 0 && !selectedCurrencyId) {
        setSelectedCurrencyId(data[0].id);
      }
    }
  }

  async function fetchReportConversations() {
    if (!user || !currentUserProfile?.is_admin) return;

    try {
      // Fetch all admin report conversations where current user is the admin (freelancer_id)
      const { data: conversations, error: convError } = await supabase
        .from("conversations")
        .select(
          `
          id,
          client_id,
          created_at
        `,
        )
        .eq("freelancer_id", user.id)
        .is("job_id", null)
        .order("created_at", { ascending: false });

      if (convError) {
        console.error("Error fetching report conversations:", convError);
        return;
      }

      // Fetch client profiles and last messages
      const reportsWithDetails = await Promise.all(
        (conversations || []).map(async (conv) => {
          // Get client profile
          const { data: clientProfile } = await supabase
            .from("profiles")
            .select(
              "id, full_name, photo_url, city, phone, whatsapp_number_e164, telegram_username, share_whatsapp, share_telegram",
            )
            .eq("id", conv.client_id)
            .single();

          // Get last message
          const { data: lastMsg } = await supabase
            .from("messages")
            .select(
              "id, conversation_id, sender_id, body, created_at, read_at, read_by",
            )
            .eq("conversation_id", conv.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          // Count unread messages
          const { count } = await supabase
            .from("messages")
            .select("*", { count: "exact", head: true })
            .eq("conversation_id", conv.id)
            .is("read_at", null)
            .neq("sender_id", user.id);

          // Only include conversations with valid client profiles
          if (!clientProfile) {
            return null;
          }

          return {
            id: conv.id,
            client: clientProfile,
            lastMessage: lastMsg || undefined,
            unreadCount: count || 0,
          };
        }),
      );

      // Filter out null values (conversations without client profiles)
      const validReports = reportsWithDetails.filter(
        (r): r is NonNullable<typeof r> => r !== null,
      );
      setReportConversations(validReports);
    } catch (error) {
      console.error("Error fetching report conversations:", error);
    }
  }

  async function markMessagesAsRead(messageIds: string[]) {
    if (!user || markingRead || messageIds.length === 0) return;
    setMarkingRead(true);

    try {
      const { data, error } = await supabase
        .from("messages")
        .update({ read_at: new Date().toISOString(), read_by: user.id })
        .in("id", messageIds)
        .is("read_at", null)
        .select();

      if (error) {
        console.error("[ChatPage] Error marking messages as read:", error);
        setMessages((prev) =>
          prev.map((msg) => {
            if (
              messageIds.includes(msg.id) &&
              msg.sender_id !== user.id &&
              !msg.read_at
            ) {
              return {
                ...msg,
                read_at: new Date().toISOString(),
                read_by: user.id,
              };
            }
            return msg;
          }),
        );
      } else if (data?.length) {
        const byId = new Map(data.map((m) => [m.id, m as Message]));
        setMessages((prev) =>
          prev.map((msg) =>
            byId.has(msg.id) ? (byId.get(msg.id) as Message) : msg,
          ),
        );
      }
    } catch (error) {
      console.error("[ChatPage] Error marking messages as read:", error);
    } finally {
      setMarkingRead(false);
    }
  }

  const pendingSmoothScrollRef = useRef(false);
  const lastAnchoredMessageCountRef = useRef(0);
  const lastSeenNewestIdRef = useRef<string | null>(null);
  const isAnchoringRef = useRef(false);
  const anchorTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** User is reading older messages; don't snap the thread back to the latest one. */
  const userHoldingAwayRef = useRef(false);
  const lastUserScrollDirRef = useRef<"up" | "down" | null>(null);
  const ignoreScrollRef = useRef(false);
  const scrollAnchorRef = useRef<{ id: string; offset: number } | null>(null);
  const chatTouchYRef = useRef(0);

  const shouldStickToBottom = useCallback(() => {
    return stickToBottomRef.current && !userHoldingAwayRef.current;
  }, []);

  const clearAnchorTimers = useCallback(() => {
    for (const id of anchorTimersRef.current) clearTimeout(id);
    anchorTimersRef.current = [];
  }, []);

  const releaseBottomAnchor = useCallback(() => {
    userHoldingAwayRef.current = true;
    stickToBottomRef.current = false;
    anchorBottomUntilRef.current = 0;
    isAnchoringRef.current = false;
    clearAnchorTimers();
  }, [clearAnchorTimers]);

  const updateScrollAnchor = useCallback(() => {
    const root = scrollRef.current;
    if (!root || shouldStickToBottom()) {
      scrollAnchorRef.current = null;
      return;
    }
    const rootTop = root.getBoundingClientRect().top;
    const nodes = root.querySelectorAll<HTMLElement>("[id^='message-']");
    for (const el of nodes) {
      const top = el.getBoundingClientRect().top;
      if (top >= rootTop - 4) {
        scrollAnchorRef.current = { id: el.id, offset: top - rootTop };
        return;
      }
    }
  }, [shouldStickToBottom]);

  const restoreScrollAnchor = useCallback(() => {
    const anchor = scrollAnchorRef.current;
    const root = scrollRef.current;
    if (!anchor || !root || shouldStickToBottom()) return;
    const el = root.querySelector<HTMLElement>(`#${CSS.escape(anchor.id)}`);
    if (!el) return;
    const delta =
      el.getBoundingClientRect().top -
      root.getBoundingClientRect().top -
      anchor.offset;
    if (Math.abs(delta) < 2) return;
    ignoreScrollRef.current = true;
    root.scrollTop += delta;
    ignoreScrollRef.current = false;
  }, [shouldStickToBottom]);

  /** Scroll the thread container to the latest message (not `scrollIntoView` — unreliable on iOS). */
  const scrollToBottom = useCallback((smooth = false): boolean => {
    const root = scrollRef.current;
    if (!root || root.clientHeight <= 0) return false;

    const top = Math.max(0, root.scrollHeight - root.clientHeight);
    ignoreScrollRef.current = true;
    if (smooth) {
      root.scrollTo({ top, behavior: "smooth" });
    } else {
      root.scrollTop = top;
    }
    ignoreScrollRef.current = false;
    return true;
  }, []);

  useEffect(() => {
    if (!shouldStickToBottom()) return;
    if (peerTyping || (selfTyping && currentUserProfile?.is_admin)) {
      scrollToBottom(false);
    }
  }, [currentUserProfile?.is_admin, peerTyping, scrollToBottom, selfTyping, shouldStickToBottom]);

  const runBottomAnchorPass = useCallback(
    (smooth = false, opts?: { force?: boolean }) => {
      if (userHoldingAwayRef.current && !opts?.force) return;
      if (opts?.force) userHoldingAwayRef.current = false;
      clearAnchorTimers();
      isAnchoringRef.current = true;
      stickToBottomRef.current = true;
      if (opts?.force) {
        anchorBottomUntilRef.current = Math.max(
          anchorBottomUntilRef.current,
          Date.now() + 2500,
        );
      }

      const attempt = () => {
        if (userHoldingAwayRef.current && !opts?.force) return;
        if (opts?.force || shouldStickToBottom()) scrollToBottom(smooth);
      };

      attempt();
      requestAnimationFrame(() => {
        attempt();
        requestAnimationFrame(attempt);
      });

      const holdMs = opts?.force ? 900 : hideBackButton ? 750 : 350;
      const delays = opts?.force
        ? [0, 50, 120, 250, 450, 700]
        : hideBackButton
          ? [0, 50, 120, 250, 450, 700]
          : [0, 120, 300];
      for (const ms of delays) {
        anchorTimersRef.current.push(setTimeout(attempt, ms));
      }
      anchorTimersRef.current.push(
        setTimeout(() => {
          isAnchoringRef.current = false;
        }, holdMs),
      );
    },
    [clearAnchorTimers, hideBackButton, scrollToBottom, shouldStickToBottom],
  );

  useEffect(() => {
    isInitialLoadRef.current = true;
    stickToBottomRef.current = true;
    userHoldingAwayRef.current = false;
    lastUserScrollDirRef.current = null;
    scrollAnchorRef.current = null;
    lastAnchoredMessageCountRef.current = 0;
    lastSeenNewestIdRef.current = null;
    anchorBottomUntilRef.current = Date.now() + 4500;
    clearAnchorTimers();
    return () => clearAnchorTimers();
  }, [conversationId, clearAnchorTimers]);

  const loadOlderMessages = useCallback(async () => {
    if (
      !user?.id ||
      !conversationId ||
      loadingOlder ||
      !hasMoreOlder ||
      messages.length === 0
    ) {
      return;
    }

    const otherId = otherUserIdRef.current;
    if (!otherId) return;

    const oldest = messages[0];
    if (!oldest) return;

    setLoadingOlder(true);
    const root = scrollRef.current;
    const prevScrollHeight = root?.scrollHeight ?? 0;
    const prevScrollTop = root?.scrollTop ?? 0;

    try {
      const { messages: older, hasMoreOlder: more } = await fetchOlderChatMessages(
        user.id,
        otherId,
        conversationId,
        oldest.created_at,
      );

      if (older.length === 0) {
        setHasMoreOlder(false);
        return;
      }

      hasLoadedOlderRef.current = true;
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        const uniqueOlder = older.filter((m) => !ids.has(m.id));
        const merged = [...uniqueOlder, ...prev];
        const cached = readThreadCache<ChatThreadPayload>(user.id, conversationId);
        if (cached) {
          writeThreadCache(user.id, conversationId, {
            ...cached,
            messages: merged,
            hasMoreOlder: more,
          });
        }
        return merged;
      });
      setHasMoreOlder(more);
      userHoldingAwayRef.current = true;
      stickToBottomRef.current = false;

      const keepPlace = () => {
        const el = scrollRef.current;
        if (!el) return;
        ignoreScrollRef.current = true;
        el.scrollTop = el.scrollHeight - prevScrollHeight + prevScrollTop;
        ignoreScrollRef.current = false;
        updateScrollAnchor();
      };
      requestAnimationFrame(() => {
        keepPlace();
        requestAnimationFrame(keepPlace);
      });
    } finally {
      setLoadingOlder(false);
    }
  }, [
    conversationId,
    hasMoreOlder,
    loadingOlder,
    messages,
    updateScrollAnchor,
    user?.id,
  ]);

  const noteUserScroll = useCallback(
    (direction: "up" | "down") => {
      lastUserScrollDirRef.current = direction;
      if (direction === "up") releaseBottomAnchor();
    },
    [releaseBottomAnchor],
  );

  const handleMessagesScroll = useCallback(() => {
    const root = scrollRef.current;
    if (!root) return;

    const distanceFromBottom =
      root.scrollHeight - root.scrollTop - root.clientHeight;

    if (!ignoreScrollRef.current) {
      const openingLock =
        Date.now() < anchorBottomUntilRef.current && !userHoldingAwayRef.current;
      if (
        !openingLock &&
        (userHoldingAwayRef.current || distanceFromBottom > 96)
      ) {
        if (distanceFromBottom > 24) {
          userHoldingAwayRef.current = true;
          stickToBottomRef.current = false;
          anchorBottomUntilRef.current = 0;
          isAnchoringRef.current = false;
          clearAnchorTimers();
        }
      }
      if (
        lastUserScrollDirRef.current === "down" &&
        distanceFromBottom < 32
      ) {
        userHoldingAwayRef.current = false;
        stickToBottomRef.current = true;
      } else if (!openingLock && distanceFromBottom < 32 && !userHoldingAwayRef.current) {
        stickToBottomRef.current = true;
      }
    }

    if (
      root.scrollTop < 120 &&
      hasMoreOlder &&
      !loadingOlder &&
      (userHoldingAwayRef.current || Date.now() >= anchorBottomUntilRef.current)
    ) {
      void loadOlderMessages();
    }

    if (!shouldStickToBottom()) updateScrollAnchor();
  }, [
    clearAnchorTimers,
    hasMoreOlder,
    loadOlderMessages,
    loadingOlder,
    shouldStickToBottom,
    updateScrollAnchor,
  ]);

  // Open chat already at the bottom (before paint). Jump to latest when you send.
  useLayoutEffect(() => {
    if (loading || !chatPaneVisible) return;

    if (messages.length === 0) {
      lastAnchoredMessageCountRef.current = 0;
      lastSeenNewestIdRef.current = null;
      return;
    }

    const newest = messages[messages.length - 1];
    const newestId = newest?.id ?? null;

    if (isInitialLoadRef.current) {
      runBottomAnchorPass(false);
      isInitialLoadRef.current = false;
      lastAnchoredMessageCountRef.current = messages.length;
      lastSeenNewestIdRef.current = newestId;
      pendingSmoothScrollRef.current = false;
      return;
    }

    const grew = messages.length > lastAnchoredMessageCountRef.current;
    lastAnchoredMessageCountRef.current = messages.length;
    const newestChanged = newestId !== lastSeenNewestIdRef.current;
    lastSeenNewestIdRef.current = newestId;

    const ownNewest = Boolean(user?.id) && newest?.sender_id === user?.id;
    const forceScrollOnSend =
      pendingSmoothScrollRef.current || (newestChanged && ownNewest);

    if (forceScrollOnSend) {
      stickToBottomRef.current = true;
      runBottomAnchorPass(false, { force: true });
      pendingSmoothScrollRef.current = false;
      return;
    }

    if (grew && shouldStickToBottom()) {
      runBottomAnchorPass(false);
    }
  }, [
    chatPaneVisible,
    loading,
    messages,
    runBottomAnchorPass,
    shouldStickToBottom,
    user?.id,
  ]);

  // Images, job strip, and pane visibility can grow after first paint — keep pinned briefly.
  useLayoutEffect(() => {
    if (loading || messages.length === 0 || !chatPaneVisible) return;
    const root = scrollRef.current;
    const content = root?.firstElementChild;
    if (!root || !content) return;

    let t1: ReturnType<typeof setTimeout> | undefined;
    let t2: ReturnType<typeof setTimeout> | undefined;

    const maybeStick = () => {
      if (!chatPaneVisible || root.clientHeight <= 0) return;
      if (shouldStickToBottom()) {
        scrollToBottom(false);
        return;
      }
      restoreScrollAnchor();
    };

    const roContent = new ResizeObserver(() => maybeStick());
    roContent.observe(content);

    const roRoot = new ResizeObserver(() => maybeStick());
    roRoot.observe(root);

    t1 = setTimeout(maybeStick, 0);
    t2 = setTimeout(maybeStick, 120);

    return () => {
      roContent.disconnect();
      roRoot.disconnect();
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [
    chatPaneVisible,
    conversationId,
    loading,
    messages.length,
    restoreScrollAnchor,
    scrollToBottom,
    shouldStickToBottom,
  ]);

  const prevChatPaneVisibleRef = useRef(chatPaneVisible);
  // Embedded Messages: chat column may be `display:none` on first layout — anchor when it becomes visible.
  useLayoutEffect(() => {
    const becameVisible =
      hideBackButton &&
      chatPaneVisible &&
      !prevChatPaneVisibleRef.current;
    prevChatPaneVisibleRef.current = chatPaneVisible;
    if (!becameVisible || loading || messages.length === 0) return;
    stickToBottomRef.current = true;
    anchorBottomUntilRef.current = Date.now() + 4500;
    isInitialLoadRef.current = true;
    runBottomAnchorPass(false);
  }, [
    chatPaneVisible,
    hideBackButton,
    loading,
    messages.length,
    conversationId,
    runBottomAnchorPass,
  ]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onViewportChange = () => {
      if (shouldStickToBottom()) runBottomAnchorPass(false);
    };
    vv.addEventListener("resize", onViewportChange);
    vv.addEventListener("scroll", onViewportChange);
    return () => {
      vv.removeEventListener("resize", onViewportChange);
      vv.removeEventListener("scroll", onViewportChange);
    };
  }, [conversationId, runBottomAnchorPass, shouldStickToBottom]);

  const prevMobileViewRef = useRef(mobileView);
  useLayoutEffect(() => {
    if (hideBackButton || loading || messages.length === 0) return;
    const enteredChat =
      prevMobileViewRef.current !== "chat" && mobileView === "chat";
    prevMobileViewRef.current = mobileView;
    if (enteredChat) {
      stickToBottomRef.current = true;
      anchorBottomUntilRef.current = Date.now() + 4500;
      runBottomAnchorPass(false);
    }
  }, [
    mobileView,
    hideBackButton,
    loading,
    messages.length,
    runBottomAnchorPass,
  ]);

  // Mark messages as read when viewing
  useEffect(() => {
    if (messages.length > 0 && user) {
      const unreadMessages = messages.filter(
        (msg) => msg.sender_id !== user.id && !msg.read_at,
      );
      if (unreadMessages.length > 0) {
        markMessagesAsRead(unreadMessages.map((m) => m.id));
      }
    }
  }, [messages, user]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      alert("File size must be less than 10MB");
      return;
    }

    setSelectedFile(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    focusComposer();
  }

  function removeSelectedFile() {
    setSelectedFile(null);
  }

  function getFileType(file: File): string {
    if (file.type.startsWith("audio/")) return "audio";
    if (file.type.startsWith("image/")) return "image";
    if (file.type.startsWith("video/")) return "video";
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(ext)) {
      return "image";
    }
    if (["mp4", "webm", "mov", "avi"].includes(ext)) {
      return "video";
    }
    return "file";
  }

  function messagePreview(message: Message): string {
    if (message.is_deleted) return "This message was deleted";
    const contactPreview = chatContactPreview(message.body);
    if (contactPreview) return contactPreview;
    if (message.body?.trim()) {
      if (currentUserProfile?.is_admin !== true) {
        const notice = memberModerationNotice(messageBodyForDisplay(message.body));
        if (notice) return `${notice.title}. ${notice.body}`;
      }
      return message.body.trim().slice(0, 180);
    }
    if (message.attachment_type === "image") return "Photo";
    if (message.attachment_type === "video") return "Video";
    if (
      message.attachment_type === "audio" ||
      message.attachment_type?.startsWith("audio/")
    ) {
      return "Voice message";
    }
    return message.attachment_name || "Attachment";
  }

  async function setMessageReaction(message: Message, emoji: string) {
    if (!user?.id) return;
    const existing = reactions.find(
      (reaction) =>
        reaction.message_id === message.id && reaction.user_id === user.id,
    );
    const request =
      existing?.emoji === emoji
        ? supabase
            .from("message_reactions")
            .delete()
            .eq("message_id", message.id)
            .eq("user_id", user.id)
        : supabase.from("message_reactions").upsert(
            { message_id: message.id, user_id: user.id, emoji },
            { onConflict: "message_id,user_id" },
          );
    const { error } = await request;
    if (error) {
      addToast({
        title: "Reaction failed",
        description: error.message,
        variant: "error",
      });
    }
  }

  async function editMessage(message: Message) {
    const body = window.prompt("Edit message", message.body ?? "");
    if (body === null || body.trim() === message.body?.trim()) return;
    const { error } = await supabase.rpc("edit_own_message", {
      p_message_id: message.id,
      p_body: body.trim(),
    });
    if (error) {
      addToast({
        title: "Message could not be edited",
        description: error.message.replace(/_/g, " "),
        variant: "error",
      });
    }
    setActionMessage(null);
  }

  async function deleteMessage(
    message: Message,
    scope: "me" | "everyone",
  ) {
    const { error } =
      scope === "everyone"
        ? await supabase.rpc("delete_own_message_for_everyone", {
            p_message_id: message.id,
          })
        : await supabase.from("messages").delete().eq("id", message.id);
    if (error) {
      addToast({
        title: "Message could not be deleted",
        description: error.message,
        variant: "error",
      });
    } else if (scope === "me") {
      setMessages((current) =>
        current.filter((item) => item.id !== message.id),
      );
    }
    setActionMessage(null);
  }

  async function forwardSelectedMessage() {
    if (
      !forwardMessage ||
      !user?.id ||
      forwardConversationIds.size === 0 ||
      forwarding
    ) {
      return;
    }
    setForwarding(true);
    const rows = [...forwardConversationIds].map((targetConversationId) => ({
      conversation_id: targetConversationId,
      sender_id: user.id,
      body: forwardMessage.body,
      attachment_url: forwardMessage.attachment_url ?? null,
      attachment_type: forwardMessage.attachment_type ?? null,
      attachment_name: forwardMessage.attachment_name ?? null,
      attachment_size: forwardMessage.attachment_size ?? null,
      is_forwarded: true,
    }));
    const { error } = await supabase.from("messages").insert(rows);
    setForwarding(false);
    if (error) {
      addToast({
        title: "Message could not be forwarded",
        description: error.message,
        variant: "error",
      });
      return;
    }
    addToast({
      title: "Message forwarded",
      description: `Sent to ${rows.length} chat${rows.length === 1 ? "" : "s"}.`,
      variant: "success",
    });
    setForwardMessage(null);
    setForwardConversationIds(new Set());
  }

  function sendSharedContact(
    profile: { id: string; full_name: string | null },
  ) {
    setNewMessage(formatChatContactMessage(profile.full_name || "User", profile.id));
    setShareContactOpen(false);
    setContactSearch("");
    window.setTimeout(() => {
      const composer =
        window.matchMedia("(min-width: 1024px)").matches
          ? desktopComposerRef.current
          : mobileComposerRef.current;
      composer?.form?.requestSubmit();
    }, 0);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (
      (!newMessage.trim() && !selectedFile) ||
      !conversationId ||
      !user ||
      sending ||
      uploading
    )
      return;

    setSending(true);
    const body = newMessage.trim() || null;
    const tempId = `temp-${Date.now()}`;

    let attachmentUrl: string | null = null;
    let attachmentType: string | null = null;
    let attachmentName: string | null = null;
    let attachmentSize: number | null = null;
    const replyTarget = replyingTo;

    // Upload file if selected
    if (selectedFile) {
      setUploading(true);
      try {
        const fileExt = selectedFile.name.split(".").pop();
        const fileName = `${conversationId}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

        const { data: uploadData, error: uploadError } = await supabase.storage
          .from("chat-attachments")
          .upload(fileName, selectedFile, {
            cacheControl: "31536000",
            upsert: false,
          });

        if (uploadError) {
          // Check if bucket doesn't exist
          if (
            uploadError.message?.includes("Bucket not found") ||
            uploadError.message?.includes("not found")
          ) {
            alert(
              "Storage bucket 'chat-attachments' not found. Please create it in Supabase Dashboard > Storage.",
            );
            console.error(
              "Bucket not found. Please create 'chat-attachments' bucket in Supabase Dashboard.",
            );
          } else {
            console.error("Upload error:", uploadError);
            alert(`Failed to upload file: ${uploadError.message}`);
          }
          throw uploadError;
        }

        // Get public URL for the uploaded file
        if (!uploadData) {
          throw new Error("Upload failed - no data returned");
        }
        const { data: urlData } = supabase.storage
          .from("chat-attachments")
          .getPublicUrl(uploadData.path);

        attachmentUrl = urlData.publicUrl;
        attachmentType = getFileType(selectedFile);
        attachmentName = selectedFile.name;
        attachmentSize = selectedFile.size;
      } catch (error: any) {
        console.error("Error uploading file:", error);
        if (!error.message?.includes("Bucket not found")) {
          alert(`Failed to upload file: ${error.message || "Unknown error"}`);
        }
        setUploading(false);
        setSending(false);
        return;
      }
      setUploading(false);
    }

    // Optimistically add message to UI immediately
    const optimisticMessage: Message = {
      id: tempId,
      conversation_id: conversationId,
      sender_id: user.id,
      body,
      created_at: new Date().toISOString(),
      read_at: null,
      read_by: null,
      attachment_url: attachmentUrl,
      attachment_type: attachmentType,
      attachment_name: attachmentName,
      attachment_size: attachmentSize,
      reply_to_id: replyTarget?.id ?? null,
      reply_preview: replyTarget ? messagePreview(replyTarget) : null,
    };

    patchChatThreadMessages(queryClient, threadKey, (prev) => [
      ...prev,
      optimisticMessage,
    ]);
    setMessages((prev) => [...prev, optimisticMessage]);
    setNewMessage("");
    setReplyingTo(null);
    setSelectedFile(null);

    stickToBottomRef.current = true;
    pendingSmoothScrollRef.current = true;
    isInitialLoadRef.current = false;
    anchorBottomUntilRef.current = Date.now() + 2500;
    requestAnimationFrame(() => {
      scrollToBottom(false);
      requestAnimationFrame(() => scrollToBottom(false));
    });

    const { data, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: user.id,
        body,
        attachment_url: attachmentUrl,
        attachment_type: attachmentType,
        attachment_name: attachmentName,
        attachment_size: attachmentSize,
        reply_to_id: replyTarget?.id ?? null,
        reply_preview: replyTarget ? messagePreview(replyTarget) : null,
      })
      .select()
      .single();

    if (error) {
      // Remove optimistic message and restore input
      setMessages((prev) => prev.filter((msg) => msg.id !== tempId));
      setNewMessage(body || "");
      setReplyingTo(replyTarget);
      setSelectedFile(selectedFile);
      console.error("Error sending message:", error);
    } else if (data) {
      const settle = <T extends { id: string }>(prev: T[]): T[] =>
        prev.some((msg) => msg.id === data.id)
          ? prev.filter((msg) => msg.id !== tempId)
          : prev.map((msg) => (msg.id === tempId ? (data as T) : msg));
      patchChatThreadMessages(queryClient, threadKey, settle);
      setMessages(settle);
      const updatedThread = queryClient.getQueryData(threadKey);
      if (user?.id && conversationId && updatedThread) {
        writeThreadCache(user.id, conversationId, updatedThread);
      }
    }

    if (user?.id && currentUserProfile?.role) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.messagesInbox(user.id, currentUserProfile.role),
      });
    }

    setSending(false);
    focusComposer();
  }

  function formatTime(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }

  function bubbleMeta(
    msg: Message,
    isOwn: boolean,
    variant: "bubble" | "media" = "bubble",
  ) {
    return (
      <>
        {msg.edited_at ? (
          <span className="mr-1 text-[10px] opacity-70">edited</span>
        ) : null}
        <ChatBubbleMeta
          timeLabel={formatTime(msg.created_at)}
          isOwn={isOwn}
          receiptStatus={isOwn ? getChatReadReceiptStatus(msg) : null}
          variant={variant}
          className={variant === "bubble" ? chatBubbleInnerMetaWrapCn : undefined}
        />
      </>
    );
  }

  function messageAnnotations(
    msg: Message,
    isOwn: boolean,
    embedded = false,
  ) {
    if (!msg.is_forwarded && !msg.reply_preview) return null;
    const original = msg.reply_to_id
      ? messages.find((message) => message.id === msg.reply_to_id)
      : null;
    const originalSender =
      original?.sender_id === user?.id
        ? "You"
        : otherUser?.full_name || "Original message";
    return (
      <div
        className={cn(
          "relative z-0 w-fit min-w-[10rem] max-w-[min(75vw,22rem)] text-xs",
          msg.reply_preview && !embedded && "-mb-1.5",
          embedded &&
            "-mx-1.5 mb-2 w-[calc(100%+0.75rem)] min-w-0 max-w-none",
        )}
      >
        {msg.is_forwarded ? (
          <p
            className={cn(
              "mb-1 font-semibold italic",
              isOwn ? "text-orange-100" : "text-muted-foreground",
            )}
          >
            ↪ Forwarded
          </p>
        ) : null}
        {msg.reply_preview ? (
          <button
            type="button"
            onClick={() => {
              if (!msg.reply_to_id) return;
              document
                .getElementById(`message-${msg.reply_to_id}`)
                ?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
            className={cn(
              "block w-full rounded-t-xl rounded-b-md border-l-4 px-2.5 pb-3 pt-2 text-left shadow-sm",
              isOwn
                ? embedded
                  ? "border-white/70 bg-black/15 text-white shadow-none"
                  : "border-orange-200 bg-orange-800 text-white"
                : "border-orange-500 bg-zinc-200 text-foreground dark:bg-zinc-700 dark:text-white",
            )}
          >
            <span
              className={cn(
                "mb-0.5 block truncate font-bold",
                isOwn
                  ? "text-orange-100"
                  : "text-orange-700 dark:text-orange-300",
              )}
            >
              {originalSender}
            </span>
            <span className="block truncate opacity-80">
              {msg.reply_preview}
            </span>
          </button>
        ) : null}
      </div>
    );
  }

  function messageReactionChips(msg: Message) {
    const rows = reactions.filter((reaction) => reaction.message_id === msg.id);
    if (rows.length === 0) return null;
    const grouped = new Map<string, MessageReaction[]>();
    rows.forEach((reaction) => {
      grouped.set(reaction.emoji, [
        ...(grouped.get(reaction.emoji) ?? []),
        reaction,
      ]);
    });
    return (
      <div className="mt-1 flex flex-wrap gap-1">
        {[...grouped.entries()].map(([emoji, emojiRows]) => (
          <button
            key={emoji}
            type="button"
            onClick={() => void setMessageReaction(msg, emoji)}
            className={cn(
              "rounded-full border bg-background px-2 py-0.5 text-xs shadow-sm",
              emojiRows.some((reaction) => reaction.user_id === user?.id)
                ? "border-orange-500 bg-orange-50 dark:bg-orange-950/30"
                : "border-border",
            )}
            title={`${emojiRows.length} reaction${emojiRows.length === 1 ? "" : "s"}`}
          >
            {emoji} {emojiRows.length}
          </button>
        ))}
      </div>
    );
  }

  function messageActionsButton(msg: Message) {
    return (
      <div className="hidden shrink-0 items-center gap-1 self-center transition md:flex md:opacity-0 md:group-hover/message:opacity-100">
        <button
          type="button"
          onClick={() => setReplyingTo(msg)}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-background/95 text-base text-muted-foreground shadow-sm transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600 dark:hover:bg-orange-950/30"
          aria-label="Reply to message"
          title="Reply"
        >
          ↩
        </button>
        <button
          type="button"
          onClick={() => setActionMessage(msg)}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-background/95 text-base text-muted-foreground shadow-sm transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600 dark:hover:bg-orange-950/30"
          aria-label="Open reactions and message actions"
          title="React and more"
        >
          ☺
        </button>
      </div>
    );
  }

  function mobileReplyGesture(msg: Message) {
    return {
      onTouchStart: (event: TouchEvent<HTMLDivElement>) => {
        event.currentTarget.dataset.replyTouchX = String(
          event.touches[0]?.clientX ?? 0,
        );
      },
      onTouchEnd: (event: TouchEvent<HTMLDivElement>) => {
        const start = Number(event.currentTarget.dataset.replyTouchX ?? 0);
        const end = event.changedTouches[0]?.clientX ?? start;
        delete event.currentTarget.dataset.replyTouchX;
        if (window.innerWidth < 768 && end - start > 55) {
          setReplyingTo(msg);
        }
      },
    };
  }

  function plainModerationBubble(body: string | null | undefined) {
    return (
      currentUserProfile?.is_admin !== true &&
      memberModerationNotice(messageBodyForDisplay(body ?? "")) !== null
    );
  }

  function textBubbleClass(isOwn: boolean, body: string | null | undefined) {
    if (plainModerationBubble(body)) {
      return "w-fit max-w-full rounded-2xl bg-zinc-100 px-3.5 py-2.5 text-zinc-800 ring-1 ring-black/5 dark:bg-zinc-800 dark:text-zinc-100 dark:ring-white/10";
    }
    return isOwn ? chatSentBubbleCn : chatReceivedBubbleCn;
  }

  function renderBubbleBodyText(
    text: string,
    msg: Message,
    isOwn: boolean,
    omitHrefs?: Set<string>,
  ) {
    const visible = messageBodyForDisplay(text);
    if (currentUserProfile?.is_admin !== true) {
      const notice = memberModerationNotice(visible);
      if (notice) {
        return (
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              {notice.title}
            </p>
            <p className="text-[15px] font-medium leading-snug text-zinc-800 dark:text-zinc-100">
              {notice.body}
            </p>
            {bubbleMeta(msg, false)}
          </div>
        );
      }
    }
    const textClassName = cn(
      chatBubbleBodyTextCn,
      isOwn ? "text-white" : chatReceivedMessageTextCn,
    );
    return (
      <CollapsibleChatMessage
        text={visible}
        textClassName={textClassName}
        content={linkifyMessageBody(
          visible,
          isOwn ? chatSentBubbleLinkCn : chatBubbleLinkCn,
          omitHrefs,
        )}
        meta={bubbleMeta(msg, isOwn)}
      />
    );
  }

  function formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return "Today";
    } else if (date.toDateString() === yesterday.toDateString()) {
      return "Yesterday";
    }
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: date.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
    });
  }

  function shouldShowDateHeader(index: number): boolean {
    if (index === 0) return true;
    const current = new Date(messages[index].created_at).toDateString();
    const prev = new Date(messages[index - 1].created_at).toDateString();
    return current !== prev;
  }

  function formatAgeGroup(group: string): string {
    const map: Record<string, string> = {
      newborn: "0-3 months",
      infant: "3-12 months",
      toddler: "1-3 years",
      preschool: "3-5 years",
      mixed: "Mixed ages",
    };
    return map[group] || group;
  }

  function formatServiceDetails(details: any, serviceType?: string) {
    if (!details) return null;
    if (typeof details === "string")
      return (
        <div className="col-span-2 flex items-start gap-2 text-foreground font-medium">
          <AlignLeft className="w-4 h-4 mt-0.5 text-orange-500 flex-shrink-0" />{" "}
          {details}
        </div>
      );

    const record =
      details && typeof details === "object"
        ? (details as Record<string, unknown>)
        : null;
    const chips = requestHelpSuggestionChips(serviceType, record);
    if (chips.length > 0) {
      return (
        <>
          {chips.map((chip) => (
            <div key={chip.key} className="flex items-center gap-2">
              <AlignLeft className="w-4 h-4 text-orange-500 flex-shrink-0" />
              <span className="font-medium text-foreground text-sm">{chip.label}</span>
            </div>
          ))}
        </>
      );
    }

    const formatValue = (val: any) => {
      if (typeof val !== "string") return String(val);
      let formatted = val.replace(/(\d)_(\d)/g, "$1-$2").replace(/_/g, " ");
      if (formatted.includes("plus")) {
        formatted = formatted.replace("plus", "+");
      }
      return formatted;
    };

    if (serviceType === "pickup_delivery") {
      return (
        <>
          {details.from_address && (
            <div className="flex items-start gap-2">
              <ArrowUpCircle className="w-4 h-4 mt-0.5 text-orange-500 flex-shrink-0" />{" "}
              <span className="font-medium text-foreground leading-tight text-sm truncate">
                {details.from_address} (From)
              </span>
            </div>
          )}
          {details.to_address && (
            <div className="flex items-start gap-2">
              <ArrowDownCircle className="w-4 h-4 mt-0.5 text-orange-500 flex-shrink-0" />{" "}
              <span className="font-medium text-foreground leading-tight text-sm truncate">
                {details.to_address} (To)
              </span>
            </div>
          )}
          {details.weight && (
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-orange-500 flex-shrink-0" />{" "}
              <span className="font-medium text-foreground capitalize text-sm">
                {formatValue(details.weight)} kg
              </span>
            </div>
          )}
        </>
      );
    }

    if (serviceType === "cleaning") {
      return (
        <>
          {details.home_size && (
            <div className="flex items-center gap-2">
              <Home className="w-4 h-4 text-orange-500 flex-shrink-0" />{" "}
              <span className="font-medium text-foreground capitalize text-sm">
                {formatValue(details.home_size)} size
              </span>
            </div>
          )}
        </>
      );
    }

    return (
      <>
        {Object.entries(details).map(([key, value]) => {
          if (key === "custom") return null;
          if (REQUEST_HELP_HIDDEN_DETAIL_KEYS.has(key.toLowerCase())) return null;
          if (typeof value === "object") return null;
          if (typeof value === "boolean") return null;
          const text = formatValue(value);
          if (!text || text === "n/a") return null;
          return (
            <div key={key} className="flex items-center gap-2">
              <AlignLeft className="w-4 h-4 text-orange-500 flex-shrink-0" />
              <span className="font-medium text-foreground capitalize text-sm">
                {text}
              </span>
            </div>
          );
        })}
      </>
    );
  }

  function formatDateTimeSimple(dateStr: string | null): string {
    if (!dateStr) return "N/A";
    const date = new Date(dateStr);
    return date.toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }

  function formatJobTitle(job: Job): string {
    const details =
      job.service_details && typeof job.service_details === "object"
        ? (job.service_details as Record<string, unknown>)
        : null;
    const fromSuggestions = requestHelpSuggestionTitle(job.service_type, details);
    if (fromSuggestions) return fromSuggestions;

    const otherType =
      typeof details?.other_type === "string" ? details.other_type : null;
    return postServiceCategoryLabel(job.service_type, otherType);
  }

  // Primitives only — `job` identity changes on every realtime `setJob({ ...job })` (stage, etc.),
  // which was re-running this effect and toggling loading → endless flicker.
  const jobId = job?.id;
  const communityPostId = job?.community_post_id;
  const communityPostExpiresAt = job?.community_post_expires_at;
  const jobNotes = job?.notes;
  const jobServiceType = job?.service_type;
  const jobLocationCity = job?.location_city;

  useEffect(() => {
    if (!communityPostId || !jobId || !job) {
      setCommunityPostCard(null);
      return;
    }
    const postId = communityPostId;
    const j = job;
    setCommunityPostCard({ status: "loading", postId });
    let cancelled = false;
    void (async () => {
      const [{ data: post }, { data: imgRows }] = await Promise.all([
        supabase
          .from("community_posts")
          .select("title, note, body, expires_at, category")
          .eq("id", postId)
          .maybeSingle(),
        supabase
          .from("community_post_images")
          .select("image_url")
          .eq("post_id", postId)
          .order("sort_order", { ascending: true })
          .limit(1),
      ]);
      if (cancelled) return;
      const coverUrl = imgRows?.[0]?.image_url ?? null;
      const expiresAt = post?.expires_at ?? j.community_post_expires_at ?? null;
      const categoryLabel =
        post?.category && isServiceCategoryId(post.category)
          ? serviceCategoryLabel(post.category)
          : j.service_type && isServiceCategoryId(j.service_type)
            ? serviceCategoryLabel(j.service_type)
            : null;

      if (!post) {
        const notes = typeof j.notes === "string" ? j.notes.trim() : "";
        setCommunityPostCard({
          status: "ready",
          postId,
          title: formatJobTitle(j),
          blurb: notes || j.location_city || "Availability post",
          coverUrl: null,
          expiresAt: j.community_post_expires_at ?? null,
          categoryLabel,
        });
        return;
      }

      const blurb =
        (post.note && post.note.trim()) ||
        (post.body && post.body.trim()) ||
        "";
      setCommunityPostCard({
        status: "ready",
        postId,
        title: post.title || formatJobTitle(j),
        blurb,
        coverUrl,
        expiresAt,
        categoryLabel,
      });
    })();
    return () => {
      cancelled = true;
    };
    // Do not depend on `job` — new object references from realtime/partial updates cause infinite loading flashes.
  }, [
    jobId,
    communityPostId,
    communityPostExpiresAt,
    jobNotes,
    jobServiceType,
    jobLocationCity,
  ]);

  /** Paragraph text inside bubbles; avoid `w-full` under flex+(items-end) or % width won’t constrain long URLs */

  const nameInitials =
    otherUser?.full_name
      ?.split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "?";
  // Support chats show S. Every other person shows their own initials.
  const otherInitials =
    otherUser?.is_admin && currentUserProfile?.is_admin !== true
      ? "S"
      : nameInitials;

  const peekProfile: ChatParticipantProfile | null = otherUser
    ? {
        id: otherUser.id,
        full_name: otherUser.full_name,
        photo_url: otherUser.photo_url,
        city: otherUser.city,
        role: otherUser.role,
        bio: otherUser.bio ?? null,
        rating_avg: otherUser.rating_avg ?? null,
        rating_count: otherUser.rating_count ?? null,
        whatsapp_number_e164: otherUser.whatsapp_number_e164,
        telegram_username: otherUser.telegram_username,
        share_whatsapp: otherUser.share_whatsapp,
        share_telegram: otherUser.share_telegram,
        categories: otherUser.categories,
        is_verified: otherUser.is_verified ?? false,
      }
    : null;

  // Check if social messaging buttons should be shown
  const showWhatsApp =
    otherUser?.share_whatsapp && otherUser?.whatsapp_number_e164;
  const showTelegram =
    otherUser?.share_telegram && otherUser?.telegram_username;

  const chatAvatarStatus = useChatHeaderAvatarStatus(otherUser?.id);

  if (loading) {
    return (
      <div className={cn("flex bg-background overflow-hidden", hideBackButton ? "relative h-full min-h-0 w-full flex-col" : "fixed inset-0")}>
        {!hideBackButton && (
          <div className="fixed inset-y-0 left-0 w-full lg:w-[400px] border-r border-border/20 bg-transparent z-40 lg:relative">
            <div className="h-screen lg:h-full flex flex-col overflow-hidden">
              <div className="flex-shrink-0 border-b border-border/20 bg-transparent p-4 rounded-t-2xl">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20 w-full rounded-xl" />
                ))}
              </div>
            </div>
          </div>
        )}
        <div
          className={cn(
            "relative flex min-h-0 flex-1 min-w-0 flex-col bg-background",
            hideBackButton
              ? "pt-0"
              : "pt-[calc(max(0.75rem,env(safe-area-inset-top,0px))+3.5rem)] lg:pt-0",
          )}
        >
          {/* Extra top bar while loading — omit when MessagesPage provides the fixed mobile header */}
          {!hideBackButton && (
            <div className="absolute left-0 right-0 top-[max(0.75rem,env(safe-area-inset-top,0px))] z-30 flex items-center justify-between border-b border-border/40 bg-background/80 px-2 py-2 pb-2 backdrop-blur-lg supports-[backdrop-filter]:bg-background/65 lg:relative lg:top-0 lg:z-10 lg:px-4 lg:pb-0">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 h-full relative max-md:scrollbar-hide" style={{ scrollBehavior: "smooth" }}>
            <div className="flex flex-col gap-6 py-6 pb-[250px]">
              <div className="w-full max-w-[80%] xl:max-w-[70%] mr-auto group">
                <div className="flex flex-col gap-1">
                  <div className="flex items-end gap-2 relative z-10">
                    <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                    <div className="flex flex-col gap-1 rounded-[18px] rounded-bl-[4px] bg-muted/60 px-3 py-2 relative min-w-[120px] max-w-full dark:bg-zinc-800">
                      <Skeleton className="h-4 w-40 mb-1" />
                      <Skeleton className="h-4 w-24" />
                    </div>
                  </div>
                </div>
              </div>
              <div className="w-full max-w-[80%] xl:max-w-[70%] ml-auto group flex justify-end">
                <div className="flex flex-col gap-1 items-end">
                  <div className="flex items-end gap-2 relative z-10">
                     <div className="flex min-w-[140px] max-w-full flex-col gap-1 rounded-[18px] rounded-br-[4px] bg-primary/10 px-3 py-2 text-slate-800 dark:bg-primary/15 dark:text-slate-100 relative">
                       <Skeleton className="mb-1 h-4 w-48 bg-orange-200/70 dark:bg-primary/25" />
                       <Skeleton className="h-4 w-32 bg-orange-200/70 dark:bg-primary/25" />
                     </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex overflow-hidden",
        chatAreaBgClass,
        hideBackButton
          ? "relative h-full min-h-0 w-full flex-col"
          : "fixed inset-0",
      )}
    >
      {/* Side Panel - Step-by-Step Process (only show if not embedded) */}
      {!hideBackButton && (
        <div
          className={cn(
            "fixed inset-y-0 left-0 w-full lg:w-[400px] border-r border-border/20 bg-transparent z-40 transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0",
            // On mobile: show when mobileView is 'steps', on desktop: always show
            mobileView === "steps" || showContactPanel
              ? "translate-x-0"
              : "-translate-x-full lg:translate-x-0",
          )}
        >
          <div className="h-screen lg:h-full flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex-shrink-0 border-b border-border/20 bg-transparent p-4 rounded-t-2xl">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      // Navigate to active jobs page based on user role
                      if (currentUserProfile?.role === "client") {
                        navigate("/client/active-jobs");
                      } else if (currentUserProfile?.role === "freelancer") {
                        navigate("/freelancer/active-jobs");
                      } else {
                        navigate("/messages");
                      }
                    }}
                    className="text-black dark:text-white"
                  >
                    <HeaderBackChevron />
                  </Button>
                  <h2 className="text-lg font-semibold text-black dark:text-white">
                    {conversation?.job_id === null &&
                    currentUserProfile?.is_admin
                      ? "Issue Reports"
                      : ""}
                  </h2>
                </div>

                {/* Contact Info - Right side (mobile only) */}
                {conversation?.job_id !== null && otherUser && (
                  <div className="lg:hidden flex items-center gap-2 flex-shrink-0">
                    <ChatParticipantProfilePeek
                      userId={otherUser.id}
                      profile={peekProfile}
                    >
                      <Avatar className="h-8 w-8 flex-shrink-0">
                        <AvatarImage src={otherUser.photo_url || undefined} />
                        <AvatarFallback className="bg-primary/10 text-primary text-xs">
                          {otherInitials}
                        </AvatarFallback>
                      </Avatar>
                    </ChatParticipantProfilePeek>
                    <span className="text-sm font-medium leading-tight max-w-[100px] line-clamp-2">
                      {otherUser.full_name || "User"}
                    </span>
                    {showWhatsApp && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          if (otherUser?.whatsapp_number_e164) {
                            window.open(
                              getWhatsAppLink(otherUser.whatsapp_number_e164),
                              "_blank",
                            );
                          }
                        }}
                        title="Open WhatsApp"
                      >
                        <WhatsAppIcon className="w-5 h-5 fill-[#25D366]" />
                      </Button>
                    )}
                    {showTelegram && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          if (otherUser?.telegram_username) {
                            window.open(
                              getTelegramLink(otherUser.telegram_username),
                              "_blank",
                            );
                          }
                        }}
                        title="Open Telegram"
                      >
                        <TelegramIcon className="w-5 h-5 fill-[#0088cc]" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Content */}
            <div
              className="flex-1 overflow-y-auto p-6 pb-56 lg:pb-6 min-h-0"
              style={{
                WebkitOverflowScrolling: "touch",
                touchAction: "pan-y",
                overscrollBehavior: "contain",
              }}
            >
              {conversation?.job_id === null && currentUserProfile?.is_admin ? (
                /* Report Conversations List */
                <div className="space-y-2">
                  {reportConversations.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      No issue reports yet
                    </p>
                  ) : (
                    reportConversations.map((report) => {
                      const clientInitials =
                        report.client?.full_name
                          ?.split(" ")
                          .map((n) => n[0])
                          .join("")
                          .toUpperCase() || "?";

                      return (
                        <div
                          key={report.id}
                          onClick={() => {
                            navigate(`/chat/${report.id}`);
                            setShowContactPanel(false);
                          }}
                          className={cn(
                            "p-3 rounded-lg cursor-pointer transition-colors border",
                            conversationId === report.id
                              ? "border-primary bg-primary/10"
                              : "border-border bg-transparent hover:bg-primary/5",
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <Avatar className="w-10 h-10">
                              <AvatarImage
                                src={report.client?.photo_url || undefined}
                              />
                              <AvatarFallback className="bg-primary/10 text-primary">
                                {clientInitials}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-medium truncate">
                                  {report.client?.full_name || "Unknown User"}
                                </p>
                                {report.unreadCount > 0 && (
                                  <Badge
                                    variant="destructive"
                                    className="h-5 min-w-5 flex items-center justify-center px-1.5 text-xs"
                                  >
                                    {report.unreadCount > 9
                                      ? "9+"
                                      : report.unreadCount}
                                  </Badge>
                                )}
                              </div>
                              {report.lastMessage && (
                                <p className="text-sm text-muted-foreground truncate mt-1">
                                  {report.lastMessage.body}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                /* Job Steps Content - Simplified for mobile as per user request */
                <div className="space-y-8 flex flex-col py-4">
                  {/* Profile Card — full-width hero image on top of box */}
                  <div className="w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-transparent shadow-none dark:border-white/10">
                    <div className="relative w-full min-h-[260px] h-[44vh] max-h-[520px] bg-muted sm:min-h-[300px] sm:h-[40vh] sm:max-h-[560px]">
                      {otherUser?.photo_url ? (
                        <img
                          src={otherUser.photo_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full min-h-[260px] w-full items-center justify-center bg-gradient-to-br from-primary/25 to-primary/5 sm:min-h-[300px]">
                          <span className="text-5xl font-bold text-primary sm:text-6xl">
                            {otherInitials}
                          </span>
                        </div>
                      )}
                      {/* Readability overlays — badge sits on darker top band */}
                      <div
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent"
                        aria-hidden
                      />
                      <div
                        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 via-black/25 to-transparent sm:h-36"
                        aria-hidden
                      />
                      <div className="pointer-events-none absolute right-3 top-3 z-10 sm:right-4 sm:top-4">
                        <div className="rounded-xl border border-white/30 bg-black/65 px-3 py-2 text-center shadow-[0_4px_20px_rgba(0,0,0,0.45)] backdrop-blur-md">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-white sm:text-[11px]">
                            Matched!
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-4 px-4 pb-4 pt-5 text-center">
                      <div className="space-y-1">
                        <h3 className="text-2xl font-bold italic text-black dark:text-white">
                          {otherUser?.full_name || "User"}
                        </h3>

                        {otherUser?.role === "freelancer" &&
                          typeof otherUser.rating_avg === "number" && (
                            <div className="flex items-center justify-center gap-1 text-sm font-medium">
                              <div className="flex items-center text-slate-900 dark:text-white">
                                {[...Array(5)].map((_, i) => (
                                  <Star
                                    key={i}
                                    className={cn(
                                      "w-3.5 h-3.5",
                                      i < Math.round(otherUser.rating_avg || 0)
                                        ? "fill-slate-900 text-slate-900 dark:fill-white dark:text-white"
                                        : "fill-none text-slate-300 dark:text-slate-600",
                                    )}
                                  />
                                ))}
                              </div>
                              <span className="ml-1 text-muted-foreground">
                                ({otherUser.rating_count || 0})
                              </span>
                            </div>
                          )}

                        {/* Social Buttons within the box - Orange with white icons */}
                        {(showWhatsApp || showTelegram) && (
                          <div className="flex justify-center items-center gap-3 pt-4">
                            {showWhatsApp && (
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-10 w-10 rounded-full border-none bg-[#25D366] hover:bg-[#22c35e] hover:scale-105 transition-all shadow-md group"
                                onClick={() => {
                                  if (otherUser?.whatsapp_number_e164) {
                                    window.open(
                                      getWhatsAppLink(
                                        otherUser.whatsapp_number_e164,
                                      ),
                                      "_blank",
                                    );
                                  }
                                }}
                              >
                                <WhatsAppIcon className="h-5 w-5 fill-white text-white group-hover:scale-105 transition-transform" />
                              </Button>
                            )}
                            {showTelegram && (
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-10 w-10 rounded-full border-none bg-[#0088cc] hover:bg-[#007bbf] hover:scale-105 transition-all shadow-md group"
                                onClick={() => {
                                  if (otherUser?.telegram_username) {
                                    window.open(
                                      getTelegramLink(
                                        otherUser.telegram_username,
                                      ),
                                      "_blank",
                                    );
                                  }
                                }}
                              >
                                <TelegramIcon className="h-[18px] w-[18px] fill-white text-white group-hover:scale-105 transition-transform" />
                              </Button>
                            )}
                          </div>
                        )}

                        {/* Categories Section */}
                        {otherUser?.categories &&
                          otherUser.categories.length > 0 && (
                            <div className="flex flex-wrap justify-center gap-2 pt-4 px-2">
                              {otherUser.categories.map((category, idx) => (
                                <div
                                  key={idx}
                                  className="bg-primary/5 border border-primary/20 backdrop-blur-sm px-3 py-1 rounded-full shadow-sm"
                                >
                                  <span className="text-[10px] font-bold text-primary uppercase tracking-tight">
                                    {category}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                      </div>

                      {/* Bio Section Restored */}
                      {otherUser?.bio && (
                        <div className="space-y-2 border-t border-dashed border-primary/10 px-2 pt-4 mt-1 w-full">
                          <p className="text-sm text-muted-foreground leading-relaxed italic">
                            "{otherUser.bio}"
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Job Details Section - Modernized Grid */}
                  {job && (
                    <div className="space-y-4 px-2 pt-4 border-t border-dashed">
                      <div className="flex items-center gap-2 font-bold text-base">
                        <Badge
                          variant="outline"
                          className="border-slate-200 bg-transparent px-3 py-1.5 font-bold tracking-tight text-slate-900 shadow-none dark:border-white/20 dark:text-white"
                        >
                          <FileText className="w-4 h-4 mr-2" />
                          JOB DETAILS
                        </Badge>
                      </div>

                      <div className="space-y-4 rounded-2xl border border-slate-200 bg-transparent p-5 shadow-none dark:border-white/10">
                        {job.community_post_id ? (
                          !communityPostCard ||
                          communityPostCard.postId !== job.community_post_id ||
                          communityPostCard.status === "loading" ? (
                            <div className="flex gap-3 animate-pulse">
                              <div className="h-[4.5rem] w-[4.5rem] shrink-0 rounded-xl bg-muted" />
                              <div className="flex-1 space-y-2 pt-1">
                                <div className="h-4 w-3/4 rounded bg-muted" />
                                <div className="h-3 w-full rounded bg-muted" />
                                <div className="h-3 w-2/3 rounded bg-muted" />
                              </div>
                            </div>
                          ) : communityPostCard.status === "ready" ? (
                            <div className="space-y-3">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                From availability post
                              </p>
                              <div className="flex gap-3 rounded-xl border border-border/50 bg-transparent p-3">
                                <div className="relative h-[4.5rem] w-[4.5rem] shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted">
                                  {communityPostCard.coverUrl ? (
                                    <img
                                      src={communityPostCard.coverUrl}
                                      alt=""
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                                      {job.service_type === "cleaning" ? (
                                        <Sparkles className="h-6 w-6" />
                                      ) : job.service_type === "cooking" ? (
                                        <UtensilsCrossed className="h-6 w-6" />
                                      ) : job.service_type ===
                                        "pickup_delivery" ? (
                                        <Truck className="h-6 w-6" />
                                      ) : job.service_type === "nanny" ? (
                                        <Baby className="h-6 w-6" />
                                      ) : (
                                        <Briefcase className="h-6 w-6" />
                                      )}
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  {communityPostCard.categoryLabel && (
                                    <span className="text-[10px] font-bold uppercase tracking-wide text-primary">
                                      {communityPostCard.categoryLabel}
                                    </span>
                                  )}
                                  <h4 className="text-[15px] font-bold leading-snug text-slate-900 dark:text-white line-clamp-2">
                                    {communityPostCard.title}
                                  </h4>
                                  {communityPostCard.blurb ? (
                                    <p className="text-xs leading-relaxed text-muted-foreground line-clamp-2">
                                      {communityPostCard.blurb}
                                    </p>
                                  ) : null}
                                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate font-medium">
                                      {job.location_city}
                                    </span>
                                  </div>
                                  {communityPostCard.expiresAt ? (
                                    <ExpiryCountdown
                                      expiresAtIso={communityPostCard.expiresAt}
                                      endedLabel="Post ended"
                                      className="text-xs"
                                    />
                                  ) : null}
                                  <Link
                                    to={`/public/posts?post=${job.community_post_id}`}
                                    className="inline-block text-xs font-bold text-primary underline-offset-2 hover:underline"
                                  >
                                    Open in feed
                                  </Link>
                                </div>
                              </div>
                            </div>
                          ) : null
                        ) : (
                          <>
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                {job.service_type === "cleaning" && (
                                  <Sparkles className="w-5 h-5 text-primary" />
                                )}
                                {job.service_type === "cooking" && (
                                  <UtensilsCrossed className="w-5 h-5 text-primary" />
                                )}
                                {job.service_type === "pickup_delivery" && (
                                  <Truck className="w-5 h-5 text-primary" />
                                )}
                                {job.service_type === "nanny" && (
                                  <Baby className="w-5 h-5 text-primary" />
                                )}
                                {(!job.service_type ||
                                  job.service_type === "other_help") && (
                                  <Briefcase className="w-5 h-5 text-primary" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <h4 className="text-lg font-bold leading-tight truncate text-slate-900 dark:text-white">
                                  {formatJobTitle(job)}
                                </h4>
                                <div className="flex items-center gap-1.5 mt-0.5 text-slate-600 dark:text-white/70">
                                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                                  <span className="text-sm font-medium">
                                    {job.location_city}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 pt-3.5 border-t border-border/30">
                              {job.start_at && (
                                <div className="flex items-center gap-2.5">
                                  <Calendar className="w-4 h-4 text-orange-500 shrink-0" />
                                  <span className="text-sm font-medium leading-tight text-black dark:text-white">
                                    {formatDateTimeSimple(job.start_at)}
                                  </span>
                                </div>
                              )}

                              {job.time_duration && (
                                <div className="flex items-center gap-2.5">
                                  <Hourglass className="w-4 h-4 text-orange-500 shrink-0" />
                                  <span className="text-sm font-medium capitalize text-black dark:text-white">
                                    {job.time_duration.replace(/_/g, " ")}
                                  </span>
                                </div>
                              )}

                              {job.care_frequency && (
                                <div className="flex items-center gap-2.5">
                                  <Repeat className="w-4 h-4 text-orange-500 shrink-0" />
                                  <span className="text-sm font-medium capitalize text-black dark:text-white">
                                    {job.care_frequency.replace(/_/g, " ")}
                                  </span>
                                </div>
                              )}

                              {job.service_type === "nanny" &&
                                Number(job.children_count) > 0 &&
                                job.children_age_group !== "n/a" && (
                                <div className="flex items-center gap-2.5">
                                  <Baby className="w-4 h-4 text-orange-500 shrink-0" />
                                  <span className="text-sm font-medium text-black dark:text-white">
                                    {Number(job.children_count)}{" "}
                                    {job.children_age_group
                                      ? `(${formatAgeGroup(job.children_age_group as string)})`
                                      : ""}{" "}
                                    kids
                                  </span>
                                </div>
                              )}

                              {formatServiceDetails(
                                job.service_details,
                                job.service_type as string,
                              )}
                            </div>

                            {job.service_details?.custom && (
                              <div className="mt-2 flex w-full flex-col gap-1.5 rounded-xl border-none bg-primary px-3 py-2 shadow-sm">
                                <span className="font-bold text-white/90 text-[10px] uppercase tracking-widest flex items-center gap-2 underline underline-offset-4 decoration-white/20">
                                  <AlignLeft className="w-3 h-3" />
                                  NOTES
                                </span>
                                <p className="text-white text-sm font-medium leading-relaxed">
                                  {job.service_details.custom}
                                </p>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Floating Mobile Chat Toggle - Round button fixed to the right side */}
          {!hideBackButton && (
            <div className="lg:hidden fixed right-4 top-1/2 -translate-y-1/2 z-50">
              <Button
                onClick={() => setMobileView("chat")}
                className="h-14 w-14 rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.2)] bg-primary hover:bg-primary/90 flex items-center justify-center border-none"
                size="icon"
              >
                <Send className="w-6 h-6 text-white" />
              </Button>
            </div>
          )}
        </div>
      )}
      <div
        className={cn(
          "relative flex min-h-0 min-w-0 flex-1 flex-col transition-opacity duration-300",
          chatAreaBgClass,
          // On mobile: hide when 'steps' view is active
          !hideBackButton && mobileView === "steps" && "hidden lg:flex",
        )}
      >
        {/* Header — viewport-fixed on standalone /chat mobile; hidden when embedded in Messages (parent provides bar) */}
        {!hideBackButton && (
          <header
            className={cn(
              "fixed left-0 right-0 top-0 z-20 flex-shrink-0 px-4 pb-2 shadow-none",
              chatChromeBarClass,
              "pt-[max(0.75rem,env(safe-area-inset-top,0px))]",
              "md:relative md:top-auto md:z-auto md:min-h-[4.25rem] md:px-5 md:pt-3 md:pb-2",
            )}
          >
            <div className="relative flex min-h-[4.25rem] items-end justify-center md:min-h-0 md:items-center md:justify-center">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  if (window.innerWidth < 1024) {
                    setMobileView("steps");
                  } else {
                    navigate("/messages");
                  }
                }}
                className={cn(
                  "absolute left-0 top-0 h-11 w-11 rounded-full lg:hidden",
                  glassBadgeClass,
                  glassIconButtonClass,
                )}
              >
                <HeaderBackChevron />
              </Button>

              <ChatFloatingProfileHeader
                userId={otherUser?.id}
                profile={peekProfile}
                displayName={
                  otherUser?.full_name || "User"
                }
                initials={otherInitials}
                photoUrl={otherUser?.photo_url}
                isVerified={Boolean(otherUser?.is_verified)}
                isLive24h={
                  otherUser?.is_admin ? false : chatAvatarStatus.isLive24h
                }
                hasPostedRequest={
                  otherUser?.is_admin
                    ? false
                    : chatAvatarStatus.hasPostedRequest
                }
                isAdmin={otherUser?.is_admin === true}
                onNameClick={
                  otherUser?.is_admin
                    ? undefined
                    : () =>
                        !hideBackButton &&
                        setShowContactPanel(!showContactPanel)
                }
              />

              {!hideBackButton && (showWhatsApp || showTelegram) ? (
                <div className="absolute bottom-2 right-0 flex gap-0.5 md:bottom-auto md:top-1/2 md:-translate-y-1/2">
                  {showWhatsApp && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(
                        "h-9 w-9 rounded-full",
                        glassBadgeClass,
                        glassIconButtonClass,
                      )}
                      onClick={() => {
                        if (otherUser?.whatsapp_number_e164) {
                          window.open(
                            getWhatsAppLink(otherUser.whatsapp_number_e164),
                            "_blank",
                          );
                        }
                      }}
                      title="Open WhatsApp"
                    >
                      <WhatsAppIcon className="h-5 w-5 fill-[#25D366]" />
                    </Button>
                  )}
                  {showTelegram && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(
                        "h-9 w-9 rounded-full",
                        glassBadgeClass,
                        glassIconButtonClass,
                      )}
                      onClick={() => {
                        if (otherUser?.telegram_username) {
                          window.open(
                            getTelegramLink(otherUser.telegram_username),
                            "_blank",
                          );
                        }
                      }}
                      title="Open Telegram"
                    >
                      <TelegramIcon className="h-5 w-5 fill-[#0088cc]" />
                    </Button>
                  )}
                </div>
              ) : null}
            </div>
          </header>
        )}

        {/* Messages area */}
        <div
          className={cn(
            "relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden scroll-auto chat-scroll max-md:scrollbar-hide",
            chatAreaBgClass,
            /**
             * Embedded in `MessagesPage`: solid header bar (mobile fixed,
             * desktop in layout). Mobile needs scroll clearance; desktop
             * header sits above the scroll area.
             */
            hideBackButton
              ? "pt-[calc(max(0.375rem,env(safe-area-inset-top,0px))+2.75rem)] md:pt-[3.25rem]"
              : "pt-[calc(max(0.75rem,env(safe-area-inset-top,0px))+5.25rem)] md:pt-4",
            "px-5 md:p-4",
          )}
          style={{
            WebkitOverflowScrolling: "touch",
            touchAction: "pan-y",
            overscrollBehavior: "contain",
            overflowAnchor: "none",
          }}
          ref={scrollRef}
          onScroll={handleMessagesScroll}
          onWheel={(event) => {
            if (event.deltaY < -1) noteUserScroll("up");
            else if (event.deltaY > 1) noteUserScroll("down");
          }}
          onTouchStart={(event) => {
            chatTouchYRef.current = event.touches[0]?.clientY ?? 0;
          }}
          onTouchMove={(event) => {
            const y = event.touches[0]?.clientY ?? 0;
            const delta = y - chatTouchYRef.current;
            if (delta > 10) noteUserScroll("up");
            else if (delta < -10) noteUserScroll("down");
          }}
        >
          <div className="min-w-0 max-w-full">
            {/* Clearance for fixed composer + safe area (tight gap above input bar) */}
            <div className="min-w-0 max-w-full space-y-2.5 px-0 md:px-4 pb-[calc(env(safe-area-inset-bottom,0px)+4.75rem+0.25rem)] md:pb-[calc(4.75rem+0.25rem)]">
              {job && hideBackButton && otherUser ? (
                <ChatJobContextStrip
                  job={job as JobSummaryRow}
                  participantName={otherUser.full_name || "Partner"}
                  jobHref={liveJobBanner?.href ?? null}
                />
              ) : null}
              {matchBannerActive && matchCategoryLabel && conversationId && (
                <MatchContextBanner
                  category={matchCategoryLabel}
                  location={matchLocationLabel || "—"}
                  time={matchTimeLabel || "—"}
                  onAccept={() => void handleMatchAccept()}
                  onDecline={() => void handleMatchDecline()}
                  busy={matchActionBusy}
                />
              )}
              {loadingOlder ? (
                <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center">
                  <Loader2
                    className="h-5 w-5 animate-spin text-muted-foreground"
                    aria-hidden
                  />
                  <span className="sr-only">Loading older messages</span>
                </div>
              ) : null}
              {messages.map((msg, index) => {
                const isOwn = msg.sender_id === user?.id;
                const contactPayload = !msg.attachment_url
                  ? parseChatContactMessage(msg.body)
                  : null;
                const showReceivedAvatar = !isOwn;
                const matchIntro = msg.body
                  ? parseMatchIntroBody(msg.body)
                  : null;

                if (
                  !msg.is_deleted &&
                  !matchIntro &&
                  !msg.attachment_url &&
                  isLikelySystemMessage(msg.body)
                ) {
                  return (
                    <div
                      key={msg.id}
                      className="space-y-2.5 chat-scroll-reveal chat-scroll-reveal--center"
                    >
                      {shouldShowDateHeader(index) ? (
                        <ChatDateSeparator label={formatDate(msg.created_at)} />
                      ) : null}
                      <div className="flex justify-center px-1 md:px-2">
                        <div className="max-w-md rounded-[22px] bg-muted/45 px-4 py-3.5 text-center text-xl leading-snug text-muted-foreground dark:bg-muted/25 border-none md:rounded-xl md:px-4 md:py-2.5 md:text-[15px] whitespace-pre-wrap">
                          {msg.body
                            ? linkifyMessageBody(msg.body, chatSystemLinkCn)
                            : null}
                          <span className="ml-2.5 inline text-[13px] font-medium tabular-nums opacity-80 md:ml-2 md:text-[11px]">
                            · {formatTime(msg.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (msg.is_deleted) {
                  return (
                    <div
                      key={msg.id}
                      id={`message-${msg.id}`}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        setActionMessage(msg);
                      }}
                      {...mobileReplyGesture(msg)}
                      className={cn(
                        "flex w-full",
                        isOwn ? "justify-end" : "justify-start",
                      )}
                    >
                      <div
                        className={cn(
                          "max-w-[82%] rounded-2xl border px-3 py-2 text-sm italic",
                          isOwn
                            ? "border-orange-700 bg-orange-700 text-white/85"
                            : "border-border bg-muted text-muted-foreground",
                        )}
                      >
                        {isOwn
                          ? "You deleted this message"
                          : "This message was deleted"}
                        {bubbleMeta(msg, isOwn)}
                      </div>
                    </div>
                  );
                }

                if (contactPayload) {
                  return (
                    <div
                      key={msg.id}
                      id={`message-${msg.id}`}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        setActionMessage(msg);
                      }}
                      {...mobileReplyGesture(msg)}
                      className={cn(
                        "group/message min-w-0 max-w-full space-y-2.5 chat-scroll-reveal",
                        isOwn
                          ? "chat-scroll-reveal--sent"
                          : "chat-scroll-reveal--received",
                      )}
                    >
                      {shouldShowDateHeader(index) ? (
                        <ChatDateSeparator label={formatDate(msg.created_at)} />
                      ) : null}
                      <div
                        className={cn(
                          "flex w-full min-w-0 max-w-full items-end gap-2",
                          isOwn ? "flex-row-reverse" : "flex-row",
                        )}
                      >
                        {isOwn &&
                        currentUserProfile?.is_admin === true &&
                        isAiSentBody(msg.body) ? (
                          <AiSentAvatar />
                        ) : null}
                        {!isOwn &&
                          (showReceivedAvatar ? (
                            <Avatar
                              className={cn(
                                "mb-1 hidden h-8 w-8 shrink-0 md:flex",
                                otherUser?.is_admin &&
                                  "h-10 w-10 bg-white ring-1 ring-slate-200",
                              )}
                            >
                              <AvatarImage
                                src={otherUser?.photo_url || undefined}
                                className={cn(
                                  otherUser?.is_admin &&
                                    "!object-cover !object-center scale-100",
                                )}
                              />
                              <AvatarFallback className="bg-primary/10 text-[11px] font-bold text-primary">
                                {otherInitials}
                              </AvatarFallback>
                            </Avatar>
                          ) : (
                            <span className="hidden h-8 w-8 shrink-0 md:block" />
                          ))}
                        <div className={chatMessageColumnCn(isOwn)}>
                          <div
                            className={cn(
                              isOwn
                                ? chatSentBubbleCn
                                : chatReceivedBubbleCn,
                            )}
                          >
                            {messageAnnotations(msg, isOwn, true)}
                            <ChatSharedContactCard
                              contact={contactPayload}
                              viewerId={user?.id}
                              isOwn={isOwn}
                              footer={bubbleMeta(msg, isOwn, "media")}
                            />
                          </div>
                          {messageReactionChips(msg)}
                        </div>
                        {messageActionsButton(msg)}
                      </div>
                    </div>
                  );
                }

                const locationShare = parseChatLocation(msg.body);
                const linkPreviewUrls =
                  msg.body && !locationShare
                    ? extractChatUrlsFromText(msg.body, 1)
                    : [];
                const previewCaption = msg.body
                  ? linkPreviewUrls.length > 0
                    ? chatBodyWithoutPreviewUrls(msg.body, linkPreviewUrls)
                    : locationShare
                      ? chatBodyWithoutPreviewUrls(msg.body, [locationShare.href])
                      : ""
                  : "";

                const isMedia =
                  msg.attachment_url &&
                  (msg.attachment_type === "image" ||
                    msg.attachment_type?.startsWith("image/") ||
                    msg.attachment_type === "video" ||
                    msg.attachment_type?.startsWith("video/") ||
                    msg.attachment_type === "audio" ||
                    msg.attachment_type?.startsWith("audio/"));
                const isDocumentOnly =
                  Boolean(msg.attachment_url) && !isMedia && !msg.body;

                if (isMedia && msg.attachment_url) {
                  return (
                    <div
                      key={msg.id}
                      id={`message-${msg.id}`}
                      className={cn(
                        "group/message min-w-0 max-w-full space-y-2.5 chat-scroll-reveal",
                        isOwn
                          ? "chat-scroll-reveal--sent"
                          : "chat-scroll-reveal--received",
                      )}
                    >
                      {shouldShowDateHeader(index) ? (
                        <ChatDateSeparator label={formatDate(msg.created_at)} />
                      ) : null}

                      <div
                        className={cn(
                          "flex w-full min-w-0 max-w-full items-end gap-2",
                          isOwn ? "flex-row-reverse" : "flex-row",
                        )}
                      >
                        {isOwn &&
                        currentUserProfile?.is_admin === true &&
                        isAiSentBody(msg.body) ? (
                          <AiSentAvatar />
                        ) : null}
                        {!isOwn &&
                          (showReceivedAvatar ? (
                            <Avatar
                              className={cn(
                                "mb-1 hidden h-8 w-8 shrink-0 md:flex",
                                otherUser?.is_admin &&
                                  "h-10 w-10 bg-white ring-1 ring-slate-200",
                              )}
                            >
                              <AvatarImage
                                src={otherUser?.photo_url || undefined}
                                className={cn(
                                  otherUser?.is_admin &&
                                    "!object-cover !object-center scale-100",
                                )}
                              />
                              <AvatarFallback className="bg-primary/10 text-[11px] font-bold text-primary md:text-[10px]">
                                {otherInitials}
                              </AvatarFallback>
                            </Avatar>
                          ) : (
                            <span
                              className="hidden h-8 w-8 shrink-0 md:block"
                              aria-hidden
                            />
                          ))}

                        <div className={chatMediaMessageColumnCn(isOwn)}>
                          {messageAnnotations(msg, isOwn)}
                          {(() => {
                            const captionJoined =
                              Boolean(msg.body?.trim()) &&
                              linkPreviewUrls.length === 0 &&
                              msg.attachment_type !== "audio" &&
                              !msg.attachment_type?.startsWith("audio/");
                            const media = (
                              msg.attachment_type === "image" ||
                              msg.attachment_type?.startsWith("image/") ? (
                                <ChatMessageMedia
                                  src={msg.attachment_url}
                                  alt={msg.attachment_name || "Attachment"}
                                  type="image"
                                  isOwn={isOwn}
                                  flushBottom={captionJoined}
                                  footer={
                                    captionJoined
                                      ? undefined
                                      : bubbleMeta(msg, isOwn, "media")
                                  }
                                  onImageClick={() => {
                                    setSelectedImage(msg);
                                    setIsImageModalOpen(true);
                                  }}
                                />
                              ) : msg.attachment_type === "audio" ||
                                msg.attachment_type?.startsWith("audio/") ? (
                                <ChatVoiceMessage
                                  src={msg.attachment_url}
                                  isOwn={isOwn}
                                  footer={bubbleMeta(msg, isOwn, "media")}
                                />
                              ) : (
                                <ChatMessageMedia
                                  src={msg.attachment_url}
                                  type="video"
                                  isOwn={isOwn}
                                  flushBottom={captionJoined}
                                  footer={
                                    captionJoined
                                      ? undefined
                                      : bubbleMeta(msg, isOwn, "media")
                                  }
                                />
                              )
                            );
                            const caption = (linkPreviewUrls.length > 0 || msg.body) && (
                              <div
                                className={cn(
                                  "flex min-w-0 w-full max-w-full",
                                  !captionJoined && "pt-1",
                                  isOwn ? "justify-end" : "justify-start",
                                )}
                              >
                                {linkPreviewUrls.length > 0 ? (
                                  <div
                                    className={cn(
                                      "relative min-w-0 w-[min(100%,24rem)] max-w-full overflow-hidden !p-0",
                                      textBubbleClass(isOwn, msg.body),
                                    )}
                                  >
                                    <ChatLinkPreviewCards
                                      urls={linkPreviewUrls}
                                      variant={isOwn ? "sent" : "received"}
                                      embedded
                                    />
                                    {previewCaption ? (
                                      <div className="px-3.5 pt-1">
                                        <TranslatableChatMessage
                                          messageId={msg.id}
                                          body={previewCaption}
                                          enabled={!isOwn}
                                          variant={
                                            plainModerationBubble(msg.body) || !isOwn
                                              ? "default"
                                              : "onDark"
                                          }
                                          className="mt-1"
                                          renderBody={(text) =>
                                            renderBubbleBodyText(
                                              text,
                                              msg,
                                              isOwn,
                                              previewHrefOmitSet(linkPreviewUrls),
                                            )
                                          }
                                        />
                                      </div>
                                    ) : (
                                      <div className="flex justify-end px-3 pb-2">
                                        {bubbleMeta(msg, isOwn)}
                                      </div>
                                    )}
                                  </div>
                                ) : msg.body ? (
                                  <div
                                    className={cn(
                                      "relative min-w-0 transition-all duration-300",
                                      captionJoined
                                        ? "w-full rounded-t-none"
                                        : "w-fit",
                                      textBubbleClass(isOwn, msg.body),
                                    )}
                                    style={
                                      captionJoined
                                        ? {
                                            borderTopLeftRadius: 0,
                                            borderTopRightRadius: 0,
                                          }
                                        : undefined
                                    }
                                  >
                                    <TranslatableChatMessage
                                      messageId={msg.id}
                                      body={msg.body}
                                      enabled={!isOwn}
                                      variant={
                                        plainModerationBubble(msg.body) || !isOwn
                                          ? "default"
                                          : "onDark"
                                      }
                                      className="mt-1"
                                      renderBody={(text) =>
                                        renderBubbleBodyText(
                                          text,
                                          msg,
                                          isOwn,
                                          previewHrefOmitSet(linkPreviewUrls),
                                        )
                                      }
                                    />
                                  </div>
                                ) : null}
                              </div>
                            );
                            if (!captionJoined) {
                              return (
                                <>
                                  <div
                                    className={cn(
                                      "flex w-full min-w-0 max-w-full",
                                      isOwn ? "justify-end" : "justify-start",
                                    )}
                                  >
                                    {media}
                                  </div>
                                  {caption}
                                </>
                              );
                            }
                            return (
                              <div
                                className={cn(
                                  "flex w-fit max-w-full flex-col",
                                  isOwn ? "self-end" : "self-start",
                                )}
                              >
                                {media}
                                {caption}
                              </div>
                            );
                          })()}
                          {messageReactionChips(msg)}
                        </div>
                        {messageActionsButton(msg)}
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    id={`message-${msg.id}`}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setActionMessage(msg);
                    }}
                    {...mobileReplyGesture(msg)}
                    className={cn(
                      "group/message min-w-0 max-w-full space-y-2.5 chat-scroll-reveal",
                      isOwn
                        ? "chat-scroll-reveal--sent"
                        : "chat-scroll-reveal--received",
                    )}
                  >
                    {shouldShowDateHeader(index) ? (
                      <ChatDateSeparator label={formatDate(msg.created_at)} />
                    ) : null}

                    <div
                      className={cn(
                        "flex w-full min-w-0 max-w-full items-end gap-2",
                        isOwn ? "flex-row-reverse" : "flex-row",
                      )}
                    >
                      {isOwn &&
                      currentUserProfile?.is_admin === true &&
                      isAiSentBody(msg.body) ? (
                        <AiSentAvatar />
                      ) : null}
                      {!isOwn &&
                        (showReceivedAvatar ? (
                          <Avatar
                            className={cn(
                              "mb-1 hidden h-8 w-8 shrink-0 md:flex",
                              otherUser?.is_admin &&
                                "h-10 w-10 bg-white ring-1 ring-slate-200",
                            )}
                          >
                            <AvatarImage
                              src={otherUser?.photo_url || undefined}
                              className={cn(
                                otherUser?.is_admin &&
                                  "!object-cover !object-center scale-100",
                              )}
                            />
                            <AvatarFallback className="bg-primary/10 text-[11px] font-bold text-primary md:text-[10px]">
                              {otherInitials}
                            </AvatarFallback>
                          </Avatar>
                        ) : (
                          <span
                            className="hidden h-8 w-8 shrink-0 md:block"
                            aria-hidden
                          />
                        ))}

                      <div className={chatMessageColumnCn(isOwn)}>
                        <div
                          className={cn(
                            "flex min-w-0 w-full max-w-full",
                            isOwn ? "justify-end" : "justify-start",
                          )}
                        >
                        {locationShare ? (
                          <div
                            className={cn(
                              "relative min-w-0 w-[min(100%,20rem)] max-w-full overflow-hidden !p-0",
                              textBubbleClass(isOwn, msg.body),
                            )}
                          >
                            {messageAnnotations(msg, isOwn, true)}
                            <ChatLocationMap location={locationShare} embedded />
                            {previewCaption ? (
                              <div className="px-3.5 pt-1">
                                <TranslatableChatMessage
                                  messageId={msg.id}
                                  body={previewCaption}
                                  enabled={!isOwn}
                                  variant={
                                    plainModerationBubble(msg.body) || !isOwn
                                      ? "default"
                                      : "onDark"
                                  }
                                  className="mt-1"
                                  renderBody={(text) =>
                                    renderBubbleBodyText(
                                      text,
                                      msg,
                                      isOwn,
                                      previewHrefOmitSet([locationShare.href]),
                                    )
                                  }
                                />
                              </div>
                            ) : (
                              <div className="px-3.5 pb-2 pt-2">
                                {locationShare.label ? (
                                  <p
                                    className={cn(
                                      "text-[15px] font-medium leading-snug",
                                      isOwn
                                        ? "text-white"
                                        : "text-zinc-800 dark:text-zinc-100",
                                    )}
                                  >
                                    {locationShare.label}
                                  </p>
                                ) : null}
                                <div className="mt-1 flex justify-end">
                                  {bubbleMeta(msg, isOwn)}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : linkPreviewUrls.length > 0 ? (
                          <div
                            className={cn(
                              "relative min-w-0 w-[min(100%,24rem)] max-w-full overflow-hidden !p-0",
                              textBubbleClass(isOwn, msg.body),
                            )}
                          >
                            {messageAnnotations(msg, isOwn, true)}
                            {msg.attachment_url ? (
                              <div className="px-2 pt-2">
                                <ChatDocumentPreview
                                  url={msg.attachment_url}
                                  name={msg.attachment_name}
                                  size={msg.attachment_size}
                                  isOwn={isOwn}
                                  footer={
                                    isDocumentOnly
                                      ? bubbleMeta(msg, isOwn, "media")
                                      : undefined
                                  }
                                />
                              </div>
                            ) : null}

                            <ChatLinkPreviewCards
                              urls={linkPreviewUrls}
                              variant={isOwn ? "sent" : "received"}
                              embedded
                            />

                            {msg.body && matchIntro ? (
                              <div className="px-3.5 pb-2 pt-2">
                                <div
                                  className={cn(
                                    "rounded-xl border px-2.5 py-2 text-xl md:px-3 md:py-2 md:text-base",
                                    isOwn
                                      ? "border-white/20 bg-white/10 text-white"
                                      : "border-none bg-white/90 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300",
                                  )}
                                >
                                  <p className="text-xs font-bold uppercase tracking-wide opacity-80 md:text-[11px]">
                                    Match
                                  </p>
                                  <p className="mt-1 font-semibold">
                                    {matchIntro.category}
                                  </p>
                                  <p className="inline-block max-w-full text-lg opacity-90 md:text-xs">
                                    {matchIntro.location} · {matchIntro.time}
                                  </p>
                                  {bubbleMeta(msg, isOwn)}
                                </div>
                              </div>
                            ) : previewCaption ? (
                              <div className="px-3.5 pt-1">
                                <TranslatableChatMessage
                                  messageId={msg.id}
                                  body={previewCaption}
                                  enabled={!isOwn}
                                  variant={
                                    plainModerationBubble(msg.body) || !isOwn
                                      ? "default"
                                      : "onDark"
                                  }
                                  className="mt-1"
                                  renderBody={(text) =>
                                    renderBubbleBodyText(
                                      text,
                                      msg,
                                      isOwn,
                                      previewHrefOmitSet(linkPreviewUrls),
                                    )
                                  }
                                />
                              </div>
                            ) : (
                              <div className="flex justify-end px-3 pb-2">
                                {bubbleMeta(msg, isOwn)}
                              </div>
                            )}

                          </div>
                        ) : (
                          <div
                            className={cn(
                              "group relative min-w-0 w-fit transition-all duration-300",
                              textBubbleClass(isOwn, msg.body),
                              isDocumentOnly &&
                                "!border-0 !bg-transparent !p-0 !shadow-none",
                            )}
                          >
                            {messageAnnotations(msg, isOwn, true)}
                            {/* Attachment Display */}
                            {msg.attachment_url && (
                              <div className="mb-2">
                                <ChatDocumentPreview
                                  url={msg.attachment_url}
                                  name={msg.attachment_name}
                                  size={msg.attachment_size}
                                  isOwn={isOwn}
                                  footer={
                                    isDocumentOnly
                                      ? bubbleMeta(msg, isOwn, "media")
                                      : undefined
                                  }
                                />
                              </div>
                            )}

                            {msg.body && matchIntro ? (
                              <div
                                className={cn(
                                  "rounded-xl border px-2.5 py-2 text-xl md:px-3 md:py-2 md:text-base",
                                  isOwn
                                    ? "border-white/20 bg-white/10 text-white"
                                    : "bg-muted/50 text-zinc-600 border-none dark:bg-zinc-700 dark:text-zinc-300",
                                )}
                              >
                                <p className="text-xs font-bold uppercase tracking-wide opacity-80 md:text-[11px]">
                                  Match
                                </p>
                                <p className="mt-1 font-semibold">
                                  {matchIntro.category}
                                </p>
                                <p className="inline-block max-w-full text-lg opacity-90 md:text-xs">
                                  {matchIntro.location} · {matchIntro.time}
                                </p>
                                {bubbleMeta(msg, isOwn)}
                              </div>
                            ) : msg.body ? (
                              <TranslatableChatMessage
                                messageId={msg.id}
                                body={msg.body}
                                enabled={!isOwn}
                                variant={
                                  plainModerationBubble(msg.body) || !isOwn
                                    ? "default"
                                    : "onDark"
                                }
                                className="mt-1"
                                renderBody={(text) =>
                                  renderBubbleBodyText(
                                    text,
                                    msg,
                                    isOwn,
                                    previewHrefOmitSet(linkPreviewUrls),
                                  )
                                }
                              />
                            ) : isDocumentOnly ? null : (
                              bubbleMeta(msg, isOwn)
                            )}
                          </div>
                        )}
                        </div>
                        {messageReactionChips(msg)}
                      </div>
                      {messageActionsButton(msg)}
                    </div>
                  </div>
                );
              })}

              {/* Empty State */}
              {messages.length === 0 && (
                <div className="px-2 py-10 text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
                    <Send className="h-7 w-7 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-medium text-foreground">
                    {job
                      ? `Coordinate ${jobCategoryLabel(job)}${
                          job.location_city
                            ? ` in ${job.location_city}`
                            : ""
                        }.`
                      : t("messagesPage.startConversation")}
                  </p>
                  <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
                    {t("messagesPage.emptyThreadHint")}
                  </p>
                </div>
              )}
              <ChatTypingIndicator
                own={false}
                label="Typing"
                visible={peerTyping}
                className="flex w-full justify-start"
              />
              <ChatTypingIndicator
                own
                label="AI is typing"
                visible={selfTyping && currentUserProfile?.is_admin === true}
                className="flex w-full items-end justify-end gap-2"
              >
                <AiSentAvatar />
              </ChatTypingIndicator>
              <div
                ref={bottomAnchorRef}
                aria-hidden
                className="h-px w-full shrink-0"
              />
            </div>
          </div>
        </div>

        <ChatComposer
          newMessage={newMessage}
          setNewMessage={setNewMessage}
          selectedFile={selectedFile}
          handleFileSelect={handleFileSelect}
          removeSelectedFile={removeSelectedFile}
          handleSend={handleSend}
          sending={sending}
          uploading={uploading}
          fileInputRef={fileInputRef}
          mobileComposerRef={mobileComposerRef}
          desktopComposerRef={desktopComposerRef}
          hideBackButton={hideBackButton}
          mobileView={mobileView}
          replyPreview={replyingTo ? messagePreview(replyingTo) : null}
          onCancelReply={() => setReplyingTo(null)}
          onVoiceRecorded={(file, sendImmediately) => {
            setSelectedFile(file);
            focusComposer();
            if (sendImmediately) {
              window.setTimeout(() => {
                const composer =
                  window.matchMedia("(min-width: 1024px)").matches
                    ? desktopComposerRef.current
                    : mobileComposerRef.current;
                composer?.form?.requestSubmit();
              }, 0);
            }
          }}
          currentLocale={
            ((currentUserProfile as { app_locale?: string } | null)
              ?.app_locale as string | undefined) ?? undefined
          }
          recipientLocale={otherUser?.app_locale ?? undefined}
          onShareContact={() => setShareContactOpen(true)}
        />
      </div>

      <Dialog
        open={Boolean(actionMessage)}
        onOpenChange={(open) => !open && setActionMessage(null)}
      >
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Message actions</DialogTitle>
            <DialogDescription className="line-clamp-2">
              {actionMessage ? messagePreview(actionMessage) : ""}
            </DialogDescription>
          </DialogHeader>
          {actionMessage ? (
            <div className="space-y-3">
              <div className="flex justify-center gap-2">
                {["❤️", "👍", "😂", "😮", "😢", "🙏"].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      void setMessageReaction(actionMessage, emoji);
                      setActionMessage(null);
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-full border bg-background text-xl hover:bg-orange-50 dark:hover:bg-orange-950/30"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setReplyingTo(actionMessage);
                    setActionMessage(null);
                    focusComposer();
                  }}
                >
                  Reply
                </Button>
                {!parseChatContactMessage(actionMessage.body) ? (
                  <Button
                    variant="outline"
                    disabled={!actionMessage.body}
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        actionMessage.body ?? "",
                      );
                      setActionMessage(null);
                    }}
                  >
                    Copy
                  </Button>
                ) : null}
                {!actionMessage.is_deleted ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setForwardMessage(actionMessage);
                      setForwardConversationIds(new Set());
                      setActionMessage(null);
                    }}
                  >
                    Forward
                  </Button>
                ) : null}
                {actionMessage.sender_id === user?.id &&
                !actionMessage.is_deleted &&
                actionMessage.body ? (
                  <Button
                    variant="outline"
                    onClick={() => void editMessage(actionMessage)}
                  >
                    Edit
                  </Button>
                ) : null}
                {actionMessage.sender_id === user?.id ? (
                  <Button
                    variant="outline"
                    className="text-red-600"
                    onClick={() =>
                      void deleteMessage(actionMessage, "everyone")
                    }
                  >
                    Delete for everyone
                  </Button>
                ) : null}
                {actionMessage.sender_id === user?.id ? (
                  <Button
                    variant="outline"
                    className="text-red-600"
                    onClick={() => void deleteMessage(actionMessage, "me")}
                  >
                    Delete for me
                  </Button>
                ) : null}
              </div>
              <p className="text-center text-xs text-muted-foreground">
                Use the button beside any message to open these actions.
              </p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(forwardMessage)}
        onOpenChange={(open) => {
          if (!open && !forwarding) {
            setForwardMessage(null);
            setForwardConversationIds(new Set());
          }
        }}
      >
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Forward message</DialogTitle>
            <DialogDescription>
              Select one or more chats. Forwarded copies retain the original
              text or attachment.
            </DialogDescription>
          </DialogHeader>
          {forwardMessage ? (
            <div className="rounded-xl border-l-4 border-orange-500 bg-orange-50 px-3 py-2 text-sm dark:bg-orange-950/25">
              <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                ↪ Forwarded message
              </p>
              <p className="mt-1 line-clamp-2 text-foreground">
                {messagePreview(forwardMessage)}
              </p>
            </div>
          ) : null}
          <div className="max-h-[min(52vh,26rem)] space-y-1 overflow-y-auto">
            {(forwardInboxQuery.data ?? [])
              .filter((conversationItem) => conversationItem.id !== conversationId)
              .map((conversationItem) => {
                const selected = forwardConversationIds.has(conversationItem.id);
                const name =
                  conversationItem.other_user_profile?.full_name || "User";
                return (
                  <button
                    key={conversationItem.id}
                    type="button"
                    onClick={() =>
                      setForwardConversationIds((current) => {
                        const next = new Set(current);
                        if (next.has(conversationItem.id)) {
                          next.delete(conversationItem.id);
                        } else {
                          next.add(conversationItem.id);
                        }
                        return next;
                      })
                    }
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border p-2.5 text-left",
                      selected
                        ? "border-orange-500 bg-orange-50 dark:bg-orange-950/25"
                        : "border-transparent hover:bg-muted/60",
                    )}
                  >
                    <Avatar className="h-10 w-10">
                      <AvatarImage
                        src={
                          conversationItem.other_user_profile?.photo_url ??
                          undefined
                        }
                      />
                      <AvatarFallback>
                        {name.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {name}
                    </span>
                    <span
                      className={cn(
                        "flex h-5 w-5 items-center justify-center rounded-full border text-xs",
                        selected
                          ? "border-orange-500 bg-orange-500 text-white"
                          : "border-muted-foreground/35",
                      )}
                    >
                      {selected ? "✓" : ""}
                    </span>
                  </button>
                );
              })}
            {!forwardInboxQuery.isPending &&
            (forwardInboxQuery.data ?? []).filter(
              (conversationItem) => conversationItem.id !== conversationId,
            ).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No other chats are available.
              </p>
            ) : null}
          </div>
          <Button
            onClick={() => void forwardSelectedMessage()}
            disabled={forwardConversationIds.size === 0 || forwarding}
            className="bg-orange-600 text-white hover:bg-orange-700"
          >
            {forwarding
              ? "Forwarding…"
              : `Forward${forwardConversationIds.size ? ` (${forwardConversationIds.size})` : ""}`}
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={shareContactOpen} onOpenChange={setShareContactOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Share contact</DialogTitle>
            <DialogDescription>
              Choose someone from your chats or search Tebnu profiles.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={contactSearch}
            onChange={(event) => setContactSearch(event.target.value)}
            placeholder="Search profiles"
          />
          <div className="max-h-[min(55vh,28rem)] space-y-1 overflow-y-auto">
            {(contactSearch.trim().length >= 2
              ? contactSearchResults
              : (forwardInboxQuery.data ?? []).flatMap((conversationItem) => {
                  const id = conversationItem.other_user_id;
                  if (!id || id === user?.id) return [];
                  return [
                    {
                      id,
                      full_name:
                        conversationItem.other_user_profile?.full_name ?? null,
                      photo_url:
                        conversationItem.other_user_profile?.photo_url ?? null,
                    },
                  ];
                })
            ).map((profileItem) => {
              const name = profileItem.full_name || "User";
              return (
                <button
                  key={profileItem.id}
                  type="button"
                  onClick={() => sendSharedContact(profileItem)}
                  className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-muted"
                >
                  <Avatar className="h-11 w-11">
                    <AvatarImage src={profileItem.photo_url ?? undefined} />
                    <AvatarFallback>
                      {name.slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    {name}
                  </span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Overlay for mobile contact panel */}
      {!hideBackButton && showContactPanel && (
        <div
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setShowContactPanel(false)}
        />
      )}

      {/* Image Modal */}
      {selectedImage && selectedImage.attachment_url && (
        <ImageModal
          isOpen={isImageModalOpen}
          onClose={() => {
            setIsImageModalOpen(false);
            setSelectedImage(null);
          }}
          currentImage={{
            id: selectedImage.id,
            attachment_url: selectedImage.attachment_url,
            attachment_name: selectedImage.attachment_name || null,
            sender_id: selectedImage.sender_id,
            created_at: selectedImage.created_at,
          }}
          allImages={messages
            .filter((m) => m.attachment_url && m.attachment_type === "image")
            .map((m) => ({
              id: m.id,
              attachment_url: m.attachment_url!,
              attachment_name: m.attachment_name || null,
              sender_id: m.sender_id,
              created_at: m.created_at,
            }))}
          onImageSelect={(image) => {
            const found = messages.find((m) => m.id === image.id);
            if (found && found.attachment_url) setSelectedImage(found);
          }}
        />
      )}

      {/* Modals outside main layout */}
      <Dialog open={showReviseModal} onOpenChange={setShowReviseModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revise Schedule</DialogTitle>
            <DialogDescription>
              Propose a new date and time for this job
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Date</Label>
              <SimpleCalendar
                selectedDate={reviseDate}
                onDateSelect={setReviseDate}
                minDate={new Date()}
                unavailableTimeSlots={[
                  ...freelancerUnavailableTimeSlots.map((date) => ({
                    date,
                    start_time: "00:00",
                    end_time: "23:59",
                  })),
                  ...scheduledJobs
                    .filter((j) => j.start_at)
                    .map((j) => ({
                      date: new Date(j.start_at!).toISOString().split("T")[0],
                      start_time: new Date(j.start_at!).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      }),
                      end_time: "23:59",
                    })),
                ]}
              />
            </div>
            {reviseDate && (
              <div className="space-y-2">
                <Label>Time</Label>
                <Input
                  type="time"
                  value={reviseTime}
                  onChange={(e) => setReviseTime(e.target.value)}
                  className="w-full"
                />
              </div>
            )}
            <div className="flex gap-2 pt-4">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setShowReviseModal(false)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={async () => {
                  if (!conversationId || !user || !reviseDate || !reviseTime)
                    return;
                  setRevisePending(true);
                  try {
                    const [hours, minutes] = reviseTime.split(":");
                    const reviseDateTime = new Date(reviseDate);
                    reviseDateTime.setHours(
                      parseInt(hours),
                      parseInt(minutes),
                      0,
                      0,
                    );
                    const reviseMessage = `🔄 Schedule Revision: ${reviseDateTime.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })} at ${reviseDateTime.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })}`;
                    const { error } = await supabase
                      .from("messages")
                      .insert({
                        conversation_id: conversationId,
                        sender_id: user.id,
                        body: reviseMessage,
                      });
                    if (error) throw error;
                    setShowReviseModal(false);
                    setRevisePending(false);
                    addToast({
                      title: "Revision request sent",
                      description:
                        "The client will review your proposed schedule.",
                      variant: "success",
                    });
                  } catch (err: any) {
                    console.error("Error sending revision request:", err);
                    addToast({
                      title: "Failed to send",
                      description:
                        err?.message || "Could not send revision request.",
                      variant: "error",
                    });
                    setRevisePending(false);
                  }
                }}
                disabled={revisePending || !reviseDate || !reviseTime}
              >
                {revisePending ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Clock className="w-4 h-4 mr-2" />
                )}
                {revisePending ? "Sending..." : "Send Revision"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showPaymentModal} onOpenChange={setShowPaymentModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Payment Request</DialogTitle>
            <DialogDescription>
              Enter payment details and select currency
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label htmlFor="payment-currency-select">Currency</Label>
              <Select
                value={selectedCurrencyId}
                onValueChange={setSelectedCurrencyId}
              >
                <SelectTrigger id="payment-currency-select" className="mt-2">
                  <SelectValue placeholder="Select currency" />
                </SelectTrigger>
                <SelectContent>
                  {currencies.map((currency) => (
                    <SelectItem key={currency.id} value={currency.id}>
                      {currency.icon} {currency.name} ({currency.iso})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="payment-hours-input">Hours Worked</Label>
              <Input
                id="payment-hours-input"
                type="number"
                step="0.5"
                min="0.5"
                placeholder="e.g., 4.5"
                value={paymentHoursInput}
                onChange={(e) => {
                  setPaymentHoursInput(e.target.value);
                  const hours = parseFloat(e.target.value) || 0;
                  const rate =
                    parseFloat(paymentHourlyRateInput) ||
                    priceOffer ||
                    job?.offered_hourly_rate ||
                    0;
                  const subtotal = hours * rate;
                  const vatRate = 0.18;
                  const vat = subtotal * vatRate;
                  const total = subtotal + vat;
                  setPaymentHourlyRate(rate);
                  setPaymentTotal(total);
                }}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="payment-hourly-rate-input">
                Hourly Rate (Can be changed)
              </Label>
              <Input
                id="payment-hourly-rate-input"
                type="number"
                step="0.01"
                min="0"
                placeholder={
                  priceOffer || job?.offered_hourly_rate
                    ? `Default: ${priceOffer || job?.offered_hourly_rate}`
                    : "Enter hourly rate"
                }
                value={paymentHourlyRateInput}
                onChange={(e) => {
                  setPaymentHourlyRateInput(e.target.value);
                  const rate = parseFloat(e.target.value) || 0;
                  const hours = parseFloat(paymentHoursInput) || 0;
                  const subtotal = hours * rate;
                  const vatRate = 0.18;
                  const vat = subtotal * vatRate;
                  const total = subtotal + vat;
                  setPaymentHourlyRate(rate);
                  setPaymentTotal(total);
                }}
                className="mt-2"
              />
            </div>

            {paymentHoursInput &&
              parseFloat(paymentHoursInput) > 0 &&
              paymentHourlyRateInput &&
              parseFloat(paymentHourlyRateInput) > 0 &&
              selectedCurrencyId && (
                <div className="p-4 bg-muted rounded-lg space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Hourly Rate:</span>
                    <span className="font-medium">
                      {currencies.find((c) => c.id === selectedCurrencyId)
                        ?.icon || "$"}
                      {paymentHourlyRate.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-semibold">
                    <span>Total:</span>
                    <span>
                      {currencies.find((c) => c.id === selectedCurrencyId)
                        ?.icon || "$"}
                      {paymentTotal.toFixed(2)}{" "}
                      {currencies.find((c) => c.id === selectedCurrencyId)
                        ?.iso || ""}
                    </span>
                  </div>
                </div>
              )}

            <div className="flex gap-2 pt-4">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setShowPaymentModal(false);
                  setPaymentHoursInput("");
                  setPaymentHourlyRateInput("");
                }}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={async () => {
                  if (!conversationId || !user || !job || paymentPending)
                    return;
                  if (!selectedCurrencyId) {
                    addToast({
                      title: "Currency required",
                      description: "Please select a currency.",
                      variant: "error",
                    });
                    return;
                  }
                  const hours = parseFloat(paymentHoursInput) || 0;
                  if (isNaN(hours) || hours <= 0) {
                    addToast({
                      title: "Invalid hours",
                      description: "Please enter a valid number of hours.",
                      variant: "error",
                    });
                    return;
                  }
                  const rate =
                    parseFloat(paymentHourlyRateInput) ||
                    priceOffer ||
                    job.offered_hourly_rate ||
                    0;
                  if (isNaN(rate) || rate <= 0) {
                    addToast({
                      title: "Invalid hourly rate",
                      description: "Please enter a valid hourly rate.",
                      variant: "error",
                    });
                    return;
                  }
                  setPaymentPending(true);
                  try {
                    const vatRate = 0.18;
                    const subtotal = hours * rate;
                    const vat = subtotal * vatRate;
                    const total = subtotal + vat;
                    const { data: paymentData, error: paymentError } =
                      await supabase
                        .from("payments")
                        .insert({
                          job_id: job.id,
                          freelancer_id: conversation?.freelancer_id || user.id,
                          client_id: conversation?.client_id || "",
                          currency_id: selectedCurrencyId,
                          hours_worked: hours,
                          hourly_rate: rate,
                          subtotal: subtotal,
                          vat_rate: vatRate * 100,
                          vat_amount: vat,
                          total_amount: total,
                          status: "pending",
                        })
                        .select(`*, currency:currencies(id, name, iso, icon)`)
                        .single();
                    if (paymentError) throw paymentError;
                    if (paymentData) {
                      setPaymentHourlyRate(paymentData.hourly_rate);
                      setPaymentTotal(paymentData.total_amount);
                    }
                    await supabase
                      .from("job_requests")
                      .update({ stage: "Payment" })
                      .eq("id", job.id);
                    const currencyIcon =
                      currencies.find((c) => c.id === selectedCurrencyId)
                        ?.icon || "$";
                    const currencyIso =
                      currencies.find((c) => c.id === selectedCurrencyId)
                        ?.iso || "";
                    const paymentMessage = `💰 Payment Request: ${hours} hours × ${currencyIcon}${rate.toFixed(2)}/hr = ${currencyIcon}${total.toFixed(2)} ${currencyIso} (incl. VAT 18%)`;
                    await supabase
                      .from("messages")
                      .insert({
                        conversation_id: conversationId,
                        sender_id: user.id,
                        body: paymentMessage,
                      });
                    setShowPaymentModal(false);
                    setPaymentHoursInput("");
                    setPaymentHourlyRateInput("");
                    addToast({
                      title: "Payment request sent",
                      description: `Payment request of ${currencyIcon}${total.toFixed(2)} ${currencyIso} has been sent.`,
                    });
                  } catch (error) {
                    console.error("Error creating payment:", error);
                    addToast({
                      title: "Error",
                      description: "Failed to create payment request.",
                      variant: "error",
                    });
                  } finally {
                    setPaymentPending(false);
                  }
                }}
                disabled={
                  paymentPending ||
                  !paymentHoursInput ||
                  parseFloat(paymentHoursInput) <= 0
                }
              >
                {paymentPending ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  "Create Payment Request"
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showRevisePriceModal}
        onOpenChange={setShowRevisePriceModal}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revise Price Offer</DialogTitle>
            <DialogDescription>
              Send a new hourly rate offer to the client
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label htmlFor="revise-price-input">New Hourly Rate ($)</Label>
              <Input
                id="revise-price-input"
                type="number"
                placeholder="e.g., 25"
                value={priceOfferInput}
                onChange={(e) => setPriceOfferInput(e.target.value)}
                min="1"
                className="mt-2"
              />
            </div>
            <div className="flex gap-2 pt-4">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setShowRevisePriceModal(false);
                  setPriceOfferInput("");
                }}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={async () => {
                  if (
                    !conversationId ||
                    !user ||
                    !priceOfferInput ||
                    !job ||
                    priceOfferPending
                  )
                    return;
                  const offerAmount = parseInt(priceOfferInput);
                  if (isNaN(offerAmount) || offerAmount < 1) {
                    addToast({
                      title: "Invalid amount",
                      description: "Please enter a valid hourly rate.",
                      variant: "error",
                    });
                    return;
                  }
                  setPriceOfferPending(true);
                  try {
                    await supabase
                      .from("job_requests")
                      .update({
                        offered_hourly_rate: offerAmount,
                        price_offer_status: "pending",
                        stage: "Price Offer",
                      })
                      .eq("id", job.id);
                    const priceMessage = `💰 Price Offer: $${offerAmount}/hour`;
                    await supabase
                      .from("messages")
                      .insert({
                        conversation_id: conversationId,
                        sender_id: user.id,
                        body: priceMessage,
                      });
                    setPriceOffer(offerAmount);
                    setPriceOfferInput("");
                    setShowRevisePriceModal(false);
                    addToast({
                      title: "Price offer sent",
                      description: `Your new offer of $${offerAmount}/hour has been sent.`,
                    });
                  } catch (error) {
                    console.error("Error sending price offer:", error);
                    addToast({
                      title: "Error",
                      description: "Failed to send price offer.",
                      variant: "error",
                    });
                  } finally {
                    setPriceOfferPending(false);
                  }
                }}
                disabled={priceOfferPending || !priceOfferInput}
              >
                {priceOfferPending ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  "Send New Offer"
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
