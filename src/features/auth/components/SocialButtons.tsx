import { ActivityIndicator, Image, View } from "react-native";
import { ActionButton } from "@/components/ActionButton";
import { brandColors, colors } from "@/styles/theme";
import type { AuthMode, SocialProvider } from "../constants/socialAuth";
import { styles } from "./SocialButtons.styles";

type Props = {
  mode: AuthMode;
  gap?: number;
  pending: SocialProvider | null;
  onSelect?: (provider: SocialProvider, mode: AuthMode) => void;
};

export function SocialButtons({ mode, pending, onSelect, gap = 14 }: Props) {
  const action = mode === "signup" ? "회원가입" : "로그인";
  const progress = (
    <ActivityIndicator
      color={colors.primary}
      accessibilityLabel={`${action} 중`}
    />
  );
  return (
    <View style={[styles.buttons, { gap }]}>
      <ActionButton
        title={`구글로 ${action}`}
        backgroundColor={brandColors.google}
        bordered
        icon={
          pending === "google" ? (
            progress
          ) : (
            <Image
              source={require("@/assets/images/auth/google.png")}
              style={styles.icon}
            />
          )
        }
        onPress={onSelect ? () => onSelect("google", mode) : undefined}
      />
      <ActionButton
        title={`카카오로 ${action}`}
        backgroundColor={brandColors.kakao}
        icon={
          pending === "kakao" ? (
            progress
          ) : (
            <Image
              source={require("@/assets/images/auth/kakao.png")}
              style={styles.icon}
            />
          )
        }
        onPress={onSelect ? () => onSelect("kakao", mode) : undefined}
      />
    </View>
  );
}
