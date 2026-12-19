import { router } from "expo-router";
import { session } from "@/features/auth/services/session";
import { friendGroupApi } from "@/features/friend-group/services/friendGroupApi";
import { localDateKey } from "@/features/home/services/createHomeResource";
import { loadOwnQuotes } from "@/features/quote-tags/services/quoteTagsApi";
import type { NotificationItem } from "../constants/notificationTypes";
import { getNotificationFeedDate } from "../utils/getNotificationFeedDate";

async function openGroupDetail(item: NotificationItem, signal: AbortSignal) {
  const { targetId, type } = item;
  if (targetId == null || !Number.isSafeInteger(targetId) || targetId <= 0) {
    return false;
  }

  // 멤버의 탈퇴와 본인의 내보내기 알림은 유형이 같아 현재 가입 여부를 확인한다.
  const groups = await friendGroupApi.myGroups(signal);
  if (signal.aborted || !groups.some(({ id }) => id === targetId)) return false;
  const id = String(targetId);
  router.push({
    pathname: "/friend-group/detail",
    params:
      type === "GROUP_JOIN_REQUEST" ? { id, tab: "join-requests" } : { id },
  });
  return true;
}

export async function openNotificationDestination(
  item: NotificationItem,
  signal: AbortSignal
) {
  if (signal.aborted) return false;
  if (item.type === "QUOTE_REMINDER" || item.type === "POKE") {
    const date = localDateKey();
    const quotes = await loadOwnQuotes(session.request, date, signal);
    if (signal.aborted) return false;
    const written = quotes.some(
      ({ content }) => typeof content === "string" && content.trim()
    );
    router.push(written ? "/home" : "/write");
    return true;
  }
  switch (item.type) {
    case "GROUP_JOIN_REQUEST":
    case "GROUP_ACCEPT":
    case "GROUP_MOTTO":
    case "GROUP_LEAVE":
      return openGroupDetail(item, signal);
    case "FRIEND_ACCEPTED":
      router.push("/friend-group");
      return true;
    case "FRIEND_REQUEST":
    case "FRIEND_REJECTED":
    case "GROUP_INVITE":
    case "GROUP_REJECT":
      router.push("/friend-group/add");
      return true;
  }
  if (item.category === "TAG") {
    const date = getNotificationFeedDate(item.quoteDate);
    const quoteId =
      item.targetId != null &&
      Number.isSafeInteger(item.targetId) &&
      item.targetId > 0
        ? String(item.targetId)
        : undefined;
    if (!date || (item.type === "TAG_REQUEST" && !quoteId)) {
      router.push("/home");
    } else if (item.type === "TAG_REQUEST") {
      router.push({ pathname: "/quote-tags", params: { date, quoteId } });
    } else {
      router.push({
        pathname: "/notification-feed",
        params: quoteId ? { date, quoteId } : { date },
      });
    }
    return true;
  }
  return false;
}
