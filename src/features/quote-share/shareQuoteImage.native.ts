import type { ComponentRef } from "react";
import { Platform, type View } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { captureRef, releaseCapture } from "react-native-view-shot";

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
  try {
    if (androidSharing) await androidSharing.shareAsync(file);
    else await shareAsync(file, { mimeType: "image/png", UTI: "public.png" });
  } finally {
    // 공유 대상 앱이 파일을 열 시간을 준 뒤 임시 파일을 지운다.
    setTimeout(() => releaseCapture(file), 60_000);
  }
}
