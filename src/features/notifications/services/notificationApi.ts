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
  quoteDate?: string | null;
};

export async function loadNotifications(
  request: Request,
  filter: NotificationCategory | null,
  signal: AbortSignal
): Promise<NotificationItem[]> {
  const query = filter ? `?category=${filter}` : "";
  const items = await request<NotificationResponse[]>(
    `/api/notifications${query}`,
    { signal }
  );
  return items.map(({ id, type, message, createDate, isRead, quoteDate }) => ({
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
    quoteDate,
  }));
}
