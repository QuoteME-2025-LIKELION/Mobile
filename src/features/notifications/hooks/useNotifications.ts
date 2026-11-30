import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { session } from "@/features/auth/services/session";
import type {
  NotificationCategory,
  NotificationItem,
} from "../constants/notificationTypes";
import { loadNotifications } from "../services/notificationApi";
import { getNotificationFeedDate } from "../utils/getNotificationFeedDate";

export function useNotifications({
  hasWrittenToday = false,
}: { hasWrittenToday?: boolean } = {}) {
  const [filter, setFilter] = useState<NotificationCategory | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [toast, setToast] = useState("");
  const [result, setResult] = useState<{
    filter: NotificationCategory | null;
    attempt: number;
    items: NotificationItem[] | null;
  } | null>(null);
  const pendingReads = useRef(new Set<number>());
  const lifetime = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const finish = (items: NotificationItem[] | null) => {
      if (!controller.signal.aborted) setResult({ filter, attempt, items });
    };
    void loadNotifications(session.request, filter, controller.signal).then(
      finish,
      () => finish(null)
    );
    return () => controller.abort();
  }, [filter, attempt]);

  const current =
    result?.filter === filter && result.attempt === attempt ? result : null;

  async function openItem(item: NotificationItem) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || pendingReads.current.has(item.id)) return;
    if (!item.isRead) {
      pendingReads.current.add(item.id);
      try {
        await session.request(`/api/notifications/${item.id}/read`, {
          method: "PATCH",
          signal,
        });
        if (signal.aborted) return;
        setAttempt((value) => value + 1);
      } catch {
        if (!signal.aborted) setToast("알림을 읽음 처리하지 못했어요.");
        return;
      } finally {
        pendingReads.current.delete(item.id);
      }
    }
    if (item.kind === "writing") {
      if (hasWrittenToday) {
        setToast("작성한 명언의 태그 수정은 준비 중이에요.");
        return;
      }
      router.push("/write");
      return;
    }
    if (item.category === "GROUP" || item.category === "FRIEND") {
      router.push("/friend-group/add");
      return;
    }
    if (item.kind === "tag-request") {
      setToast("태그 요청 확인은 준비 중이에요.");
    } else if (item.category === "TAG") {
      const date = getNotificationFeedDate(item.quoteDate);
      router.push(
        date ? { pathname: "/notification-feed", params: { date } } : "/home"
      );
    }
  }

  return {
    filter,
    notifications: current?.items ?? [],
    toast,
    loading: current === null,
    error: current !== null && current.items === null,
    selectFilter: (value: NotificationCategory | null) => {
      const next = filter === value ? null : value;
      if (next === filter) return;
      setFilter(next);
      setAttempt((current) => current + 1);
    },
    openItem,
    closeToast: () => setToast(""),
    close: () => (router.canGoBack() ? router.back() : router.replace("/home")),
    retry: () => setAttempt((value) => value + 1),
  };
}
