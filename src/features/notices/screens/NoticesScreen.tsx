import { ToastMessage } from "@/components/ToastMessage";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "@/components/AppText";
import { colors } from "@/styles/theme";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useNotices } from "../hooks/useNotices";
import { styles } from "./NoticesScreen.styles";
function formatNoticeDate(date: string | null) {
  return date ? date.slice(0, 10).replaceAll("-", ".") : "";
}

export function NoticesScreen() {
  const notices = useNotices();
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
      <ScreenHeader title="공지사항" light onBack={notices.goBack} />
      <ScrollView
        style={styles.scrollBackdrop}
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={notices.refreshing}
            onRefresh={notices.retry}
          />
        }
      >
        {notices.loading ? (
          notices.refreshing ? null : (
            <ActivityIndicator
              accessibilityLabel="공지사항을 불러오는 중입니다."
              color={colors.primary}
              style={styles.loading}
            />
          )
        ) : notices.error ? null : (
          <>
            <View style={styles.top}>
              <AppText
                accessibilityRole="header"
                style={[styles.sectionTitle, styles.light]}
              >
                중요 공지
              </AppText>
              <View style={styles.importantList}>
                {notices.important.length ? (
                  notices.important.map((item) => (
                    <View key={item.id} style={styles.importantRow}>
                      <AppText style={styles.importantTitle}>
                        {item.title}
                      </AppText>
                      <AppText style={styles.importantDate}>
                        {formatNoticeDate(item.createDate)}
                      </AppText>
                    </View>
                  ))
                ) : (
                  <AppText style={styles.empty}>
                    등록된 중요 공지가 없습니다.
                  </AppText>
                )}
              </View>
            </View>
            <View style={styles.news}>
              <AppText accessibilityRole="header" style={styles.sectionTitle}>
                소식
              </AppText>
              <View style={styles.newsList}>
                {notices.news.length ? (
                  notices.news.map((item) => (
                    <View key={item.id} style={styles.newsItem}>
                      <AppText style={styles.newsTitle}>{item.title}</AppText>
                      <AppText style={styles.newsDate}>
                        {formatNoticeDate(item.createDate)}
                      </AppText>
                      <AppText style={styles.newsContent}>
                        {item.content ?? "공지 내용을 확인해 주세요."}
                      </AppText>
                    </View>
                  ))
                ) : (
                  <AppText style={styles.empty}>
                    등록된 소식이 없습니다.
                  </AppText>
                )}
              </View>
              {notices.hasMore && (
                <Pressable
                  accessibilityRole="button"
                  onPress={notices.more}
                  style={styles.more}
                >
                  <AppText style={styles.moreText}>더보기</AppText>
                </Pressable>
              )}
            </View>
          </>
        )}
      </ScrollView>
      <ToastMessage
        errorMessage={
          notices.refreshError ? "공지사항을 불러오지 못했어요." : ""
        }
      />
    </SafeAreaView>
  );
}
