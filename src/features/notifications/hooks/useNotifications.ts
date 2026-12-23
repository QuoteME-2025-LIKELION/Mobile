import { useEffect, useRef, useState } from "react";
import { router, useIsFocused } from "expo-router";
import { session } from "@/features/auth/services/session";
import type {
  NotificationCategory,
  NotificationItem,
} from "../constants/notificationTypes";
import { loadNotifications } from "../services/notificationApi";
import { openNotificationDestination } from "../services/openNotificationDestination";

// 필터별 알림 목록을 조회하고 읽음 처리 후 대상 화면을 연다.
export function useNotifications() {
  const focused = useIsFocused();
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
    if (!focused) return;
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, [focused]);

  useEffect(() => {
    if (!focused) return;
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
  }, [focused, filter, attempt, refresh]);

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
      try {
        const opened = await openNotificationDestination(item, signal);
        if (!opened && !signal.aborted && item.category === "GROUP") {
          setToast("그룹을 열 수 없어요.");
        }
      } catch {
        if (!signal.aborted) {
          setToast(
            item.category === "GROUP"
              ? "그룹을 불러오지 못했어요."
              : "오늘의 명언을 확인하지 못했어요."
          );
        }
      }
    } finally {
      pendingItems.current.delete(item.id);
    }
  }

  return {
    filter,
    refreshing,
    refreshCount: refresh,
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
    openSettings: () => router.push("/notification-setting"),
    closeToast: () => setToast(""),
    close: () => (router.canGoBack() ? router.back() : router.replace("/home")),
  };
}
