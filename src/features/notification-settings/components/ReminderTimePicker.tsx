import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ToastMessage } from "@/components/ToastMessage";
import { AppText } from "@/components/AppText";
import { usePickerScroll } from "@/components/hooks/usePickerScroll";
import { colors } from "@/styles/theme";
import {
  HOURS,
  MINUTES,
  type ReminderTime,
} from "../constants/notificationOptions";
import { styles } from "./ReminderTimePicker.styles";
// 서버에 저장된 분을 포함한 알림 시간 선택과 저장 상태를 시트에 표시한다.
export function ReminderTimePicker({
  time,
  saving = false,
  progressLabel = "알림 설정을 저장하는 중이에요",
  toast,
  onCloseToast,
  onChange,
  onClose,
  onDone,
}: {
  time: ReminderTime;
  saving?: boolean;
  progressLabel?: string;
  toast?: string;
  onCloseToast?: () => void;
  onChange: (value: Partial<ReminderTime>) => void;
  onClose: () => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      transparent
      visible
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={[styles.overlay, { paddingTop: insets.top + 24 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="알림 시간 선택 닫기"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          accessibilityLabel="명언 알림 시간 선택"
          onAccessibilityEscape={onClose}
          style={[
            styles.sheet,
            { paddingBottom: Math.max(44, insets.bottom + 24) },
          ]}
        >
          <ScrollView bounces={false}>
            <View style={styles.columns}>
              <TimeColumn
                label="오전·오후"
                values={["오전", "오후"]}
                disabled={saving}
                selected={time.meridiem}
                onSelect={(value) =>
                  onChange({ meridiem: value as ReminderTime["meridiem"] })
                }
                suffix=""
              />
              <TimeColumn
                label="시"
                values={HOURS}
                disabled={saving}
                selected={time.hour}
                onSelect={(value) => onChange({ hour: Number(value) })}
                suffix="시"
              />
              <TimeColumn
                label="분"
                values={[...new Set([...MINUTES, time.minute])].sort(
                  (a, b) => a - b
                )}
                disabled={saving}
                selected={time.minute}
                onSelect={(value) => onChange({ minute: Number(value) })}
                suffix="분"
              />
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              accessibilityLabel={saving ? progressLabel : undefined}
              accessibilityState={{ disabled: saving, busy: saving }}
              onPress={onDone}
              style={styles.done}
            >
              {saving ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <AppText style={styles.doneText}>완료</AppText>
              )}
            </Pressable>
          </ScrollView>
          {toast && <ToastMessage message={toast} onClose={onCloseToast} />}
        </View>
      </View>
    </Modal>
  );
}
// 콘텐츠 크기를 알게 되면 현재 선택값을 열 가운데에 맞춘다.
function TimeColumn({
  label,
  disabled,
  values,
  selected,
  onSelect,
  suffix,
}: {
  label: string;
  disabled: boolean;
  values: readonly (string | number)[];
  selected: string | number;
  onSelect: (value: string | number) => void;
  suffix: string;
}) {
  const { ref, scrollToIndex } = usePickerScroll();
  const center = (value: string | number, animated = false) =>
    scrollToIndex(Math.max(0, values.indexOf(value)), animated);
  return (
    <ScrollView
      ref={ref}
      nestedScrollEnabled
      style={styles.column}
      contentContainerStyle={styles.options}
      showsVerticalScrollIndicator={false}
      onContentSizeChange={() => center(selected)}
      accessibilityLabel={label}
    >
      {values.map((value) => (
        <Pressable
          key={value}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === selected, disabled }}
          disabled={disabled}
          onPress={() => {
            onSelect(value);
            center(value, true);
          }}
          style={styles.option}
        >
          <AppText
            style={[styles.optionText, value === selected && styles.selected]}
          >
            {suffix === "분" ? String(value).padStart(2, "0") : value}
            {suffix}
          </AppText>
        </Pressable>
      ))}
    </ScrollView>
  );
}
