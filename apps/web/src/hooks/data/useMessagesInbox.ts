import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { prefetchChatLinkPreviews } from "@/lib/chatLinkPreviewApi";
import { queryKeys } from "./keys";
import {
  fetchMessagesInbox,
  type InboxConversation,
} from "./messagesInboxApi";
import { readInboxCache, writeInboxCache } from "@/lib/messagesCache";

export type { InboxConversation };

export function useMessagesInbox(
  userId: string | undefined,
  role: string | undefined,
  realtime = true,
) {
  const queryClient = useQueryClient();
  const inboxKey = queryKeys.messagesInbox(userId, role);
  const warmedConversationKey = useRef("");

  const query = useQuery({
    queryKey: inboxKey,
    enabled: Boolean(userId && role),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    placeholderData: () => {
      if (!userId || !role) return undefined;
      const cached = readInboxCache<InboxConversation[]>(userId, role);
      return cached ?? undefined;
    },
    queryFn: async () => {
      const rows = await fetchMessagesInbox(userId!);
      if (userId && role) writeInboxCache(userId, role, rows);
      return rows;
    },
  });

  useEffect(() => {
    const rows = query.data;
    if (!rows?.length) return;
    prefetchChatLinkPreviews(
      rows.slice(0, 40).map((row) => row.last_message?.body),
    );
    const warmIds = rows.slice(0, 12).map((row) => row.id);
    const warmKey = warmIds.join(",");
    if (!warmKey || warmedConversationKey.current === warmKey) return;
    warmedConversationKey.current = warmKey;
    void supabase
      .from("messages")
      .select("body")
      .in("conversation_id", warmIds)
      .order("created_at", { ascending: false })
      .limit(warmIds.length * 28)
      .then(({ data }) => {
        prefetchChatLinkPreviews((data ?? []).map((row) => row.body));
      });
  }, [query.data]);

  useEffect(() => {
    if (!userId || !role || !realtime) return;

    const channel = supabase
      .channel(`messages-inbox-${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        () => {
          void queryClient.invalidateQueries({ queryKey: inboxKey });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        () => {
          void queryClient.invalidateQueries({ queryKey: inboxKey });
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversations" },
        () => {
          void queryClient.invalidateQueries({ queryKey: inboxKey });
        },
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR") {
          console.warn("[useMessagesInbox] realtime channel error");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, role, realtime, queryClient, inboxKey]);

  return query;
}
