import type { RequestOptions } from "@/api/createApiClient";
import type { FeedItem, TagRequestStatus } from "../types/homeTypes";

type Request = <T>(
  path: string,
  options: Pick<RequestOptions, "signal">
) => Promise<T>;

// 그룹에는 친구가 아닌 회원도 포함되므로 미작성 카드만 친구 목록과 대조한다.
export async function loadGroupFriends(request: Request, signal: AbortSignal) {
  try {
    const friends = await request<{ id: number }[]>(
      "/api/settings/friends-list",
      { signal }
    );
    return new Set(friends.map(({ id }) => id));
  } catch {
    return null;
  }
}

// 태그를 수락한 뒤 작성자가 지우면 피드에는 NONE이 오지만 요청 이력은 ACCEPTED로 남는다.
export async function loadTagRequests(
  request: Request,
  items: FeedItem[],
  signal: AbortSignal,
  update: (index: number, status: TagRequestStatus | "ERROR") => void
) {
  const pending = items.entries();
  async function loadNext() {
    for (const [index, item] of pending) {
      if (signal.aborted) return;
      if (item.tagStatus !== "LOADING") continue;
      let status: TagRequestStatus | "ERROR" = "ERROR";
      try {
        const result = await request<{ status: TagRequestStatus }>(
          `/api/quotes/${item.id}/my-tag-request`,
          { signal }
        );
        if (["NONE", "PENDING", "ACCEPTED", "REJECTED"].includes(result.status))
          status = result.status;
      } catch {
        // 한 명언의 조회 실패는 다른 카드의 동작을 막지 않는다.
      }
      if (!signal.aborted) update(index, status);
    }
  }
  // 친구 수만큼 요청이 동시에 나가지 않도록 제한한다.
  await Promise.all(
    Array.from({ length: Math.min(4, items.length) }, loadNext)
  );
}
