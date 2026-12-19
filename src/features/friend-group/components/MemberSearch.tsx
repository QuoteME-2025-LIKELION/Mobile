import { Image } from "expo-image";
import { type ComponentRef, useRef } from "react";
import { Pressable, TextInput, View, type ViewStyle } from "react-native";
import { colors } from "@/styles/theme";
import { styles } from "./MemberSearch.styles";

type Props = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  disabled?: boolean;
  style?: ViewStyle;
};

export function MemberSearch({
  label,
  value,
  onChangeText,
  disabled = false,
  style,
}: Props) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <View style={[styles.container, style]}>
      <Image
        source={require("@/assets/images/write/search.svg")}
        style={styles.icon}
        accessible={false}
      />
      <TextInput
        ref={input}
        accessibilityLabel={label}
        placeholder="검색어를 입력해 주세요"
        placeholderTextColor={colors["grey-400"]}
        autoCorrect={false}
        editable={!disabled}
        value={value}
        onChangeText={onChangeText}
        style={styles.input}
      />
      {value !== "" && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="검색어 지우기"
          disabled={disabled}
          onPress={() => {
            onChangeText("");
            input.current?.focus();
          }}
          style={styles.clear}
        >
          <Image
            source={require("@/assets/images/write/search-clear.svg")}
            style={styles.icon}
            tintColor={colors.territory}
            accessible={false}
          />
        </Pressable>
      )}
    </View>
  );
}
