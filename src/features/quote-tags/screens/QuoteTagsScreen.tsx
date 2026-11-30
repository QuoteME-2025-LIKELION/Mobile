import { Image } from "expo-image";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { TodayQuote } from "@/features/home/components/TodayQuote";
import { styles as homeStyles } from "@/features/home/screens/HomeScreen.styles";
import { FriendTagSelector } from "@/features/write/components/FriendTagSelector";
import { WriteAction } from "@/features/write/components/WriteAction";
import { ToastMessage } from "@/components/ToastMessage";
import { QuoteShareImage } from "@/features/quote-share/QuoteShareImage";
import { useQuoteImageShare } from "@/features/quote-share/useQuoteImageShare";
import { useQuoteTags } from "../hooks/useQuoteTags";

export function QuoteTagsScreen({
  date,
  quoteId,
  fromFeed,
}: {
  date: string;
  quoteId: number;
  fromFeed: boolean;
}) {
  const share = useQuoteImageShare();
  const form = useQuoteTags(date, quoteId, fromFeed);
  const [tagMenuOpen, setTagMenuOpen] = useState(false);

  return (
    <SafeAreaView style={homeStyles.screen}>
      <View style={homeStyles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="이전 화면으로 돌아가기"
          disabled={form.saving}
          onPress={form.close}
          style={homeStyles.headerButton}
        >
          <Image
            source={require("@/assets/images/home/return-home.svg")}
            style={homeStyles.headerIcon}
            accessible={false}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          disabled={form.saving}
          onPress={form.close}
          style={homeStyles.headerButton}
        >
          <Image
            source={require("@/assets/images/write/close.svg")}
            style={homeStyles.headerIcon}
            accessible={false}
          />
        </Pressable>
      </View>
      <ScrollView style={homeStyles.scroll} keyboardShouldPersistTaps="handled">
        {form.data === undefined ? (
          <View style={homeStyles.statusBox}>
            <ActivityIndicator accessibilityLabel="명언 불러오는 중" />
          </View>
        ) : (
          <TodayQuote
            quote={form.details?.card ?? null}
            date={date}
            onShare={
              form.details
                ? () => {
                    const card = form.details?.card;
                    if (card)
                      share.open({
                        date,
                        content: card.content,
                        authorName: card.nickname,
                        authorBirthYear: card.birthYear,
                        taggedNames: card.tags,
                      });
                  }
                : undefined
            }
            tagMenuOpen={tagMenuOpen}
            onTagMenuChange={setTagMenuOpen}
          />
        )}
        {form.details && (
          <View style={homeStyles.feed}>
            <FriendTagSelector
              selected={form.selected}
              onToggle={form.toggle}
              friends={form.details.candidates}
              requesterIds={
                new Set(
                  form.details.requests.map(({ requesterId }) => requesterId)
                )
              }
              status="success"
              disabled={form.saving}
            />
            <WriteAction
              title="수정하기"
              onPress={form.submit}
              disabled={form.saving}
            />
          </View>
        )}
      </ScrollView>
      {share.quote && (
        <QuoteShareImage
          quote={share.quote}
          onReady={share.share}
          onError={share.fail}
        />
      )}
      <ToastMessage
        message={share.toast || form.toast}
        errorMessage={
          form.data === "error" ? "태그 정보를 불러오지 못했어요." : ""
        }
        onClose={share.toast ? share.closeToast : form.closeToast}
      />
    </SafeAreaView>
  );
}
