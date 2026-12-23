import { Image } from "expo-image";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { AppText } from "@/components/AppText";
import { colors } from "@/styles/theme";
import { ToastMessage } from "@/components/ToastMessage";
import { NOTIFICATION_FILTERS } from "../constants/notificationTypes";
import { NotificationRow } from "../components/NotificationRow";
import { useNotificationPhotos } from "../hooks/useNotificationPhotos";
import { useNotifications } from "../hooks/useNotifications";
import { styles } from "./NotificationsScreen.styles";
export function NotificationsScreen() {
  const state = useNotifications();
  const getPhoto = useNotificationPhotos(state.refreshing);
  const { width } = useWindowDimensions();
  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="알림 닫기"
          onPress={state.close}
          style={styles.headerButton}
          hitSlop={10}
        >
          <Image
            source={require("@/assets/images/notifications/close.svg")}
            tintColor={colors["grey-950"]}
            style={styles.headerIcon}
            accessible={false}
          />
        </Pressable>
        <AppText accessibilityRole="header" style={styles.title}>
          알림
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="알림 설정"
          onPress={state.openSettings}
          style={styles.headerButton}
          hitSlop={10}
        >
          <Image
            source={require("@/assets/images/home/settings.svg")}
            tintColor={colors["grey-950"]}
            style={styles.headerIcon}
            accessible={false}
          />
        </Pressable>
      </View>
      <View accessibilityRole="tablist" style={styles.filters}>
        {NOTIFICATION_FILTERS.map((tab) => (
          <Pressable
            key={tab.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: state.filter === tab.value }}
            onPress={() => state.selectFilter(tab.value)}
            style={[
              styles.filter,
              state.filter === tab.value && styles.activeFilter,
            ]}
          >
            <AppText
              numberOfLines={1}
              style={[
                styles.filterText,
                state.filter === tab.value && styles.activeFilterText,
              ]}
            >
              {tab.label}
            </AppText>
          </Pressable>
        ))}
      </View>
      <FlatList
        key={state.filter ?? "all"}
        style={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={state.refreshing}
            onRefresh={state.refresh}
          />
        }
        contentContainerStyle={[
          styles.listContent,
          width <= 360 && styles.narrowList,
          state.notifications.length === 0 && styles.emptyList,
        ]}
        data={state.notifications}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item, index }) => (
          <NotificationRow
            item={item}
            photo={getPhoto(item)}
            refreshCount={state.refreshCount}
            last={index === state.notifications.length - 1}
            onPress={() => state.openItem(item)}
          />
        )}
        ListEmptyComponent={
          state.loading ? (
            state.refreshing ? undefined : (
              <View style={styles.empty}>
                <ActivityIndicator
                  accessibilityLabel="알림을 불러오는 중이에요"
                  color={colors.primary}
                />
              </View>
            )
          ) : state.error ? undefined : (
            <View style={styles.empty}>
              <AppText style={styles.emptyTitle}>도착한 알림이 없어요</AppText>
              <AppText style={styles.emptySub}>
                알림이 오면 바로 알려드릴게요
              </AppText>
            </View>
          )
        }
      />
      <ToastMessage message={state.toast} onClose={state.closeToast} />
    </SafeAreaView>
  );
}
