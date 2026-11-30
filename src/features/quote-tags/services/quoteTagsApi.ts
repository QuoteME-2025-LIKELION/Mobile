import type { RequestOptions } from "@/api/createApiClient";
import { parseFriends } from "@/features/write/services/createFriendsResource";
import type { WriteFriend } from "@/features/write/types/writeTypes";
import type { MyQuote } from "@/features/home/types/homeTypes";

type Request = <T>(
  path: string,
  options?: Omit<RequestOptions, "token">
) => Promise<T>;

type Tag = {
  memberId: number;
  nickname: string;
  profileImage?: string | null;
};

type OwnQuote = {
  id: number;
  content: string;
  authorNickname: string;
  birthYear: string | null;
  taggedNicknames?: string[];
  tags?: Tag[];
  isBookmarked?: boolean;
};

type TagRequest = {
  requestId: number;
  requesterId: number;
  requesterName: string;
};

export async function loadOwnQuotes(
  request: Request,
  date: string,
  signal: AbortSignal
) {
  const { myQuotes } = await request<{ myQuotes: OwnQuote[] }>(
    `/api/quotes?date=${date}`,
    { signal }
  );
  if (!Array.isArray(myQuotes)) throw new Error("Invalid myQuotes response");
  return myQuotes;
}

export async function loadQuoteTags(
  request: Request,
  date: string,
  quoteId: number,
  signal: AbortSignal
) {
  const quotes = await loadOwnQuotes(request, date, signal);
  let quote = quotes.find((item) => item.id === quoteId);
  if (!quote?.content) {
    const archives = await request<
      {
        id: number;
        content: string;
        authorName: string;
        authorBirthYear: number | null;
        taggedMemberNames?: string[];
        isBookmarked?: boolean;
        tags?: Tag[];
      }[]
    >(`/api/archives?date=${date}`, { signal });
    const archived = archives.find((item) => item.id === quoteId);
    if (archived) {
      quote = {
        ...archived,
        authorNickname: archived.authorName,
        birthYear:
          archived.authorBirthYear == null
            ? null
            : String(archived.authorBirthYear),
        taggedNicknames: archived.taggedMemberNames,
      };
    }
  }
  if (!quote) return null;

  const [friends, profile, requests] = await Promise.all([
    request<unknown>("/api/settings/friends-list", { signal }).then(
      parseFriends
    ),
    request<{ id: number }>("/api/profile", { signal }),
    request<TagRequest[]>(`/api/quotes/${quoteId}/requests`, { signal }),
  ]);
  const tags = quote.tags;
  const card: MyQuote = {
    id: quote.id,
    content: quote.content,
    nickname: quote.authorNickname,
    birthYear: quote.birthYear,
    isBookmarked: quote.isBookmarked,
    tags: tags?.map(({ nickname }) => nickname) ?? quote.taggedNicknames ?? [],
  };
  const candidates = new Map<number, WriteFriend>(
    friends.map((friend) => [friend.id, friend])
  );
  for (const tag of tags ?? []) {
    candidates.set(tag.memberId, {
      ...candidates.get(tag.memberId),
      id: tag.memberId,
      nickname: tag.nickname,
      profileImage: tag.profileImage ?? undefined,
    });
  }
  for (const { requesterId, requesterName } of requests) {
    const candidate = candidates.get(requesterId);
    candidates.set(requesterId, {
      ...candidate,
      id: requesterId,
      nickname: candidate?.nickname ?? requesterName,
    });
  }
  candidates.delete(profile.id);
  return {
    card,
    requests,
    canSave: Array.isArray(tags),
    selectedIds: (tags ?? [])
      .map(({ memberId }) => memberId)
      .filter((id) => id !== profile.id),
    candidates: [...candidates.values()],
  };
}

export async function saveQuoteTags(
  request: Request,
  quoteId: number,
  selectedIds: number[],
  requests: TagRequest[],
  signal: AbortSignal
) {
  const selected = new Set(selectedIds);
  for (const { requestId, requesterId } of requests) {
    if (selected.has(requesterId)) {
      await request(`/api/quotes/requests/${requestId}/accept`, {
        method: "POST",
        signal,
      });
    }
  }
  await request(`/api/quotes/${quoteId}/tags`, {
    method: "PATCH",
    body: { taggedMemberIds: [...selected] },
    signal,
  });
}
