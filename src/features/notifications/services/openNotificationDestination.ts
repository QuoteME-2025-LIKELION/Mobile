import { router } from "expo-router";
import { session } from "@/features/auth/services/session";
import type { NotificationItem } from "../constants/notificationTypes";
import { getNotificationFeedDate } from "../utils/getNotificationFeedDate";

import { localDateKey } from "@/features/home/services/createHomeResource";
import { loadOwnQuotes } from "@/features/quote-tags/services/quoteTagsApi";

function openQuoteTags(date: string, quoteId: number) {
  router.push({
    pathname: "/quote-tags",
    params: { date, quoteId: String(quoteId) },
  });
}

export async function openNotificationDestination(
  item: NotificationItem,
  signal: AbortSignal
) {
  if (signal.aborted) return false;
  if (item.kind === "writing") {
    const date = localDateKey();
    const quotes = await loadOwnQuotes(session.request, date, signal);
    if (signal.aborted) return false;
    const written = quotes.find(
      ({ content }) => typeof content === "string" && content.trim()
    );
    if (written) openQuoteTags(date, written.id);
    else router.push("/write");
    return true;
  }
  if (item.category === "GROUP" || item.category === "FRIEND") {
    router.push("/friend-group/add");
    return true;
  }
  if (item.kind === "tag-request") {
    const date = getNotificationFeedDate(item.quoteDate);
    if (date && item.targetId != null) openQuoteTags(date, item.targetId);
    else router.push("/home");
  } else if (item.category === "TAG") {
    const date = getNotificationFeedDate(item.quoteDate);
    router.push(
      date ? { pathname: "/notification-feed", params: { date } } : "/home"
    );
  } else {
    return false;
  }
  return true;
}
