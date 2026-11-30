import { Redirect, useLocalSearchParams } from "expo-router";
import { QuoteTagsScreen } from "@/features/quote-tags/screens/QuoteTagsScreen";
import { getNotificationFeedDate } from "@/features/notifications/utils/getNotificationFeedDate";

export default function QuoteTagsRoute() {
  const { date, quoteId, from } = useLocalSearchParams<{
    date?: string;
    quoteId?: string;
    from?: string;
  }>();
  const validDate = getNotificationFeedDate(date);
  const id = Number(quoteId);
  if (!validDate || !Number.isSafeInteger(id) || id <= 0)
    return <Redirect href="/home" />;
  return (
    <QuoteTagsScreen
      key={`${validDate}/${id}`}
      date={validDate}
      quoteId={id}
      fromFeed={from === "feed"}
    />
  );
}
