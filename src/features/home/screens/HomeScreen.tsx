import { Image, type ImageSource } from "expo-image";
import { useRef, type ComponentRef } from "react";
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "@/components/AppText";
import { FeedCard } from "../components/FeedCard";
import { HomeDrawer } from "../components/HomeDrawer";
import { GroupFilter } from "../components/GroupFilter";
import { TodayQuote } from "../components/TodayQuote";
import { FeedActionsMenu } from "@/features/moderation/components/FeedActionsMenu";
import { ReportDialog } from "@/features/moderation/components/ReportDialog";
import { useFeedModeration } from "@/features/moderation/hooks/useFeedModeration";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ToastMessage } from "@/components/ToastMessage";
import { styles } from "./HomeScreen.styles";
import { QuoteShareImage } from "@/features/quote-share/QuoteShareImage";
import { useQuoteImageShare } from "@/features/quote-share/useQuoteImageShare";
import { useHomeFeed } from "../hooks/useHomeFeed";

// 표시 데이터는 현재 로그인 세션의 서버 응답만 사용한다.
export function HomeScreen({
  feedDate,
  initialQuoteId,
  onClose,
}: { feedDate?: string; initialQuoteId?: number; onClose?: () => void } = {}) {
  const share = useQuoteImageShare();
  const moderation = useFeedModeration();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const pendingScroll = useRef(initialQuoteId !== undefined);
  const {
    hasUnreadNotifications,
    openNotifications,
    ownQuoteError,
    pokeError,
    refresh,
    refreshing,
    refreshError,
    status,
    date,
    profile,
    myQuote,
    drawerOpen,
    tagMenuOpen,
    setTagMenuOpen,
    filterOpen,
    selectedGroupId,
    groups,
    items,
    closeMenus,
    openArchive,
    openDrawer,
    openCreateGroup,
    closeDrawer,
    closeFilter,
    closeTags,
    toggleFilter,
    selectGroup,
    editTags,
    actionToast,
    clearActionToast,
    bookmarkPendingIds,
    toggleBookmark,
    getPokeAction,
    showTagInfo,
    tagTarget,
    tagPending,
    requestTag,
    openTagRequest,
    closeTagRequest,
  } = useHomeFeed(feedDate);
  function revealQuote({ currentTarget }: LayoutChangeEvent) {
    if (
      !pendingScroll.current ||
      !content.current ||
      typeof currentTarget === "number"
    )
      return;
    // 카드의 위치는 내 명언과 그룹 필터 높이를 포함한 전체 피드 기준으로 잰다.
    currentTarget.measureLayout(content.current, (_, y) => {
      if (!pendingScroll.current) return;
      pendingScroll.current = false;
      scroll.current?.scrollTo({ y, animated: false });
    });
  }

  function shareQuote(quote: {
    content: string | null;
    nickname: string;
    birthYear?: string | null;
    tags: string[];
  }) {
    if (quote.content === null) return;
    share.open({
      date,
      content: quote.content,
      authorName: quote.nickname,
      authorBirthYear: quote.birthYear,
      taggedNames: quote.tags,
    });
  }

  return (
    <SafeAreaView style={styles.screen}>
      {onClose ? (
        <View style={styles.header}>
          <HeaderButton
            label="이전 화면으로 돌아가기"
            source={require("@/assets/images/home/return-home.svg")}
            onPress={onClose}
          />
          <HeaderButton
            label="닫기"
            source={require("@/assets/images/write/close.svg")}
            onPress={onClose}
          />
        </View>
      ) : (
        <View style={styles.header} onTouchStart={closeMenus}>
          <HeaderButton
            label="아카이브"
            source={require("@/assets/images/home/archive.svg")}
            onPress={openArchive}
          />
          <View style={styles.headerActions}>
            <HeaderButton
              label={
                hasUnreadNotifications ? "알림, 읽지 않은 알림 있음" : "알림"
              }
              source={
                hasUnreadNotifications
                  ? require("@/assets/images/home/notification-unread.svg")
                  : require("@/assets/images/home/notification.svg")
              }
              onPress={openNotifications}
            />
            <HeaderButton
              label="메뉴"
              source={require("@/assets/images/home/menu.svg")}
              onPress={openDrawer}
            />
          </View>
        </View>
      )}
      <ScrollView
        ref={scroll}
        innerViewRef={content}
        onScrollBeginDrag={() => {
          pendingScroll.current = false;
          closeMenus();
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        <View
          style={{ zIndex: tagMenuOpen ? 4 : 0 }}
          onTouchStart={closeFilter}
        >
          {status === "success" && !ownQuoteError ? (
            <TodayQuote
              quote={myQuote}
              onShare={
                share.available && myQuote
                  ? () => shareQuote(myQuote)
                  : undefined
              }
              onEditTags={myQuote ? editTags : undefined}
              onBookmark={myQuote ? () => toggleBookmark(myQuote) : undefined}
              bookmarkPending={
                myQuote ? bookmarkPendingIds.includes(myQuote.id) : false
              }
              date={date}
              tagMenuOpen={tagMenuOpen}
              onTagMenuChange={setTagMenuOpen}
            />
          ) : status !== "success" ? (
            <View style={[styles.statusBox, styles.statusArea]}>
              {status !== "error" && (
                <ActivityIndicator accessibilityLabel="홈 불러오는 중" />
              )}
            </View>
          ) : null}
        </View>
        <View style={styles.feed} onTouchStart={closeTags}>
          {filterOpen && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="그룹 필터 닫기"
              style={styles.dismissFilter}
              onPress={closeFilter}
            />
          )}
          <GroupFilter
            groups={groups}
            selectedId={selectedGroupId}
            open={filterOpen}
            onToggle={toggleFilter}
            onCreate={openCreateGroup}
            onSelect={selectGroup}
          />
          {status !== "success" ? null : items.length === 0 ? (
            <View style={styles.empty}>
              <AppText style={styles.emptyTitle}>
                {selectedGroupId === null
                  ? "태그할 수 있는 친구가 없어요"
                  : "아직 함께 볼 그룹 멤버가 없어요."}
              </AppText>
              <AppText style={styles.emptySubText}>
                {selectedGroupId === null
                  ? "친구를 추가하고 나중에 태그를 추가할 수 있어요"
                  : "다른 멤버가 참여하면 서로의 명언을 이곳에서 볼 수 있어요."}
              </AppText>
            </View>
          ) : (
            items.map((item) => (
              <FeedCard
                key={`${item.content === null ? "member" : "quote"}-${item.id}`}
                item={item}
                onLayout={
                  item.content !== null && item.id === initialQuoteId
                    ? revealQuote
                    : undefined
                }
                onShare={
                  !share.available || item.content === null
                    ? undefined
                    : () => shareQuote(item)
                }
                onBookmark={
                  item.content === null ? undefined : () => toggleBookmark(item)
                }
                bookmarkPending={bookmarkPendingIds.includes(item.id)}
                poke={getPokeAction(item)}
                onTagInfo={showTagInfo}
                onRequestTag={
                  item.tagStatus === "NONE" || item.tagStatus === "REJECTED"
                    ? () => openTagRequest(item)
                    : undefined
                }
                onMore={(target, anchor) => {
                  closeMenus();
                  moderation.openMenu(
                    {
                      ...target,
                      quoteId: target.content === null ? undefined : target.id,
                    },
                    anchor
                  );
                }}
              />
            ))
          )}
        </View>
      </ScrollView>
      <HomeDrawer
        visible={drawerOpen}
        onClose={closeDrawer}
        profile={profile}
      />
      {moderation.menu && (
        <FeedActionsMenu
          anchor={moderation.menu.anchor}
          canReport={moderation.menu.target.content !== null}
          onReport={() => moderation.choose("report")}
          onBlock={() => moderation.choose("block")}
          onClose={moderation.closeMenu}
        />
      )}
      {moderation.dialog?.kind === "report" && (
        <ReportDialog
          authorName={moderation.dialog.target.nickname}
          isAiGenerated={moderation.dialog.target.isAiGenerated === true}
          onClose={moderation.closeDialog}
          onSubmit={moderation.confirm}
        />
      )}
      <ConfirmDialog
        visible={moderation.dialog?.kind === "block"}
        title={`${moderation.dialog?.target.nickname ?? ""}님을 차단하시겠어요?`}
        description="차단하면 친구 관계가 해제되며, 차단 목록은 계정 관리에서 확인할 수 있습니다"
        dismissLabel="돌아가기"
        confirmLabel="차단"
        onClose={moderation.closeDialog}
        onConfirm={moderation.confirm}
      />
      {tagTarget && (
        <ConfirmDialog
          visible
          title={`${tagTarget.nickname}님의 명언에\n태그를 요청할까요?`}
          description=""
          dismissLabel="취소"
          confirmLabel="요청하기"
          confirmTone="primary"
          busy={tagPending}
          keepOpenOnConfirm
          onClose={closeTagRequest}
          onConfirm={requestTag}
        />
      )}
      {share.quote && (
        <QuoteShareImage
          quote={share.quote}
          onReady={share.share}
          onError={share.fail}
        />
      )}
      <ToastMessage
        message={share.toast || actionToast || moderation.toast}
        errorMessage={
          status === "error" || refreshError
            ? "홈을 불러오지 못했어요."
            : ownQuoteError
              ? "내 명언을 불러오지 못했어요."
              : pokeError
                ? "친구 목록을 불러오지 못했어요."
                : ""
        }
        onClose={
          share.toast
            ? share.closeToast
            : actionToast
              ? clearActionToast
              : moderation.closeToast
        }
      />
    </SafeAreaView>
  );
}

function HeaderButton({
  label,
  source,
  onPress,
}: {
  label: string;
  source: ImageSource;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={!onPress}
      accessibilityState={{ disabled: !onPress }}
      style={styles.headerButton}
    >
      <Image
        source={source}
        style={styles.headerIcon}
        contentFit="contain"
        accessible={false}
      />
    </Pressable>
  );
}
