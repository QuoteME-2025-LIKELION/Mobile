import type { SocialProvider } from "@/features/auth/constants/socialAuth";
import type { Profile } from "./profileApi";
import {
  MAX_PROFILE_IMAGE_BYTES,
  type ProfileImage,
  validateProfileImage,
} from "../utils/profileInput";

const photoHosts = {
  kakao: /\.(kakaocdn|daumcdn)\.net$/,
  google: /\.(googleusercontent|ggpht)\.com$/,
};

function providerUrl(
  value: string | null | undefined,
  provider: SocialProvider
) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      !photoHosts[provider].test(url.hostname)
    )
      return null;
    url.protocol = "https:";
    return url;
  } catch {
    return null;
  }
}

export function isSocialPhoto(value: string, provider: SocialProvider) {
  return Boolean(providerUrl(value, provider));
}

export function socialPhotoUrl(profile: Profile, provider: SocialProvider) {
  const key =
    provider === "kakao" ? "kakaoProfileImageUrl" : "googleProfileImageUrl";
  // 기존 응답에서 자동 저장 사진을 지운 뒤 재조회하면 앞서 확보한 미리보기를 유지한다.
  if (!(key in profile) && !profile.profileImage) return undefined;
  // 본인 전용 주소가 명시적으로 비어 있으면 공개 사진으로 대체하지 않는다.
  const url = providerUrl(
    key in profile ? profile[key] : profile.profileImage,
    provider
  );
  if (!url) return null;
  // 기존 응답에는 기본 사진 여부가 없어 식별 가능한 카카오 기본 경로만 제외한다.
  const defaultPath = /\/account_images\/default_profile[._/]/i;
  if (
    provider === "kakao" &&
    (defaultPath.test(url.pathname) ||
      defaultPath.test(url.searchParams.get("fname") ?? ""))
  )
    return null;
  return url.href;
}

function previewUri(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("사진을 읽지 못했어요."));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// 미리 본 파일 자체를 업로드한다. 사진 제공자에게 앱 세션 정보를 보내지 않는다.
export async function loadSocialPhoto(
  url: string,
  signal: AbortSignal
): Promise<ProfileImage> {
  const response = await fetch(url, {
    credentials: "omit",
    redirect: "error",
    signal,
  });
  const mimeType = response.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (
    !response.ok ||
    !mimeType ||
    Number(response.headers.get("content-length")) > MAX_PROFILE_IMAGE_BYTES
  )
    throw new Error("사진을 불러오지 못했어요.");
  const file = await response.blob();
  const validation = validateProfileImage({
    uri: url,
    mimeType,
    fileSize: file.size,
  });
  if (validation) throw new Error(validation);
  return {
    uri: await previewUri(file),
    file,
    fileName: `profile.${mimeType.split("/")[1]}`,
    mimeType,
    fileSize: file.size,
  };
}
