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
import { ToastMessage } from "@/components/ToastMessage";
import {
  NOTIFICATION_ITEMS,
  formatReminderTime,
} from "../constants/notificationOptions";
import { ReminderTimePicker } from "../components/ReminderTimePicker";
import { useNotificationSettings } from "../hooks/useNotificationSettings";
import { styles } from "./NotificationSettingsScreen.styles";
export function NotificationSettingsScreen() {
  const form = useNotificationSettings();
  const busy = form.saving || form.uncertain;
  const locked = busy || form.refreshing;
  const progressLabel = form.uncertain
    ? "알림 설정을 확인하는 중이에요"
    : "알림 설정을 저장하는 중이에요";
  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="알림 설정" onBack={form.goBack} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.list}
        alwaysBounceVertical
        refreshControl={
          <RefreshControl
            refreshing={form.refreshing}
            onRefresh={form.refresh}
          />
        }
      >
        {form.settings ? (
          <>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="전체 알림 허용"
              accessibilityState={{
                checked: form.allEnabled,
                disabled: locked,
                busy: locked,
              }}
              disabled={locked}
              onPress={form.toggleAll}
              style={styles.master}
            >
              <AppText style={styles.title}>전체 알림 허용</AppText>
              {busy ? (
                <ActivityIndicator
                  accessibilityLabel={progressLabel}
                  color={colors.primary}
                />
              ) : (
                <AppText
                  style={[styles.value, form.allEnabled && styles.active]}
                >
                  {form.allEnabled ? "On" : "Off"}
                </AppText>
              )}
            </Pressable>
            {NOTIFICATION_ITEMS.map((item) => {
              const active = form.settings?.[item.key];
              const disabled =
                locked || (!form.allEnabled && item.key !== "marketingEnabled");
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole={
                    item.key === "quoteReminderEnabled" ? "button" : "switch"
                  }
                  accessibilityLabel={item.title}
                  accessibilityState={{
                    disabled,
                    ...(item.key === "quoteReminderEnabled"
                      ? { expanded: Boolean(form.draftTime) }
                      : { checked: active }),
                  }}
                  disabled={disabled}
                  onPress={() => form.selectItem(item.key)}
                  style={styles.row}
                >
                  <View style={styles.textBox}>
                    <AppText
                      style={[styles.title, disabled && styles.disabled]}
                    >
                      {item.title}
                    </AppText>
                    {item.description ? (
                      <AppText
                        style={[
                          styles.description,
                          disabled && styles.disabled,
                        ]}
                      >
                        {item.description}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText
                    style={[
                      styles.value,
                      active && styles.active,
                      disabled && styles.disabled,
                    ]}
                  >
                    {active
                      ? item.key === "quoteReminderEnabled"
                        ? formatReminderTime(form.reminderTime)
                        : "On"
                      : "Off"}
                  </AppText>
                </Pressable>
              );
            })}
          </>
        ) : !form.error && !form.refreshing ? (
          <ActivityIndicator
            accessibilityLabel="알림 설정을 불러오는 중이에요"
            color={colors.primary}
          />
        ) : null}
      </ScrollView>
      {form.draftTime && (
        <ReminderTimePicker
          time={form.draftTime}
          saving={busy}
          progressLabel={progressLabel}
          toast={form.toast}
          onCloseToast={form.closeToast}
          onChange={form.updateTime}
          onClose={form.cancelPicker}
          onDone={form.finishPicker}
        />
      )}
      <ToastMessage
        message={form.draftTime ? "" : form.toast}
        errorMessage={form.error ? "알림 설정을 불러오지 못했어요." : ""}
        onClose={form.closeToast}
      />
    </SafeAreaView>
  );
}
