import { useEffect, useSyncExternalStore } from "react";
import { ApiError } from "@/api/createApiClient";
import { session } from "@/features/auth/services/session";
import { dailyPokes } from "../stores/dailyPokes";
import { kstDateKey, type HomeSnapshot } from "../services/createHomeResource";
import type { FeedItem } from "../types/homeTypes";

const pokeErrors = new Map([
  ["SELF_POKE", "자신에게는 콕을 보낼 수 없어요."],
  ["NOT_FRIEND", "친구에게만 콕을 보낼 수 있어요."],
  ["BLOCKED_MEMBER", "차단을 해제한 뒤 콕을 보낼 수 있어요."],
  ["MEMBER_NOT_FOUND", "회원을 찾을 수 없어요."],
  ["RECEIVER_ALREADY_WROTE", "상대가 오늘 명언을 이미 작성했어요."],
]);

export function usePokes(
  feed: HomeSnapshot,
  notify: (message: string) => void,
  refresh: () => void
) {
  const { data, date } = feed;
  const sender = data?.profile.id;
  const isToday = date === kstDateKey();
  const eligible =
    feed.status === "success" &&
    isToday &&
    data?.items.some((item) => item.canPoke);
  const history = useSyncExternalStore(
    dailyPokes.subscribe,
    dailyPokes.getSnapshot,
    dailyPokes.getSnapshot
  );
  useEffect(() => {
    if (sender && eligible) dailyPokes.startDay(sender, date);
  }, [sender, date, eligible]);

  return (item: FeedItem) => {
    const receiver = item.memberId;
    if (!sender || !receiver || item.content !== null) return;
    // 지난 날짜에도 미작성 카드의 하단은 유지하고 전송만 비활성화한다.
    if (!isToday) return { sent: false, busy: false };
    if (!eligible || !item.canPoke) return;
    const ready = history?.sender === sender && history.date === date;
    const sent =
      item.pokedToday === true || (ready && history.sent.includes(receiver));
    const busy = !ready || history.sending.includes(receiver);
    const handlePress = async () => {
      if (date !== kstDateKey()) return;
      if (sent) {
        notify("오늘은 이미 콕 찔렀어요.");
        return;
      }
      try {
        const result = await dailyPokes.send(sender, date, receiver, () =>
          session.request<void>(`/api/pokes/${receiver}`, {
            method: "POST",
            ignoreResponseBody: true,
          })
        );
        if (!result || date !== kstDateKey()) return;
        notify(
          result === "sent" ? "콕 찔렀습니다." : "오늘은 이미 콕 찔렀어요."
        );
      } catch (error) {
        if (date !== kstDateKey()) return;
        const message =
          error instanceof ApiError
            ? pokeErrors.get(error.code ?? "")
            : undefined;
        notify(message ?? "콕 찌르기에 실패했습니다.");
        if (message) refresh();
      }
    };
    return { sent, busy, onPress: busy ? undefined : handlePress };
  };
}
