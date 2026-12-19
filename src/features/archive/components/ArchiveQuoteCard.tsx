import { Image } from "expo-image";
import { Pressable, View } from "react-native";
import { AppText } from "@/components/AppText";
import { QuoteText } from "@/components/QuoteText";
import type { ArchiveQuote } from "../services/archiveApi";
import { styles } from "./ArchiveQuoteCard.styles";

export function ArchiveQuoteCard({
  quote,
  onShare,
  onOpen,
  onBookmark,
  bookmarkPending = false,
  showOriginalContent = false,
}: {
  quote: ArchiveQuote;
  onShare?: () => void;
  onOpen?: () => void;
  onBookmark?: () => void;
  bookmarkPending?: boolean;
  showOriginalContent?: boolean;
}) {
  const birthYear = quote.birthYear;
  return (
    <View style={styles.card}>
      <Pressable
        style={styles.body}
        accessibilityRole={onOpen ? "button" : undefined}
        onPress={onOpen}
        disabled={!onOpen}
      >
        <AppText style={styles.author}>
          {quote.nickname}
          {birthYear !== null &&
            birthYear > 0 &&
            birthYear <= new Date().getFullYear() &&
            ` (${birthYear}~)`}
        </AppText>
        <QuoteText key={quote.content} content={quote.content} />
        {showOriginalContent && quote.originalContent ? (
          <AppText style={styles.original}>{quote.originalContent}</AppText>
        ) : null}
      </Pressable>
      <View style={styles.actions}>
        <View style={styles.tags}>
          <Image
            source={require("@/assets/images/feed/own-user.svg")}
            style={styles.icon}
            accessible={false}
          />
          <View style={styles.names}>
            {quote.tags.map((name, index) => (
              <AppText key={`${name}-${index}`} style={styles.tag}>
                {name}
                {index === quote.tags.length - 1 ? "\u00a0+" : ""}
              </AppText>
            ))}
          </View>
        </View>
        <View style={styles.buttons}>
          <Pressable
            disabled={!onBookmark || bookmarkPending}
            onPress={onBookmark}
            accessibilityRole="button"
            accessibilityLabel={quote.isBookmarked ? "북마크 취소" : "북마크"}
            accessibilityState={{
              disabled: !onBookmark || bookmarkPending,
              selected: Boolean(quote.isBookmarked),
            }}
            hitSlop={8}
          >
            <Image
              source={
                quote.isBookmarked
                  ? require("@/assets/images/archive/bookmark-filled.svg")
                  : require("@/assets/images/feed/own-bookmark-outline.svg")
              }
              style={styles.icon}
              accessible={false}
            />
          </Pressable>
          <Pressable
            disabled={!onShare}
            onPress={onShare}
            accessibilityRole="button"
            accessibilityLabel="공유하기"
            accessibilityState={{ disabled: !onShare }}
            hitSlop={8}
          >
            <Image
              source={require("@/assets/images/feed/own-share.svg")}
              style={styles.icon}
              accessible={false}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
