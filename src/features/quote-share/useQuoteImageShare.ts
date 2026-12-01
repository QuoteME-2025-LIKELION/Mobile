import { useRef, useState, type ComponentRef } from "react";
import type { View } from "react-native";
import { shareQuoteImage, supportsQuoteImageSharing } from "./shareQuoteImage";

export type QuoteShareData = {
  date: string;
  content: string;
  authorName: string;
  authorBirthYear?: string | number | null;
  taggedNames: string[];
};

// 공유 이미지 렌더링이 준비되면 네이티브 공유 흐름에 넘긴다.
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
    available: supportsQuoteImageSharing,
    quote,
    toast,
    closeToast: () => setToast(""),
    open: (data: QuoteShareData) => {
      if (!supportsQuoteImageSharing || busy.current || !data.content.trim())
        return;
      busy.current = true;
      setToast("");
      setQuote(data);
    },
    fail,
    share: async (view: ComponentRef<typeof View>) => {
      try {
        await shareQuoteImage(view);
        busy.current = false;
        setQuote(null);
      } catch {
        fail();
      }
    },
  };
}
