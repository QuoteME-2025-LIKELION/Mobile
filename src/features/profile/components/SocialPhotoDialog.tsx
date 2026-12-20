import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { colors } from "@/styles/theme";
import { loadSocialPhoto } from "../services/socialProfileImage";
import type { ProfileImage } from "../utils/profileInput";
import { styles } from "./SocialPhotoDialog.styles";

type Props = {
  providerName: string;
  url: string;
  onClose: () => void;
  onSelect: (image: ProfileImage) => void;
};

export function SocialPhotoDialog({
  providerName,
  url,
  onClose,
  onSelect,
}: Props) {
  const [photo, setPhoto] = useState<ProfileImage | null>(null);
  const [displayed, setDisplayed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let active = true;
    void loadSocialPhoto(url, controller.signal)
      .then((image) => {
        if (active) setPhoto(image);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, attempt]);

  const confirm = () => {
    if (failed) {
      setPhoto(null);
      setDisplayed(false);
      setFailed(false);
      setAttempt((value) => value + 1);
    } else if (photo && displayed) onSelect(photo);
  };

  return (
    <ConfirmDialog
      visible
      title={
        failed
          ? "사진을 불러오지 못했어요."
          : `${providerName} 사진을 사용할까요?`
      }
      description={failed ? "" : "다른 사용자에게도 이 사진이 보여요."}
      cancelLabel="취소"
      dismissLabel="취소"
      confirmLabel={failed ? "다시 불러오기" : "사용하기"}
      confirmTone="primary"
      confirmDisabled={!failed && !displayed}
      keepOpenOnConfirm={failed}
      onConfirm={confirm}
      onClose={onClose}
    >
      {!failed && (
        <View style={styles.preview}>
          {photo && (
            <Image
              source={{ uri: photo.uri }}
              style={styles.image}
              contentFit="cover"
              cachePolicy="none"
              accessibilityLabel={`${providerName} 프로필 사진 미리보기`}
              accessible
              onDisplay={() => setDisplayed(true)}
              onError={() => setFailed(true)}
            />
          )}
          {!displayed && (
            <ActivityIndicator
              accessibilityLabel="사진 불러오는 중"
              color={colors.primary}
            />
          )}
        </View>
      )}
    </ConfirmDialog>
  );
}
