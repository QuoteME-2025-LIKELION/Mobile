import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { session } from "@/features/auth/services/session";
import { ApiError } from "@/api/createApiClient";
import type { FeedItem, MyQuote } from "../types/homeTypes";
import { AppState, BackHandler } from "react-native";
import { localDateKey } from "../services/createHomeResource";
import { usePokes } from "./usePokes";
import { createDatedHomeResource, homeResource } from "../stores/homeResource";
import { useHomeData } from "../stores/useHomeData";
// 홈과 날짜별 피드의 데이터 조회 및 카드 동작을 관리한다.
export function useHomeFeed(feedDate?: string) {
  const [resource] = useState(() =>
    feedDate ? createDatedHomeResource(feedDate) : homeResource
  );
  const state = useHomeData(resource);
  useEffect(() => {
    if (resource === homeResource) return;
    return resource.reset;
  }, [resource]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [actionToast, setActionToast] = useState("");
  const getPokeAction = usePokes(state, setActionToast);
  const [tagTarget, setTagTarget] = useState<FeedItem | null>(null);
  const [tagPending, setTagPending] = useState(false);
  const tagSaving = useRef(false);
  const pendingBookmarks = useRef(new Set<number>());
  const [bookmarkPendingIds, setBookmarkPendingIds] = useState<number[]>([]);
  useFocusEffect(
    useCallback(() => {
      void resource.load();
      let today = localDateKey();
      let timer: ReturnType<typeof setTimeout>;
      function checkDate() {
        clearTimeout(timer);
        const now = new Date();
        const next = localDateKey(now);
        if (next !== today) {
          today = next;
          void resource.load();
        }
        const midnight = new Date(now);
        midnight.setHours(24, 0, 0, 0);
        timer = setTimeout(checkDate, midnight.getTime() - now.getTime());
      }
      checkDate();
      const subscription = AppState.addEventListener("change", (next) => {
        if (next === "active") checkDate();
      });
      return () => {
        clearTimeout(timer);
        subscription.remove();
      };
    }, [resource])
  );
  const closeMenus = () => {
    setFilterOpen(false);
    setTagMenuOpen(false);
  };
  useEffect(() => {
    if (!filterOpen) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setFilterOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [filterOpen]);
  async function toggleBookmark(quote: MyQuote | FeedItem) {
    if (pendingBookmarks.current.has(quote.id)) return;
    pendingBookmarks.current.add(quote.id);
    setBookmarkPendingIds([...pendingBookmarks.current]);
    try {
      await session.request(`/api/quotes/${quote.id}/bookmark`, {
        method: quote.isBookmarked ? "DELETE" : "POST",
        ignoreResponseBody: true,
      });
      await resource.load();
    } catch {
      setActionToast("북마크를 변경하지 못했어요.");
    } finally {
      pendingBookmarks.current.delete(quote.id);
      setBookmarkPendingIds([...pendingBookmarks.current]);
    }
  }

  async function requestTag() {
    if (!tagTarget || tagSaving.current) return;
    const current = state.data?.items.find(
      (item) => item.content !== null && item.id === tagTarget.id
    );
    if (current?.tagStatus !== "NONE" && current?.tagStatus !== "REJECTED") {
      setTagTarget(null);
      return;
    }
    tagSaving.current = true;
    setTagPending(true);
    try {
      await session.request(`/api/quotes/${tagTarget.id}/tag-request`, {
        method: "POST",
        ignoreResponseBody: true,
      });
      setActionToast("태그가 요청되었습니다.");
      await resource.load();
    } catch (error) {
      const duplicate =
        error instanceof ApiError &&
        (error.status === 409 ||
          error.code === "400-1" ||
          error.code === "400-2");
      setActionToast(
        duplicate ? "이미 태그를 요청했습니다." : "태그 요청에 실패했습니다."
      );
      if (duplicate) resource.refresh();
    } finally {
      tagSaving.current = false;
      setTagPending(false);
      setTagTarget(null);
    }
  }

  return {
    status: state.status,
    ownQuoteError: state.ownQuoteError,
    pokeError: state.pokeError,
    refreshing: Boolean(state.refreshing),
    refreshError: Boolean(state.refreshError),
    refresh: resource.refresh,
    date: state.date,
    profile: state.data?.profile ?? null,
    myQuote: state.data?.myQuote ?? null,
    items: state.data?.items ?? [],
    groups: state.data?.groups ?? [],
    selectedGroupId: state.groupId,
    hasUnreadNotifications: (state.data?.unreadCount ?? 0) > 0,
    actionToast,
    clearActionToast: () => setActionToast(""),
    bookmarkPendingIds,
    toggleBookmark,
    getPokeAction,
    showTagInfo: setActionToast,
    tagTarget,
    tagPending,
    requestTag,
    openTagRequest: setTagTarget,
    closeTagRequest: () => {
      if (!tagSaving.current) setTagTarget(null);
    },
    editTags: () => {
      const quote = state.data?.myQuote;
      if (!quote) return;
      closeMenus();
      router.push({
        pathname: "/quote-tags",
        params: { date: state.date, quoteId: String(quote.id), from: "feed" },
      });
    },
    drawerOpen,
    tagMenuOpen,
    setTagMenuOpen,
    filterOpen,
    closeMenus,
    retry: () => {
      void resource.load();
    },
    openArchive: () => {
      closeMenus();
      router.push("/archive");
    },
    openNotifications: () => {
      closeMenus();
      router.push("/notification");
    },
    openCreateGroup: () => {
      closeMenus();
      router.push("/friend-group/create");
    },
    openDrawer: () => {
      closeMenus();
      setDrawerOpen(true);
    },
    closeDrawer: () => setDrawerOpen(false),
    closeFilter: () => setFilterOpen(false),
    closeTags: () => setTagMenuOpen(false),
    toggleFilter: () => {
      setTagMenuOpen(false);
      setFilterOpen((value) => !value);
    },
    selectGroup: (id: number | null) => {
      closeMenus();
      void resource.load(id);
    },
  };
}
