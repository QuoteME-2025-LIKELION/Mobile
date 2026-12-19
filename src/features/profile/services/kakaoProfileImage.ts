import type { SocialProvider } from "@/features/auth/constants/socialAuth";
import type { Profile } from "./profileApi";
import {
  MAX_PROFILE_IMAGE_BYTES,
  type ProfileImage,
  validateProfileImage,
} from "../utils/profileInput";

function providerUrl(value: string | null | undefined, host: RegExp) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      !host.test(url.hostname)
    )
      return null;
    url.protocol = "https:";
    return url;
  } catch {
    return null;
  }
}

const kakaoHost = /\.(kakaocdn|daumcdn)\.net$/;

export function isSocialPhoto(value: string, provider: SocialProvider) {
  return Boolean(
    providerUrl(
      value,
      provider === "kakao" ? kakaoHost : /\.(googleusercontent|ggpht)\.com$/
    )
  );
}

export function kakaoPhotoUrl(profile: Profile): string | null {
  // 새 응답의 null은 사진을 제공하지 않는다는 뜻이므로 기존 사진으로 대체하지 않는다.
  const value =
    "kakaoProfileImageUrl" in profile
      ? profile.kakaoProfileImageUrl
      : profile.profileImage;
  const url = providerUrl(value, kakaoHost);
  if (!url) return null;
  // 기존 응답에는 기본 사진 여부가 없어 식별 가능한 기본 경로만 제외한다.
  const defaultPath = /\/account_images\/default_profile[._/]/i;
  if (
    defaultPath.test(url.pathname) ||
    defaultPath.test(url.searchParams.get("fname") ?? "")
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

// 미리 본 파일 자체를 업로드한다. 카카오에는 앱 세션 정보를 보내지 않는다.
export async function loadKakaoPhoto(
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
    throw new Error("카카오 사진을 불러오지 못했어요.");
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
