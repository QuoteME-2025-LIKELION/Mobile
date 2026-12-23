import type {
  NotificationCategory,
  NotificationItem,
} from "../constants/notificationTypes";

type Request = <T>(
  path: string,
  options: { signal: AbortSignal }
) => Promise<T>;

type NotificationResponse = {
  id: number;
  type: string;
  message: string;
  createDate: string;
  isRead: boolean;
  senderName?: string | null;
  targetId?: number | null;
  quoteDate?: string | null;
};

export function isHiddenNotification(type: unknown) {
  return type === "LIKE" || type === "FRIEND_REJECTED";
}

async function loadVisibleNotifications(
  request: Request,
  filter: NotificationCategory | null,
  signal: AbortSignal
) {
  const query = filter ? `?category=${filter}` : "";
  const items = await request<NotificationResponse[]>(
    `/api/notifications${query}`,
    { signal }
  );
  return items.filter(({ type }) => !isHiddenNotification(type));
}

export async function loadUnreadNotificationCount(
  request: Request,
  signal: AbortSignal
) {
  const { count } = await request<{ count: number }>(
    "/api/notifications/unread-count",
    { signal }
  );
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

export async function loadNotifications(
  request: Request,
  filter: NotificationCategory | null,
  signal: AbortSignal
): Promise<NotificationItem[]> {
  const items = await loadVisibleNotifications(request, filter, signal);
  return items.map(
    ({
      id,
      type,
      message,
      createDate,
      isRead,
      senderName,
      targetId,
      quoteDate,
    }) => ({
      id,
      type,
      category: type.startsWith("GROUP_")
        ? "GROUP"
        : type.startsWith("FRIEND_") || type === "POKE"
          ? "FRIEND"
          : type === "TAG" || type.startsWith("TAG_")
            ? "TAG"
            : null,
      message,
      createdAt: Date.parse(createDate),
      isRead,
      senderName,
      targetId,
      quoteDate,
    })
  );
}
