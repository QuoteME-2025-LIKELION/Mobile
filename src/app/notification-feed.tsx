import { router, useLocalSearchParams } from "expo-router";
import { HomeScreen } from "@/features/home/screens/HomeScreen";
import { localDateKey } from "@/features/home/services/createHomeResource";
import { getNotificationFeedDate } from "@/features/notifications/utils/getNotificationFeedDate";

export default function NotificationFeedRoute() {
  const { date, quoteId } = useLocalSearchParams<{
    date?: string;
    quoteId?: string;
  }>();
  const validDate = getNotificationFeedDate(date);
  const feedDate = validDate ?? localDateKey();
  const id = Number(quoteId);
  const initialQuoteId =
    validDate && Number.isSafeInteger(id) && id > 0 ? id : undefined;
  return (
    <HomeScreen
      key={`${feedDate}/${initialQuoteId ?? ""}`}
      feedDate={feedDate}
      initialQuoteId={initialQuoteId}
      onClose={() =>
        router.canGoBack() ? router.back() : router.replace("/notification")
      }
    />
  );
}
