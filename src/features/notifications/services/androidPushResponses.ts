import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { Platform } from "react-native";
import { session } from "@/features/auth/services/session";
import { isHiddenNotification, loadNotifications } from "./notificationApi";
import { openNotificationDestination } from "./openNotificationDestination";

export function listenForAndroidPushResponses() {
  if (Platform.OS !== "android") return;
  const controller = new AbortController();
  const { signal } = controller;
  const pendingIds = new Set<number>();

  async function openResponse(response: Notifications.NotificationResponse) {
    if (
      signal.aborted ||
      response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER
    )
      return;

    const data = response.notification.request.content.data;
    const rawId = data?.notificationId;
    const id =
      typeof rawId === "string" && /^[1-9]\d*$/.test(rawId)
        ? Number(rawId)
        : NaN;
    if (!Number.isSafeInteger(id) || pendingIds.has(id)) return;
    pendingIds.add(id);

    try {
      if (isHiddenNotification(data?.type)) return;
      // 현재 계정의 알림 목록에서 이동에 필요한 명언 날짜와 대상 정보를 확인한다.
      const items = await loadNotifications(session.request, null, signal);
      if (signal.aborted) return;
      const item = items.find((entry) => entry.id === id);
      if (!item) return;
      if (!item.isRead) {
        await session.request(`/api/notifications/${id}/read`, {
          method: "PATCH",
          signal,
        });
      }
      const opened = await openNotificationDestination(item, signal);
      if (!opened && !signal.aborted) router.push("/notification");
    } catch {
      if (!signal.aborted) router.push("/notification");
    } finally {
      if (
        !signal.aborted &&
        Notifications.getLastNotificationResponse()?.notification.request
          .identifier === response.notification.request.identifier
      ) {
        Notifications.clearLastNotificationResponse();
      }
      pendingIds.delete(id);
    }
  }

  const subscription =
    Notifications.addNotificationResponseReceivedListener(openResponse);
  const last = Notifications.getLastNotificationResponse();
  if (last) void openResponse(last);

  return () => {
    controller.abort();
    subscription.remove();
  };
}
