import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText } from "@/components/AppText";
import { colors } from "@/styles/theme";
import { styles } from "./ConfirmDialog.styles";
type Props = {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  children?: ReactNode;
  description?: string;
  dismissLabel?: string;
  cancelLabel?: string;
  confirmLabel?: string;
  confirmTone?: "danger" | "primary" | "muted";
  confirmDisabled?: boolean;
  keepOpenOnConfirm?: boolean;
  busy?: boolean;
};

// 확인·취소를 처리하고 비동기 요청 중에는 모달을 열린 상태로 유지한다.
export function ConfirmDialog({
  visible,
  onClose,
  onConfirm,
  title = "저장하지 않고 나가시겠어요?",
  children,
  description = "작성한 글은 저장되지 않습니다.",
  dismissLabel = "계속 작성하기",
  cancelLabel = "돌아가기",
  confirmLabel = "나가기",
  confirmDisabled = false,
  keepOpenOnConfirm = false,
  busy = false,
  confirmTone = "danger",
}: Props) {
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));
  const closing = useRef(false);

  useEffect(() => {
    if (visible) {
      closing.current = false;
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
        isInteraction: false,
      }).start();
    }
    return () => progress.stopAnimation();
  }, [progress, visible]);

  // 닫기 애니메이션을 마친 뒤 확인 또는 취소를 한 번만 실행한다.
  const dismiss = (action: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(progress, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
      isInteraction: false,
    }).start(({ finished }) => {
      closing.current = false;
      if (finished) action();
    });
  };
  const close = () => {
    if (!busy) dismiss(onClose);
  };
  const disabled = confirmDisabled || busy;
  const confirm = () => {
    if (closing.current) return;
    if (keepOpenOnConfirm) onConfirm();
    else dismiss(onConfirm);
  };
  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      onRequestClose={close}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View
        style={[
          styles.overlay,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={dismissLabel}
          onPress={close}
          disabled={busy}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          style={[
            styles.card,
            {
              opacity: progress,
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [20, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            <AppText accessibilityRole="header" style={styles.title}>
              {title}
            </AppText>
            {children}
            {description ? (
              <AppText style={styles.description}>{description}</AppText>
            ) : null}
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                onPress={close}
                disabled={busy}
                style={styles.button}
              >
                <AppText>{cancelLabel}</AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={disabled}
                accessibilityLabel={confirmLabel}
                accessibilityState={{ disabled, busy }}
                onPress={disabled ? undefined : confirm}
                style={styles.button}
              >
                {busy ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <AppText
                    style={[styles[confirmTone], disabled && styles.disabled]}
                  >
                    {confirmLabel}
                  </AppText>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}
