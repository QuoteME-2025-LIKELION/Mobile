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
  targetId?: number | null;
  quoteDate?: string | null;
};

export function isHiddenNotification(type: unknown) {
  return type === "LIKE";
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

// 서버의 미읽음 합계에는 화면에서 제외한 알림도 포함된다.
export async function loadUnreadNotificationCount(
  request: Request,
  signal: AbortSignal
) {
  const items = await loadVisibleNotifications(request, null, signal);
  return items.filter(({ isRead }) => isRead === false).length;
}

export async function loadNotifications(
  request: Request,
  filter: NotificationCategory | null,
  signal: AbortSignal
): Promise<NotificationItem[]> {
  const items = await loadVisibleNotifications(request, filter, signal);
  return items.map(
    ({ id, type, message, createDate, isRead, targetId, quoteDate }) => ({
      id,
      category: type.startsWith("GROUP_")
        ? "GROUP"
        : type.startsWith("FRIEND_") || type === "POKE"
          ? "FRIEND"
          : type === "TAG" || type.startsWith("TAG_")
            ? "TAG"
            : null,
      kind:
        type === "QUOTE_REMINDER" || type === "POKE"
          ? "writing"
          : type === "TAG_REQUEST"
            ? "tag-request"
            : "general",
      message,
      createdAt: Date.parse(createDate),
      isRead,
      targetId,
      quoteDate,
    })
  );
}
