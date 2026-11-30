import { router, useLocalSearchParams } from "expo-router";
import { HomeScreen } from "@/features/home/screens/HomeScreen";
import { localDateKey } from "@/features/home/services/createHomeResource";
import { getNotificationFeedDate } from "@/features/notifications/utils/getNotificationFeedDate";

export default function NotificationFeedRoute() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const feedDate = getNotificationFeedDate(date) ?? localDateKey();
  return (
    <HomeScreen
      key={feedDate}
      feedDate={feedDate}
      onClose={() =>
        router.canGoBack() ? router.back() : router.replace("/notification")
      }
    />
  );
}
