import type { ComponentRef } from "react";
import { Platform, type View } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { captureRef } from "react-native-view-shot";

export const supportsQuoteImageSharing = true;

const androidSharing =
  Platform.OS === "android"
    ? requireOptionalNativeModule<{ shareAsync(file: string): Promise<void> }>(
        "QuoteImageSharing"
      )
    : null;

export async function shareQuoteImage(view: ComponentRef<typeof View>) {
  if (!(await isAvailableAsync())) throw new Error("Image sharing unavailable");

  const file = await captureRef(view, {
    format: "png",
    result: "tmpfile",
    width: 1080,
    height: 1350,
    fileName: "QuoteMe",
  });
  // 받는 앱의 읽기 완료를 알 수 없으므로 임시 파일은 OS 캐시에 남긴다.
  if (androidSharing) await androidSharing.shareAsync(file);
  else await shareAsync(file, { mimeType: "image/png", UTI: "public.png" });
}
