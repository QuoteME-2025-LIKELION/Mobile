import type { Member } from "@/features/friend-group/services/friendGroupApi";
import type { NotificationItem } from "../constants/notificationTypes";

type Sender = Pick<NotificationItem, "type" | "targetId">;

export function createNotificationAvatar(friends: Member[]) {
  const byId = new Map<number, string>();
  for (const friend of friends) {
    const photo = friend.profileImage?.trim() || undefined;
    if (photo) byId.set(friend.id, photo);
  }

  return ({ type, targetId }: Sender) => {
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
