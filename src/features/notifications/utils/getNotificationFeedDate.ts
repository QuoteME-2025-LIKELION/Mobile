// 알림에서 날짜별 피드로 이동할 수 있는 유효한 날짜만 반환한다.
export function getNotificationFeedDate(date?: string | null) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  )
    return date;
}
