import { useRef, useState, type ComponentRef } from "react";
import type { View } from "react-native";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { captureRef, releaseCapture } from "react-native-view-shot";

export type QuoteShareData = {
  date: string;
  content: string;
  authorName: string;
  authorBirthYear?: string | number | null;
  taggedNames: string[];
};

export function useQuoteImageShare() {
  const [quote, setQuote] = useState<QuoteShareData | null>(null);
  const [toast, setToast] = useState("");
  const busy = useRef(false);

  function fail() {
    busy.current = false;
    setQuote(null);
    setToast("명언 이미지를 공유하지 못했어요.");
  }

  return {
    quote,
    toast,
    closeToast: () => setToast(""),
    open: (data: QuoteShareData) => {
      if (busy.current || !data.content.trim()) return;
      busy.current = true;
      setToast("");
      setQuote(data);
    },
    fail,
    share: async (view: ComponentRef<typeof View>) => {
      let file: string | undefined;
      try {
        if (!(await isAvailableAsync())) {
          fail();
          return;
        }
        file = await captureRef(view, {
          format: "png",
          result: "tmpfile",
          width: 1080,
          height: 1350,
          fileName: "QuoteMe",
        });
        await shareAsync(file, { mimeType: "image/png", UTI: "public.png" });
        busy.current = false;
        setQuote(null);
      } catch {
        fail();
      } finally {
        // 공유 대상 앱이 파일을 열 시간을 준 뒤 임시 파일을 지운다.
        if (file) {
          const capture = file;
          setTimeout(() => releaseCapture(capture), 60_000);
        }
      }
    },
  };
}
