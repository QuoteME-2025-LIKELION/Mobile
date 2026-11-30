export type NotificationCategory = "GROUP" | "FRIEND" | "TAG";
export type NotificationItem = {
  id: number;
  category: NotificationCategory | null;
  kind: "writing" | "tag-request" | "general";
  message: string;
  createdAt: number;
  isRead: boolean;
  targetId?: number | null;
  quoteDate?: string | null;
};
export const NOTIFICATION_FILTERS = [
  { label: "전체보기", value: null },
  { label: "그룹", value: "GROUP" },
  { label: "친구", value: "FRIEND" },
  { label: "태그", value: "TAG" },
] as const;
