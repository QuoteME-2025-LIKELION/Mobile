import { useEffect, useSyncExternalStore } from "react";
import { session } from "@/features/auth/services/session";
import { dailyPokes } from "../stores/dailyPokes";
import {
  localDateKey,
  type HomeSnapshot,
} from "../services/createHomeResource";
import type { FeedItem } from "../types/homeTypes";

export function usePokes(
  feed: HomeSnapshot,
  notify: (message: string) => void
) {
  const { data, date } = feed;
  const sender = data?.profile.id;
  const isToday = date === localDateKey();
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
    if (sender && eligible) void dailyPokes.load(sender, date);
  }, [sender, date, eligible]);

  return (item: FeedItem) => {
    const receiver = item.memberId;
    if (!sender || !receiver || item.content !== null) return;
    // 지난 날짜에도 미작성 카드의 하단은 유지하고 전송만 비활성화한다.
    if (!isToday) return { sent: false, busy: false };
    if (!eligible || !item.canPoke) return;
    const ready =
      history?.ready && history.sender === sender && history.date === date;
    const sent = !!ready && history.sent.includes(receiver);
    const busy = !ready || history.sending.includes(receiver);
    const handlePress = async () => {
      if (date !== localDateKey()) return;
      if (sent) {
        notify("오늘은 이미 콕 찔렀어요.");
        return;
      }
      try {
        const success = await dailyPokes.send(sender, date, receiver, () =>
          session.request<void>(`/api/pokes/${receiver}`, {
            method: "POST",
            ignoreResponseBody: true,
          })
        );
        if (success) notify("콕 찔렀습니다.");
      } catch {
        notify("콕 찌르기에 실패했습니다.");
      }
    };
    return { sent, busy, onPress: busy ? undefined : handlePress };
  };
}
