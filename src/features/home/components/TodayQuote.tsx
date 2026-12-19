import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { AppText } from "@/components/AppText";
import { FeedIcon } from "./FeedCard";
import { splitHomeQuote } from "../utils/splitHomeQuote";
import type { MyQuote } from "../types/homeTypes";
import { styles } from "./TodayQuote.styles";
type Props = {
  quote: MyQuote | null;
  date?: string;
  onEditTags?: () => void;
  onShare?: () => void;
  showShare?: boolean;
  onBookmark?: () => void;
  bookmarkPending?: boolean;
  tagMenuOpen: boolean;
  onTagMenuChange: (open: boolean) => void;
};

export function TodayQuote({
  quote,
  date,
  onEditTags,
  onShare,
  showShare = true,
  onBookmark,
  bookmarkPending,
  tagMenuOpen,
  onTagMenuChange,
}: Props) {
  const posted = quote !== null;
  const tags = quote?.tags ?? [];
  const today = date ? new Date(`${date}T12:00:00`) : new Date();
  const lines = posted
    ? splitHomeQuote(quote!.content)
    : ["오늘 있었던 일을 바탕으로", "나만의 명언을 남겨보세요."];
  const editTags = onEditTags
    ? () => {
        onTagMenuChange(false);
        onEditTags();
      }
    : undefined;
  const closeTags = () => onTagMenuChange(false);
  const hasTagMenu = tags.length > 0 || !!editTags;

  return (
    <View style={styles.card}>
      <Pressable accessibilityLabel="월 표시" onPress={closeTags}>
        <AppText style={styles.month}>
          {today.toLocaleDateString("en-US", { month: "short" }).toLowerCase()}
        </AppText>
      </Pressable>
      <AppText style={styles.weekday}>
        {today.toLocaleDateString("ko-KR", { weekday: "long" })}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={posted ? "오늘의 명언" : "오늘의 명언 작성"}
        disabled={posted && !editTags}
        accessibilityState={{ disabled: posted && !editTags }}
        onPress={posted ? editTags : () => router.push("/write")}
        style={styles.quoteRow}
      >
        <AppText
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={styles.day}
        >
          {today.getDate()}
        </AppText>
        <View style={styles.lines}>
          {lines.map((line, index) => (
            <View key={index} style={styles.line}>
              <AppText style={[styles.text, !posted && styles.placeholder]}>
                {line}
              </AppText>
            </View>
          ))}
        </View>
      </Pressable>
      <View style={styles.bottom}>
        {posted && (
          <>
            <View style={styles.tagAnchor}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`태그된 친구 ${tags.length}명`}
                disabled={!hasTagMenu}
                accessibilityState={{
                  expanded: tagMenuOpen,
                  disabled: !hasTagMenu,
                }}
                onPress={() => onTagMenuChange(!tagMenuOpen)}
                style={styles.tagButton}
                hitSlop={8}
              >
                <Image
                  source={require("@/assets/images/feed/own-user.svg")}
                  style={styles.userIcon}
                  accessible={false}
                />
                <AppText style={styles.tagCount}>{tags.length}</AppText>
              </Pressable>
              {hasTagMenu && tagMenuOpen && (
                <View style={styles.tagMenu}>
                  {tags.map((name, index) => (
                    <View key={`${name}-${index}`} style={styles.tagName}>
                      <AppText style={styles.tagNameText}>{name}</AppText>
                    </View>
                  ))}
                  {editTags && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={editTags}
                      style={styles.editTag}
                    >
                      <AppText style={styles.editText}>
                        {tags.length ? "수정하기" : "추가하기"}
                      </AppText>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
            <View style={styles.author} onTouchStart={closeTags}>
              <View style={styles.divider} />
              <AppText numberOfLines={1} style={styles.authorText}>
                {quote?.nickname}
                {quote?.birthYear ? `(${quote.birthYear}~)` : ""}
              </AppText>
            </View>
            <View style={styles.actions} onTouchStart={closeTags}>
              <FeedIcon
                label={
                  quote.isBookmarked ? "내 명언 북마크 해제" : "내 명언 북마크"
                }
                onPress={onBookmark}
                disabled={bookmarkPending}
                source={
                  quote.isBookmarked
                    ? require("@/assets/images/archive/bookmark-filled.svg")
                    : require("@/assets/images/feed/own-bookmark-outline.svg")
                }
              />
              {showShare && (
                <FeedIcon
                  label="내 명언 공유하기"
                  onPress={onShare}
                  source={require("@/assets/images/feed/own-share.svg")}
                />
              )}
            </View>
          </>
        )}
      </View>
      {posted && hasTagMenu && tagMenuOpen && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="태그 목록 닫기"
          style={styles.dismiss}
          onPress={closeTags}
        />
      )}
    </View>
  );
}
