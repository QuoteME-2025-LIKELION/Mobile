import { Image } from "expo-image";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { TodayQuote } from "@/features/home/components/TodayQuote";
import { AppText } from "@/components/AppText";
import { styles } from "./QuoteTagsScreen.styles";
import { FriendTagSelector } from "@/features/write/components/FriendTagSelector";
import { WriteAction } from "@/features/write/components/WriteAction";
import { ToastMessage } from "@/components/ToastMessage";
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
  const form = useQuoteTags(date, quoteId, fromFeed);
  const [tagMenuOpen, setTagMenuOpen] = useState(false);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="이전 화면으로 돌아가기"
          disabled={form.saving}
          onPress={form.close}
          style={styles.headerButton}
        >
          <Image
            source={require("@/assets/images/home/return-home.svg")}
            style={styles.headerIcon}
            accessible={false}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          disabled={form.saving}
          onPress={form.close}
          style={styles.headerButton}
        >
          <Image
            source={require("@/assets/images/write/close.svg")}
            style={styles.headerIcon}
            accessible={false}
          />
        </Pressable>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          form.data === "error" ? (
            <RefreshControl refreshing={false} onRefresh={form.retry} />
          ) : undefined
        }
      >
        {form.data === undefined ? (
          <View style={styles.statusBox}>
            <ActivityIndicator accessibilityLabel="명언 불러오는 중" />
          </View>
        ) : form.data === "error" ? null : !form.details ? (
          <View style={styles.statusBox}>
            <AppText>해당 명언을 찾을 수 없어요.</AppText>
          </View>
        ) : (
          <TodayQuote
            quote={form.details.card}
            date={date}
            showShare={false}
            tagMenuOpen={tagMenuOpen}
            onTagMenuChange={setTagMenuOpen}
          />
        )}
        {form.details && (
          <View style={styles.feed}>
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
            <View style={styles.actions}>
              <WriteAction
                title="수정하기"
                onPress={form.submit}
                disabled={form.saving}
              />
            </View>
          </View>
        )}
      </ScrollView>
      <ToastMessage
        message={form.toast}
        errorMessage={
          form.data === "error" ? "태그 정보를 불러오지 못했어요." : ""
        }
        onClose={form.closeToast}
      />
    </SafeAreaView>
  );
}
