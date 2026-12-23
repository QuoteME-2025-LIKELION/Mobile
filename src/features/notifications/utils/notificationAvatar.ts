import type { Member } from "@/features/friend-group/services/friendGroupApi";
import type { NotificationItem } from "../constants/notificationTypes";

type Sender = Pick<NotificationItem, "type" | "targetId" | "senderName">;

export function createNotificationAvatar(friends: Member[]) {
  const byId = new Map<number, string>();
  const byName = new Map<string, string | undefined>();
  for (const friend of friends) {
    const photo = friend.profileImage?.trim() || undefined;
    if (photo) byId.set(friend.id, photo);
    // 사진이 없는 동명이인도 중복으로 처리한다.
    byName.set(
      friend.nickname,
      byName.has(friend.nickname) ? undefined : photo
    );
  }

  return ({ type, targetId, senderName }: Sender) => {
    if (type === "GROUP_INVITE" || type === "TAG" || type.startsWith("TAG_")) {
      // 그룹 초대와 태그의 targetId는 그룹 또는 명언 번호다.
      return senderName ? byName.get(senderName) : undefined;
    }
    if (
      type === "POKE" ||
      type === "FRIEND_ACCEPTED" ||
      type === "FRIEND_REQUEST"
    ) {
      return targetId != null ? byId.get(targetId) : undefined;
    }
    return undefined;
  };
}

export function notificationLetter(type: string) {
  return type.startsWith("GROUP") ? "G" : "Q";
}
