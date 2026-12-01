import { ActivityIndicator, Pressable } from "react-native";
import { AppText } from "@/components/AppText";
import { colors } from "@/styles/theme";
import { styles } from "./WriteAction.styles";
type Props = {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  busy?: boolean;
};

export function WriteAction({
  title,
  onPress,
  disabled = false,
  busy = false,
}: Props) {
  const inactive = disabled || busy || !onPress;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        inactive && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <AppText style={[styles.label, inactive && styles.disabledLabel]}>
          {title}
        </AppText>
      )}
    </Pressable>
  );
}
