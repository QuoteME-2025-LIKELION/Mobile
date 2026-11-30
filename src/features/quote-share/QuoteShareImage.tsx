import { Image } from "expo-image";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { QuoteShareData } from "./useQuoteImageShare";
import { styles } from "./QuoteShareImage.styles";

const months = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const weekdays = [
  "일요일",
  "월요일",
  "화요일",
  "수요일",
  "목요일",
  "금요일",
  "토요일",
];

export function QuoteShareImage({
  quote,
  onReady,
  onError,
}: {
  quote: QuoteShareData;
  onReady: (view: ComponentRef<typeof View>) => void;
  onError: () => void;
}) {
  const target = useRef<ComponentRef<typeof View>>(null);
  const started = useRef(false);
  const [laidOut, setLaidOut] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const date = new Date(`${quote.date.slice(0, 10)}T12:00:00`);
  const year = String(quote.authorBirthYear ?? "");

  useEffect(() => {
    if (!laidOut || !imageReady || started.current) return;
    const frame = requestAnimationFrame(() => {
      if (!target.current || started.current) return;
      started.current = true;
      onReady(target.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [imageReady, laidOut, onReady]);

  return (
    <View
      ref={target}
      collapsable={false}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      onLayout={() => setLaidOut(true)}
      style={styles.image}
    >
      <Image
        source={require("@/assets/images/share/quote-background.png")}
        style={StyleSheet.absoluteFill}
        contentFit="fill"
        onLoad={() => setImageReady(true)}
        onError={onError}
        accessible={false}
      />
      <Text allowFontScaling={false} style={styles.month}>
        {months[date.getMonth()]}
      </Text>
      <Text allowFontScaling={false} style={styles.weekday}>
        {weekdays[date.getDay()]}
      </Text>
      <Text allowFontScaling={false} style={styles.day}>
        {date.getDate()}
      </Text>
      <View style={styles.quote}>
        <Text allowFontScaling={false} style={styles.mark}>
          “
        </Text>
        <Text
          allowFontScaling={false}
          numberOfLines={3}
          adjustsFontSizeToFit
          style={styles.content}
        >
          {quote.content.replace(/\s+/gu, " ").trim()}
        </Text>
      </View>
      <View style={styles.credit}>
        <Text allowFontScaling={false} numberOfLines={2} style={styles.author}>
          {quote.authorName}
          {/^[0-9]{4}$/.test(year) &&
          Number(year) >= 1900 &&
          Number(year) <= new Date().getFullYear()
            ? ` (${year}~)`
            : ""}
        </Text>
        {quote.taggedNames.length > 0 && (
          <Text
            allowFontScaling={false}
            numberOfLines={3}
            adjustsFontSizeToFit
            style={styles.tags}
          >
            {`with ${quote.taggedNames.join(", ")}`}
          </Text>
        )}
      </View>
      <Text allowFontScaling={false} style={styles.brand}>
        QuoteMe
      </Text>
    </View>
  );
}
