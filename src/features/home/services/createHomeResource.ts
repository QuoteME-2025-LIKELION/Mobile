import type {
  HomeData,
  MyProfile,
  FeedGroup,
  MyQuote,
  FeedItem,
} from "../types/homeTypes";
import type { RequestOptions } from "@/api/createApiClient";
import { loadUnreadNotificationCount } from "@/features/notifications/services/notificationApi";
import { loadGroupFriends, loadTagRequests } from "./feedActions";
type Request = <T>(
  path: string,
  options?: Omit<RequestOptions, "token">
) => Promise<T>;
type QuoteList = {
  myQuotes: {
    id: number;
    content: string;
    authorNickname: string;
    birthYear: string | null;
    taggedNicknames?: string[] | null;
    isBookmarked?: boolean;
  }[];
  otherQuotes: {
    id: number;
    content: string;
    authorNickname: string;
    authorBirthYear?: string | null;
    authorIntroduction?: string | null;
    authorProfileImage?: string | null;
    timeAgo?: string;
    taggedNicknames?: string[] | null;
    isBookmarked?: boolean;
    isAiGenerated?: boolean;
    myTagStatus?: "TAGGED" | "REQUESTED" | "NONE";
    tags?: { memberId: number; nickname?: string }[] | null;
  }[];
  unwrittenMembers: {
    memberId: number;
    pokedToday?: boolean;
    nickname: string;
    profileImage?: string | null;
  }[];
};
type ArchiveQuote = {
  id: number;
  content: string;
  authorName?: string;
  authorNickname?: string;
  authorBirthYear?: number | null;
  isBookmarked?: boolean;
  tags?: { nickname: string }[];
  taggedMemberNames?: string[];
  taggedMembers?: string[];
};
export type HomeSnapshot = {
  status: "idle" | "loading" | "success" | "error";
  data: HomeData | null;
  ownQuoteError?: boolean;
  pokeError?: boolean;
  refreshing?: boolean;
  refreshError?: boolean;
  groupId: number | null;
  date: string;
};
// 피드 조회와 콕 제한은 기기 시간대와 무관하게 한국 자정에 갱신한다.
const KST_OFFSET = 9 * 60 * 60 * 1000;
export function kstDateKey(date = new Date()) {
  return new Date(date.getTime() + KST_OFFSET).toISOString().slice(0, 10);
}
export function untilKstMidnight(date: Date) {
  const day = 24 * 60 * 60 * 1000;
  return day - ((date.getTime() + KST_OFFSET) % day);
}
function parseProfile(value: MyProfile): MyProfile {
  if (
    !value ||
    !Number.isSafeInteger(value.id) ||
    value.id <= 0 ||
    typeof value.nickname !== "string" ||
    typeof value.profileCompleted !== "boolean"
  )
    throw new Error("Invalid profile");
  return {
    ...value,
    introduction: value.introduction ?? "",
    profileImage: value.profileImage ?? null,
  };
}
function parseTags(value: unknown): string[] {
  if (value == null) return [];
  if (!Array.isArray(value) || value.some((tag) => typeof tag !== "string"))
    throw new Error("Invalid quote tags");
  return value;
}
export function mapQuoteList(
  value: QuoteList,
  myId: number
): { myQuote: MyQuote | null; items: FeedItem[] } {
  if (
    !value ||
    !Array.isArray(value.myQuotes) ||
    !Array.isArray(value.otherQuotes) ||
    !Array.isArray(value.unwrittenMembers)
  )
    throw new Error("Invalid quote list");
  const mine = value.myQuotes[0];
  if (
    mine &&
    (!Number.isSafeInteger(mine.id) ||
      typeof mine.content !== "string" ||
      typeof mine.authorNickname !== "string")
  )
    throw new Error("Invalid own quote");
  if (
    value.unwrittenMembers.some(
      (m) =>
        !Number.isSafeInteger(m.memberId) ||
        m.memberId <= 0 ||
        typeof m.nickname !== "string"
    )
  )
    throw new Error("Invalid unwritten member");
  const myQuote = mine
    ? {
        id: mine.id,
        content: mine.content,
        nickname: mine.authorNickname,
        birthYear: mine.birthYear,
        tags: parseTags(mine.taggedNicknames),
        ...(typeof mine.isBookmarked === "boolean" && {
          isBookmarked: mine.isBookmarked,
        }),
      }
    : null;
  const items: FeedItem[] = value.otherQuotes.map((quote) => ({
    id: quote.id,
    nickname: quote.authorNickname,
    ...(quote.authorBirthYear != null && { birthYear: quote.authorBirthYear }),
    introduction: quote.authorIntroduction ?? undefined,
    profileImage: quote.authorProfileImage ?? undefined,
    content: quote.content,
    tags: parseTags(
      quote.tags?.every((tag) => typeof tag.nickname === "string")
        ? quote.tags.map((tag) => tag.nickname)
        : quote.taggedNicknames
    ),
    timeAgo: quote.timeAgo,
    isAiGenerated: quote.isAiGenerated === true,
    ...(typeof quote.isBookmarked === "boolean" && {
      isBookmarked: quote.isBookmarked,
    }),
    tagStatus:
      quote.myTagStatus === "TAGGED" ||
      quote.tags?.some((tag) => tag.memberId === myId)
        ? "TAGGED"
        : "LOADING",
  }));
  for (const item of items)
    if (
      !Number.isSafeInteger(item.id) ||
      typeof item.content !== "string" ||
      typeof item.nickname !== "string"
    )
      throw new Error("Invalid quote");
  items.push(
    ...value.unwrittenMembers
      .filter((m) => m.memberId !== myId)
      .map((m) => ({
        id: m.memberId,
        memberId: m.memberId,
        pokedToday:
          typeof m.pokedToday === "boolean" ? m.pokedToday : undefined,
        nickname: m.nickname,
        profileImage: m.profileImage ?? undefined,
        content: null,
        tags: [],
      }))
  );
  return { myQuote, items };
}
// 홈과 날짜별 피드를 조회하고 이전 요청 응답이 최신 목록을 덮어쓰지 않게 한다.
export function createHomeResource(request: Request, fixedDate?: string) {
  let snapshot: HomeSnapshot = {
    status: "idle",
    data: null,
    groupId: null,
    date: fixedDate ?? kstDateKey(),
  };
  let sequence = 0;
  let controller: AbortController | null = null;
  const listeners = new Set<() => void>();
  const emit = (next: HomeSnapshot) => {
    snapshot = next;
    listeners.forEach((fn) => fn());
  };
  // 카드별 추가 조회가 느려도 먼저 받은 명언과 북마크는 바로 사용할 수 있다.
  function loadCardActions(signal: AbortSignal) {
    const { data, groupId, date } = snapshot;
    if (!data || signal.aborted) return;
    if (
      groupId !== null &&
      date === kstDateKey() &&
      data.items.some((item) => item.memberId && item.canPoke === undefined)
    ) {
      void loadGroupFriends(request, signal).then((friends) => {
        if (signal.aborted || !snapshot.data) return;
        if (!friends) {
          emit({ ...snapshot, pokeError: true });
          return;
        }
        const items = snapshot.data.items.map((item) =>
          item.memberId
            ? {
                ...item,
                canPoke:
                  item.pokedToday !== undefined && friends.has(item.memberId),
              }
            : item
        );
        emit({ ...snapshot, data: { ...snapshot.data, items } });
      });
    }
    void loadTagRequests(request, data.items, signal, (index, tagStatus) => {
      if (signal.aborted || !snapshot.data) return;
      const items = snapshot.data.items.slice();
      items[index] = { ...items[index], tagStatus };
      emit({ ...snapshot, data: { ...snapshot.data, items } });
    });
  }
  async function load(groupId = snapshot.groupId, refreshing = false) {
    const version = ++sequence;
    controller?.abort();
    const active = new AbortController();
    controller = active;
    const date = fixedDate ?? kstDateKey();
    // 같은 날짜를 당겨 새로고침할 때는 기존 목록을 화면에 남긴다.
    const retainFeed =
      refreshing && snapshot.status === "success" && snapshot.date === date;
    emit({
      ...snapshot,
      status: retainFeed ? "success" : "loading",
      groupId,
      date,
      refreshing,
      refreshError: false,
      pokeError: false,
    });
    const query = `?date=${date}${groupId === null ? "" : `&groupId=${groupId}`}`;
    try {
      const [profile, groups, quotes, unreadCount] = await Promise.all([
        request<MyProfile>("/api/profile", { signal: active.signal }),
        request<FeedGroup[]>("/api/groups/me", { signal: active.signal }),
        request<QuoteList>(`/api/quotes${query}`, { signal: active.signal }),
        loadUnreadNotificationCount(request, active.signal).catch(() => null),
      ]);
      if (version !== sequence) return;
      const currentProfile = parseProfile(profile);
      if (
        !Array.isArray(groups) ||
        groups.some(
          (g) => !Number.isSafeInteger(g.id) || typeof g.name !== "string"
        )
      )
        throw new Error("Invalid groups");
      const feed = mapQuoteList(quotes, currentProfile.id);
      const archives =
        fixedDate && !feed.myQuote?.content
          ? await request<ArchiveQuote[]>(`/api/archives?date=${date}`, {
              signal: active.signal,
            }).catch(() => null)
          : [];
      if (version !== sequence) return;
      // 날짜별 아카이브는 인증한 회원의 명언만 반환한다.
      const archiveQuote = Array.isArray(archives)
        ? archives.find(
            (quote) => typeof quote.content === "string" && quote.content.trim()
          )
        : undefined;
      const myQuote =
        !feed.myQuote?.content && archiveQuote
          ? {
              id: archiveQuote.id,
              content: archiveQuote.content,
              nickname:
                archiveQuote.authorName ??
                archiveQuote.authorNickname ??
                currentProfile.nickname,
              birthYear:
                archiveQuote.authorBirthYear == null
                  ? (feed.myQuote?.birthYear ?? null)
                  : String(archiveQuote.authorBirthYear),
              isBookmarked:
                archiveQuote.isBookmarked ?? feed.myQuote?.isBookmarked,
              tags:
                archiveQuote.tags?.map((tag) => tag.nickname) ??
                archiveQuote.taggedMemberNames ??
                archiveQuote.taggedMembers ??
                feed.myQuote?.tags ??
                [],
            }
          : feed.myQuote;
      if (groupId === null && date === kstDateKey()) {
        for (const item of feed.items)
          if (item.memberId !== undefined)
            item.canPoke = item.pokedToday !== undefined;
      }
      const data = {
        profile: currentProfile,
        groups,
        items: feed.items,
        myQuote,
        unreadCount,
      };
      emit({
        status: "success",
        data,
        groupId,
        date,
        ...(!Array.isArray(archives) && { ownQuoteError: true }),
      });
      loadCardActions(active.signal);
    } catch {
      if (version === sequence && !active.signal.aborted) {
        emit({
          ...snapshot,
          status: retainFeed ? "success" : "error",
          refreshing: false,
          refreshError: retainFeed,
        });
        // 새로고침 때 취소했던 기존 카드의 미완료 조회만 이어간다.
        if (retainFeed) loadCardActions(active.signal);
      }
    }
  }
  function reset() {
    sequence++;
    controller?.abort();
    emit({
      status: "idle",
      data: null,
      groupId: null,
      date: fixedDate ?? kstDateKey(),
    });
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    load,
    refresh: () => {
      if (!snapshot.refreshing) void load(snapshot.groupId, true);
    },
    reset,
    invalidate() {
      sequence++;
      controller?.abort();
      emit({ ...snapshot, status: "idle", data: null });
    },
  };
}
