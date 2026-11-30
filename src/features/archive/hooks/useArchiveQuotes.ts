import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { session } from "@/features/auth/services/session";
import { archiveDateKey } from "../utils/archiveDate";
import {
  getArchivePath,
  getArchiveQuotes,
  type ArchiveQuote,
  type ArchiveTab,
} from "../services/archiveApi";

type Result = { path: string; quotes: ArchiveQuote[] };

export function useArchiveQuotes(
  tab: ArchiveTab,
  selection: { date: Date; month: Date }
) {
  const month = archiveDateKey(selection.month).slice(0, 7);
  const path = getArchivePath(tab, selection.date, month);
  const [result, setResult] = useState<Result>();
  const [failedPath, setFailedPath] = useState("");
  const [toast, setToast] = useState("");
  const [revision, setRevision] = useState(0);
  const [refreshPath, setRefreshPath] = useState("");
  const activeLoad = useRef<AbortController | null>(null);
  const pendingBookmarks = useRef(new Set<number>());
  const [bookmarkPendingIds, setBookmarkPendingIds] = useState<number[]>([]);

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      activeLoad.current = controller;
      setFailedPath("");
      void getArchiveQuotes(path, controller.signal)
        .then((quotes) => {
          if (!controller.signal.aborted) setResult({ path, quotes });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setFailedPath(path);
          setToast("아카이브 정보를 불러오지 못했어요.");
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setRefreshPath("");
          }
        });
      return () => {
        controller.abort();
        if (activeLoad.current === controller) activeLoad.current = null;
      };
      // 같은 경로에서도 새로고침과 북마크 변경 후 다시 조회한다.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [path, revision])
  );

  const current = result?.path === path ? result : undefined;
  const quotes = current?.quotes ?? [];

  async function toggleBookmark(quote: ArchiveQuote) {
    const pending = pendingBookmarks.current;
    if (pending.has(quote.id)) return;
    pending.add(quote.id);
    setBookmarkPendingIds([...pending]);
    try {
      await session.request(`/api/quotes/${quote.id}/bookmark`, {
        method: quote.isBookmarked ? "DELETE" : "POST",
        ignoreResponseBody: true,
      });
      activeLoad.current?.abort();
      setResult((previous) => {
        if (!previous) return previous;
        const quotes =
          quote.isBookmarked &&
          previous.path.startsWith("/api/archives/bookmarks?")
            ? previous.quotes.filter(({ id }) => id !== quote.id)
            : previous.quotes.map((item) =>
                item.id === quote.id
                  ? { ...item, isBookmarked: !quote.isBookmarked }
                  : item
              );
        return { ...previous, quotes };
      });
      setRevision((previous) => previous + 1);
    } catch {
      setToast("북마크를 변경하지 못했어요.");
    } finally {
      pending.delete(quote.id);
      setBookmarkPendingIds([...pending]);
    }
  }

  return {
    quotes:
      tab === "mine"
        ? quotes.filter((quote) => quote.createdAt.slice(0, 7) === month)
        : quotes,
    loading: !current && failedPath !== path,
    loaded: Boolean(current),
    refreshing: refreshPath === path,
    refresh: () => {
      setRefreshPath(path);
      setRevision((previous) => previous + 1);
    },
    toggleBookmark,
    bookmarkPendingIds,
    toast,
    closeToast: () => setToast(""),
  };
}
