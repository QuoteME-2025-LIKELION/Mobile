import { useEffect, useState } from "react";
import { router } from "expo-router";
import { session } from "@/features/auth/services/session";

type Notice = {
  id: number;
  title: string;
  content?: string | null;
  createDate: string | null;
  important: boolean;
};

const NEWS_PAGE_SIZE = 3;

export function useNotices() {
  const [visibleCount, setVisibleCount] = useState(NEWS_PAGE_SIZE);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [result, setResult] = useState<Notice[] | "error">();

  useEffect(() => {
    const controller = new AbortController();
    const finish = (value: Notice[] | "error") => {
      if (controller.signal.aborted) return;
      setRefreshing(false);
      setRefreshError(value === "error");
      setResult((previous) =>
        value === "error" && Array.isArray(previous) ? previous : value
      );
    };
    void session
      .request<Notice[]>("/api/notices", {
        signal: controller.signal,
      })
      .then(
        (items) => finish(Array.isArray(items) ? items : "error"),
        () => finish("error")
      );
    return () => controller.abort();
  }, [attempt]);

  const items = Array.isArray(result) ? result : [];
  const important = items.filter((item) => item.important);
  const news = items.filter((item) => !item.important);
  return {
    important,
    news: news.slice(0, visibleCount),
    hasMore: visibleCount < news.length,
    loading: result === undefined,
    error: result === "error",
    refreshError,
    refreshing,
    more: () => setVisibleCount((current) => current + NEWS_PAGE_SIZE),
    retry: () => {
      if (refreshing) return;
      setRefreshing(true);
      setRefreshError(false);
      if (result === "error") setResult(undefined);
      setAttempt((value) => value + 1);
    },
    goBack: () =>
      router.canGoBack() ? router.back() : router.replace("/home"),
  };
}
