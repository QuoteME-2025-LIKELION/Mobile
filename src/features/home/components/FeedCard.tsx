import { Image, type ImageSource } from "expo-image";
import { useRef, type ComponentRef } from "react";
import { Pressable, View, type ViewProps } from "react-native";
import { colors } from "@/styles/theme";
import { AppText } from "@/components/AppText";
import { QuoteText } from "@/components/QuoteText";
import type { FeedItem } from "../types/homeTypes";
import { styles } from "./FeedCard.styles";
import type { MenuAnchor } from "@/features/moderation/hooks/useFeedModeration";
const TAG_LABELS = {
  LOADING: "태그 요청 상태 확인 중",
  ERROR: "태그 요청 상태 확인 불가",
  NONE: "태그 요청하기",
  PENDING: "태그 요청됨",
  ACCEPTED: "태그 재요청 불가",
  REJECTED: "태그 다시 요청하기",
};
const TAG_HINTS = {
  LOADING: "태그 요청을 확인 중이에요.",
  ERROR: "태그 요청을 확인하지 못했어요.",
  PENDING: "이미 태그를 요청했어요. 수락을 기다려 주세요.",
  ACCEPTED: "이미 수락된 태그 요청이에요.",
};

export function FeedCard({
  item,
  onMore,
  onShare,
  onBookmark,
  bookmarkPending,
  poke,
  onRequestTag,
  onTagInfo,
  onLayout,
}: {
  item: FeedItem;
  onShare?: () => void;
  onBookmark?: () => void;
  bookmarkPending?: boolean;
  poke?: { sent: boolean; busy: boolean; onPress?: () => void };
  onRequestTag?: () => void;
  onTagInfo?: (message: string) => void;
  onLayout?: ViewProps["onLayout"];
  onMore?: (item: FeedItem, anchor: MenuAnchor) => void;
}) {
  const moreRef = useRef<ComponentRef<typeof View>>(null);
  const silenced = item.content === null;
  const tagStatus = item.tagStatus ?? "LOADING";
  const tagLabel = tagStatus === "TAGGED" ? null : TAG_LABELS[tagStatus];
  const tagHint =
    tagStatus !== "TAGGED" && tagStatus !== "NONE" && tagStatus !== "REJECTED"
      ? TAG_HINTS[tagStatus]
      : null;
  const content = item.content ?? "때로는 침묵이 가장 큰 지혜다";
  return (
    <View style={styles.card} onLayout={onLayout}>
      <View style={styles.profile}>
        <Image
          source={
            item.profileImage
              ? { uri: item.profileImage }
              : require("@/assets/images/profile/default-profile.png")
          }
          style={styles.avatar}
          accessible={false}
        />
        <View style={styles.profileInfo}>
          <AppText style={styles.nickname}>{item.nickname}</AppText>
          {item.introduction ? (
            <AppText numberOfLines={1} style={styles.bio}>
              {item.introduction}
            </AppText>
          ) : null}
        </View>
        {item.timeAgo ? (
          <AppText style={styles.time}>{item.timeAgo}</AppText>
        ) : null}
        <Pressable
          ref={moreRef}
          disabled={!onMore}
          onPress={
            onMore
              ? () =>
                  moreRef.current?.measureInWindow((x, y, width, height) =>
                    onMore(item, { x, y, width, height })
                  )
              : undefined
          }
          accessibilityRole="button"
          accessibilityLabel={`${item.nickname} 더보기`}
          accessibilityState={{ disabled: !onMore }}
          hitSlop={8}
        >
          <AppText style={styles.more}>⋮</AppText>
        </Pressable>
      </View>
      <QuoteText
        key={content}
        content={content}
        variant="feed"
        muted={silenced}
      />
      {(!silenced || poke) && (
        <View style={styles.bottom}>
          <View style={styles.tags}>
            <Image
              source={
                silenced
                  ? require("@/assets/images/feed/nudge-outline.svg")
                  : item.tags.length
                    ? require("@/assets/images/feed/user-active.svg")
                    : require("@/assets/images/feed/user-disabled.svg")
              }
              style={styles.icon}
              accessible={false}
            />
            {poke ? (
              <FeedAction
                onPress={poke.onPress}
                busy={poke.busy}
                muted={poke.sent}
              >
                {poke.sent ? "콕 찔렀어요" : "콕 찌르기"}
              </FeedAction>
            ) : item.tags.length ? (
              <>
                <View style={styles.names}>
                  {item.tags.map((name, index) => (
                    <AppText key={`${name}-${index}`} style={styles.name}>
                      {name}
                    </AppText>
                  ))}
                </View>
                {tagLabel && (
                  <FeedAction
                    label={tagLabel}
                    onPress={
                      tagHint && onTagInfo
                        ? () => onTagInfo(tagHint)
                        : onRequestTag
                    }
                  >
                    +
                  </FeedAction>
                )}
              </>
            ) : tagLabel ? (
              <FeedAction onPress={onRequestTag}>{tagLabel}</FeedAction>
            ) : null}
          </View>
          {!silenced && (
            <View style={styles.actions}>
              <FeedIcon
                label={item.isBookmarked ? "북마크 해제" : "북마크"}
                onPress={onBookmark}
                disabled={bookmarkPending}
                source={
                  item.isBookmarked
                    ? require("@/assets/images/archive/bookmark-filled.svg")
                    : require("@/assets/images/feed/bookmark-outline.svg")
                }
                tintColor={item.isBookmarked ? colors.primary : undefined}
              />
              <FeedIcon
                label="공유하기"
                onPress={onShare}
                source={require("@/assets/images/feed/share.svg")}
              />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

function FeedAction({
  children,
  label,
  onPress,
  busy = false,
  muted = false,
}: {
  children: string;
  label?: string;
  onPress?: () => void;
  busy?: boolean;
  muted?: boolean;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ?? children}
      accessibilityState={{ disabled: !onPress, busy }}
      hitSlop={6}
    >
      <AppText style={[styles.request, (muted || !onPress) && styles.disabled]}>
        {children}
      </AppText>
    </Pressable>
  );
}

export function FeedIcon({
  label,
  source,
  onPress,
  disabled = false,
  tintColor,
}: {
  label: string;
  source: ImageSource;
  onPress?: () => void;
  disabled?: boolean;
  tintColor?: string;
}) {
  const inactive = disabled || !onPress;
  return (
    <Pressable
      disabled={inactive}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive }}
      hitSlop={8}
    >
      <Image
        source={source}
        style={styles.icon}
        tintColor={tintColor}
        accessible={false}
      />
    </Pressable>
  );
}
