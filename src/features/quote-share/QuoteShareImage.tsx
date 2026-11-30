import { Image } from "expo-image";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { StyleSheet, Text, View, type TextLayoutEvent } from "react-native";
import type { QuoteShareData } from "./useQuoteImageShare";
import { CREDIT_GAP, CREDIT_WIDTH, styles } from "./QuoteShareImage.styles";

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

function singleLineWidth(event: TextLayoutEvent) {
  const lines = event.nativeEvent.lines;
  return lines.length === 1 ? Math.ceil(lines[0].width) + 2 : Infinity;
}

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
  const [creditReady, setCreditReady] = useState(false);
  const [authorWidth, setAuthorWidth] = useState<number>();
  const [tagsWidth, setTagsWidth] = useState<number>();
  const date = new Date(`${quote.date.slice(0, 10)}T12:00:00`);
  const year = String(quote.authorBirthYear ?? "");
  const validYear =
    /^[0-9]{4}$/.test(year) &&
    Number(year) >= 1900 &&
    Number(year) <= new Date().getFullYear();
  const author = validYear
    ? `${quote.authorName} (${year}~)`
    : quote.authorName;
  const tags =
    quote.taggedNames.length > 0 ? `with ${quote.taggedNames.join(", ")}` : "";
  const measuring =
    Boolean(tags) && (authorWidth === undefined || tagsWidth === undefined);
  const sameRow =
    Boolean(tags) &&
    authorWidth !== undefined &&
    tagsWidth !== undefined &&
    authorWidth + CREDIT_GAP + tagsWidth <= CREDIT_WIDTH;

  useEffect(() => {
    if (!laidOut || !imageReady || !creditReady || started.current) return;
    const frame = requestAnimationFrame(() => {
      if (!target.current || started.current) return;
      started.current = true;
      onReady(target.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [creditReady, imageReady, laidOut, onReady]);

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
      {measuring ? (
        <View key="measure-credit" style={styles.creditMeasure}>
          <Text
            allowFontScaling={false}
            style={styles.author}
            onTextLayout={(event) => setAuthorWidth(singleLineWidth(event))}
          >
            {author}
          </Text>
          <Text
            allowFontScaling={false}
            style={styles.tags}
            onTextLayout={(event) => setTagsWidth(singleLineWidth(event))}
          >
            {tags}
          </Text>
        </View>
      ) : (
        <View
          key="credit"
          style={[styles.credit, sameRow && styles.creditRow]}
          onLayout={() => setCreditReady(true)}
        >
          <Text
            allowFontScaling={false}
            numberOfLines={sameRow ? 1 : 2}
            style={[styles.author, sameRow && { width: authorWidth }]}
          >
            {author}
          </Text>
          {tags && (
            <Text
              allowFontScaling={false}
              numberOfLines={sameRow ? 1 : 3}
              adjustsFontSizeToFit={!sameRow}
              style={[styles.tags, sameRow && styles.tagsInRow]}
            >
              {tags}
            </Text>
          )}
        </View>
      )}
      <Text allowFontScaling={false} style={styles.brand}>
        QuoteMe
      </Text>
    </View>
  );
}
