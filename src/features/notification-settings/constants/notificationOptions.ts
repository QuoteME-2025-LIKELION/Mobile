export const NOTIFICATION_ITEMS = [
  {
    key: "quoteReminderEnabled",
    title: "오늘의 명언 남기기 알림",
    description: "오늘 명언을 쓰지 않았다면 설정한 시간에 알림을 보내요.",
  },
  {
    key: "groupEnabled",
    title: "그룹 알림 받기",
    description: "그룹 초대·가입 요청, 멤버·메시지 변경 시 알림을 보내요.",
  },
  {
    key: "tagEnabled",
    title: "태그 알림 받기",
    description:
      "명언에 태그될 때, 태그 요청이 오거나 수락될 때 알림을 보내요.",
  },
  {
    key: "friendEnabled",
    title: "친구 알림 받기",
    description:
      "친구 요청이 오거나 수락·거절될 때, 친구가 콕 찌를 때 알림을 보내요.",
  },
  { key: "marketingEnabled", title: "마케팅 정보 수신", description: "" },
] as const;
export type NotificationKey = (typeof NOTIFICATION_ITEMS)[number]["key"];
export type ReminderTime = {
  meridiem: "오전" | "오후";
  hour: number;
  minute: number;
};
export const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
export const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
// 서버의 24시간 값을 선택 시트의 오전·오후 값으로 변환한다.
export function parseReminderTime(value: string | null): ReminderTime {
  const [hour, minute] = (value ?? "10:00").split(":").map(Number);
  return {
    meridiem: hour < 12 ? "오전" : "오후",
    hour: hour % 12 || 12,
    minute,
  };
}

// 자정과 정오를 구분해 선택값을 서버의 시간 형식으로 변환한다.
export function serializeReminderTime(time: ReminderTime) {
  const hour = (time.hour % 12) + (time.meridiem === "오후" ? 12 : 0);
  return [hour, time.minute]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}
export function formatReminderTime(time: ReminderTime) {
  return `${time.meridiem} ${time.hour}:${String(time.minute).padStart(2, "0")}`;
}
