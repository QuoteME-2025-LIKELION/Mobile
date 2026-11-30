import { router } from "expo-router";
import { useState } from "react";
import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ToastMessage } from "@/components/ToastMessage";
import { QuoteShareImage } from "@/features/quote-share/QuoteShareImage";
import { useQuoteImageShare } from "@/features/quote-share/useQuoteImageShare";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { colors } from "@/styles/theme";
import { AppText } from "@/components/AppText";
import {
  ArchiveArrow,
  ArchiveCalendar,
  ArchiveMonthBar,
  ArchiveMonthPicker,
} from "../components/ArchiveCalendar";
import { type ArchiveTab } from "../services/archiveApi";
import { ArchiveQuoteCard } from "../components/ArchiveQuoteCard";
import { styles } from "./ArchiveScreen.styles";
import { useArchive } from "../hooks/useArchive";

const TABS: { id: ArchiveTab; label: string }[] = [
  { id: "all", label: "전체보기" },
  { id: "mine", label: "나의 명언" },
  { id: "bookmarks", label: "북마크" },
];

export function ArchiveScreen() {
  const share = useQuoteImageShare();
  const [targetDate, setTargetDate] = useState("");
  const {
    insets,
    selection,
    pickerOpen,
    tab,
    scrollRef,
    quotes,
    loading,
    loaded,
    refreshing,
    refresh,
    toggleBookmark,
    bookmarkPendingIds,
    toast,
    closeToast,
    emptyMessage,
    moveMonth,
    selectDate,
    moveYear,
    selectMonth,
    goBack,
    openMonthPicker,
    closeMonthPicker,
    selectTab,
  } = useArchive();
  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <ArchiveArrow label="홈으로 돌아가기" onPress={goBack} />
        <AppText accessibilityRole="header" style={styles.title}>
          아카이브
        </AppText>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView
        ref={scrollRef}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        {tab === "all" ? (
          <ArchiveCalendar
            month={selection.month}
            selectedDate={selection.date}
            onMoveMonth={moveMonth}
            onSelectDate={selectDate}
            onOpenPicker={openMonthPicker}
          />
        ) : (
          <ArchiveMonthBar
            month={selection.month}
            onMoveMonth={moveMonth}
            onOpenPicker={openMonthPicker}
          />
        )}
        <View style={[styles.content, { paddingBottom: 40 + insets.bottom }]}>
          <View style={styles.tabs}>
            {TABS.map(({ id, label }) => (
              <Pressable
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === id }}
                onPress={() => selectTab(id)}
                style={[styles.tab, tab === id && styles.activeTab]}
              >
                <AppText
                  style={[styles.tabText, tab === id && styles.activeText]}
                >
                  {label}
                </AppText>
              </Pressable>
            ))}
          </View>
          {loading && !refreshing ? (
            <ActivityIndicator style={styles.empty} color={colors.white} />
          ) : quotes.length ? (
            quotes.map((quote) => (
              <ArchiveQuoteCard
                key={quote.id}
                quote={quote}
                onOpen={() => setTargetDate(quote.createdAt)}
                onBookmark={() => void toggleBookmark(quote)}
                bookmarkPending={bookmarkPendingIds.includes(quote.id)}
                onShare={
                  share.available
                    ? () =>
                        share.open({
                          date: quote.createdAt,
                          content: quote.content,
                          authorName: quote.nickname,
                          authorBirthYear: quote.birthYear,
                          taggedNames: quote.taggedNicknames,
                        })
                    : undefined
                }
                showOriginalContent={tab === "mine"}
              />
            ))
          ) : loaded ? (
            <AppText style={styles.empty}>{emptyMessage}</AppText>
          ) : null}
        </View>
      </ScrollView>
      {share.quote && (
        <QuoteShareImage
          quote={share.quote}
          onReady={share.share}
          onError={share.fail}
        />
      )}
      <ToastMessage
        message={share.toast || toast}
        onClose={share.toast ? share.closeToast : closeToast}
      />
      <ConfirmDialog
        visible={Boolean(targetDate)}
        onClose={() => setTargetDate("")}
        onConfirm={() => {
          setTargetDate("");
          router.push({
            pathname: "/notification-feed",
            params: { date: targetDate },
          });
        }}
        title="해당 날짜로 이동할까요?"
        description=""
        dismissLabel="취소"
        cancelLabel="취소"
        confirmLabel="확인"
        confirmTone="primary"
      />
      <ArchiveMonthPicker
        visible={pickerOpen}
        month={selection.month}
        onClose={closeMonthPicker}
        onMoveYear={moveYear}
        onSelectMonth={selectMonth}
      />
    </SafeAreaView>
  );
}
