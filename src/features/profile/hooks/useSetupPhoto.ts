import { useEffect, useRef, useState } from "react";
import { useSession } from "@/features/auth/stores/useSession";
import {
  getProfile,
  updateProfile,
  uploadProfileImage,
} from "../services/profileApi";
import { isSocialPhoto, kakaoPhotoUrl } from "../services/kakaoProfileImage";
import type { ProfileImage } from "../utils/profileInput";

export function useSetupPhoto() {
  const { member } = useSession();
  const memberId = member?.id;
  const provider = member?.signupProvider;
  const [kakaoUrl, setKakaoUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    provider ? "loading" : "ready"
  );
  const [attempt, setAttempt] = useState(0);
  // undefined는 서버 상태 미확인, null은 사진이 없는 상태를 확인한 경우다.
  const saved = useRef<ProfileImage | null | undefined>(undefined);

  useEffect(() => {
    if (!provider || !memberId) return;
    let active = true;
    const prepare = async () => {
      const profile = await getProfile();
      if (!active) return;
      if (profile.id !== memberId || profile.profileCompleted !== false)
        throw new Error("첫 프로필을 확인하지 못했어요.");
      // 삭제 성공 뒤 응답만 유실된 경우 앞서 확보한 미리보기를 유지한다.
      if (
        provider === "kakao" &&
        (profile.profileImage || "kakaoProfileImageUrl" in profile)
      )
        setKakaoUrl(kakaoPhotoUrl(profile));
      // 기존 서버가 가입 직후 저장한 소셜 사진은 첫 설정을 시작할 때 바로 비운다.
      if (profile.profileImage) {
        if (!isSocialPhoto(profile.profileImage, provider)) return;
        const cleared = await updateProfile({ profileImage: "" });
        if (
          cleared.id !== memberId ||
          cleared.profileCompleted !== false ||
          cleared.profileImage
        )
          throw new Error("프로필 사진을 지우지 못했어요.");
      }
      if (active) saved.current = null;
    };
    void prepare().then(
      () => {
        if (active) setStatus("ready");
      },
      () => {
        if (active) setStatus("error");
      }
    );
    return () => {
      active = false;
    };
  }, [memberId, provider, attempt]);

  async function savePhoto(image: ProfileImage | null) {
    if (image === saved.current) return;
    // 응답이 유실돼도 업로드가 적용됐을 수 있으므로 다음 선택은 반드시 서버에 반영한다.
    saved.current = undefined;
    const updated = image
      ? await uploadProfileImage(image)
      : await updateProfile({ profileImage: "" });
    if (
      updated.id !== memberId ||
      Boolean(updated.profileImage) !== Boolean(image)
    )
      throw new Error("프로필 사진을 저장하지 못했어요.");
    saved.current = image;
    setStatus("ready");
  }

  return {
    kakaoUrl: provider === "kakao" ? kakaoUrl : null,
    preparing: status === "loading",
    prepareFailed: status === "error",
    retryPrepare: () => {
      setStatus("loading");
      setAttempt((count) => count + 1);
    },
    savePhoto,
  };
}
