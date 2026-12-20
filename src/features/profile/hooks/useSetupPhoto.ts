import { useEffect, useRef, useState } from "react";
import type { SocialProvider } from "@/features/auth/constants/socialAuth";
import { useSession } from "@/features/auth/stores/useSession";
import {
  getProfile,
  updateProfile,
  uploadProfileImage,
} from "../services/profileApi";
import { isSocialPhoto, socialPhotoUrl } from "../services/socialProfileImage";
import type { ProfileImage } from "../utils/profileInput";

type SignupPhoto = {
  memberId: number;
  provider: SocialProvider;
  url: string;
};

export function useSetupPhoto() {
  const { member } = useSession();
  const memberId = member?.id;
  const provider = member?.signupProvider;
  const [preview, setPreview] = useState<SignupPhoto | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    provider ? "loading" : "ready"
  );
  const [attempt, setAttempt] = useState(0);
  // undefined는 서버 상태 미확인, null은 사진이 없는 상태를 확인한 경우다.
  const saved = useRef<ProfileImage | null | undefined>(undefined);

  const pendingUpload = useRef<string | null>(null);

  useEffect(() => {
    if (!provider || !memberId) return;
    let active = true;
    const prepare = async () => {
      const profile = await getProfile();
      if (!active) return;
      if (profile.id !== memberId || profile.profileCompleted !== false)
        throw new Error("첫 프로필을 확인하지 못했어요.");
      const url = socialPhotoUrl(profile, provider);
      if (url !== undefined)
        setPreview(url ? { memberId, provider, url } : null);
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
    pendingUpload.current = image ? updated.profileImage : null;
    saved.current = image;
    setStatus("ready");
  }

  async function discardUpload() {
    const profile = await getProfile();
    if (profile.id !== memberId) throw new Error("프로필을 확인하지 못했어요.");
    // 완료 응답만 유실됐거나 다른 사진으로 변경된 경우에는 삭제하지 않는다.
    if (
      profile.profileCompleted === false &&
      profile.profileImage === pendingUpload.current
    ) {
      const cleared = await updateProfile({ profileImage: "" });
      if (cleared.id !== memberId || cleared.profileImage)
        throw new Error("프로필 사진을 지우지 못했어요.");
    }
    pendingUpload.current = null;
    saved.current = undefined;
  }

  return {
    discardPendingUpload: () =>
      pendingUpload.current ? discardUpload() : undefined,
    socialPhoto:
      preview && preview.memberId === memberId && preview.provider === provider
        ? preview
        : null,
    preparing: status === "loading",
    prepareFailed: status === "error",
    retryPrepare: () => {
      setStatus("loading");
      setAttempt((count) => count + 1);
    },
    savePhoto,
  };
}
