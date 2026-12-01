import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { session } from "@/features/auth/services/session";
import type {
  NotificationCategory,
  NotificationItem,
} from "../constants/notificationTypes";
import { loadNotifications } from "../services/notificationApi";
import { getNotificationFeedDate } from "../utils/getNotificationFeedDate";

import { localDateKey } from "@/features/home/services/createHomeResource";
import { loadOwnQuotes } from "@/features/quote-tags/services/quoteTagsApi";

function openQuoteTags(date: string, quoteId: number) {
  router.push({
    pathname: "/quote-tags",
    params: { date, quoteId: String(quoteId) },
  });
}

// 필터별 알림 목록을 조회하고 읽음 처리 후 대상 화면을 연다.
export function useNotifications() {
  const [filter, setFilter] = useState<NotificationCategory | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullActive = useRef(false);
  const readIds = useRef(new Set<number>());
  const [toast, setToast] = useState("");
  const [result, setResult] = useState<{
    filter: NotificationCategory | null;
    attempt: number;
    items: NotificationItem[] | null;
  } | null>(null);
  const pendingItems = useRef(new Set<number>());
  const lifetime = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const finish = (items: NotificationItem[] | null) => {
      if (controller.signal.aborted) return;
      if (!items) setToast("알림을 불러오지 못했어요.");
      pullActive.current = false;
      setRefreshing(false);
      setResult((previous) => {
        if (
          !items &&
          previous?.filter === filter &&
          previous.attempt === attempt &&
          previous.items
        )
          return previous;
        return {
          filter,
          attempt,
          items:
            items?.map((item) =>
              readIds.current.has(item.id) ? { ...item, isRead: true } : item
            ) ?? null,
        };
      });
    };
    void loadNotifications(session.request, filter, controller.signal).then(
      finish,
      () => finish(null)
    );
    return () => controller.abort();
  }, [filter, attempt, refresh]);

  // 다시 같은 필터를 선택해도 이전 조회의 목록과 실패 상태는 사용하지 않는다.
  const current =
    result?.filter === filter && result.attempt === attempt ? result : null;

  async function openItem(item: NotificationItem) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || pendingItems.current.has(item.id)) return;
    pendingItems.current.add(item.id);
    try {
      if (!item.isRead) {
        try {
          await session.request(`/api/notifications/${item.id}/read`, {
            method: "PATCH",
            signal,
          });
          if (signal.aborted) return;
          readIds.current.add(item.id);
          setResult((previous) =>
            previous?.items
              ? {
                  ...previous,
                  items: previous.items.map((entry) =>
                    entry.id === item.id ? { ...entry, isRead: true } : entry
                  ),
                }
              : previous
          );
          setRefresh((value) => value + 1);
        } catch {
          if (!signal.aborted) setToast("알림을 읽음 처리하지 못했어요.");
          return;
        }
      }
      if (item.kind === "writing") {
        const date = localDateKey();
        try {
          const quotes = await loadOwnQuotes(session.request, date, signal);
          if (signal.aborted) return;
          const written = quotes.find(
            ({ content }) => typeof content === "string" && content.trim()
          );
          if (written) openQuoteTags(date, written.id);
          else router.push("/write");
        } catch {
          if (!signal.aborted) setToast("오늘의 명언을 확인하지 못했어요.");
        }
        return;
      }
      if (item.category === "GROUP" || item.category === "FRIEND") {
        router.push("/friend-group/add");
        return;
      }
      if (item.kind === "tag-request") {
        const date = getNotificationFeedDate(item.quoteDate);
        if (date && item.targetId != null) openQuoteTags(date, item.targetId);
        else router.push("/home");
      } else if (item.category === "TAG") {
        const date = getNotificationFeedDate(item.quoteDate);
        router.push(
          date ? { pathname: "/notification-feed", params: { date } } : "/home"
        );
      }
    } finally {
      pendingItems.current.delete(item.id);
    }
  }

  return {
    filter,
    refreshing,
    refresh: () => {
      if (pullActive.current) return;
      pullActive.current = true;
      setRefreshing(true);
      setRefresh((value) => value + 1);
    },
    notifications: current?.items ?? [],
    toast,
    loading: current === null,
    error: current !== null && current.items === null,
    selectFilter: (value: NotificationCategory | null) => {
      const next = filter === value ? null : value;
      if (next === filter) return;
      pullActive.current = false;
      setRefreshing(false);
      setFilter(next);
      setAttempt((current) => current + 1);
    },
    openItem,
    closeToast: () => setToast(""),
    close: () => (router.canGoBack() ? router.back() : router.replace("/home")),
  };
}
