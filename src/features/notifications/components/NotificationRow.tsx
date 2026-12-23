import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { AppText } from "@/components/AppText";
import { notificationLetter } from "../utils/notificationAvatar";
import type { NotificationItem } from "../constants/notificationTypes";
import {
  getNotificationCategory,
  formatNotificationTime,
} from "../utils/notificationPresentation";
import { styles } from "./NotificationRow.styles";
export function NotificationRow({
  item,
  photo,
  refreshCount,
  onPress,
  last = false,
}: {
  item: NotificationItem;
  photo?: string;
  refreshCount: number;
  onPress: () => void;
  last?: boolean;
}) {
  const [failedPhoto, setFailedPhoto] = useState<{
    uri: string;
    refreshCount: number;
  }>();
  const photoFailed =
    failedPhoto?.uri === photo && failedPhoto?.refreshCount === refreshCount;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${getNotificationCategory(item)}, ${item.message}, ${formatNotificationTime(item.createdAt)}, ${item.isRead ? "읽은 알림" : "읽지 않은 알림"}`}
      onPress={onPress}
      style={[styles.row, last && styles.last]}
    >
      {photo && !photoFailed ? (
        <Image
          accessible={false}
          source={{ uri: photo }}
          recyclingKey={photo}
          contentFit="cover"
          style={styles.icon}
          onError={() => setFailedPhoto({ uri: photo, refreshCount })}
        />
      ) : (
        <View
          accessible={false}
          style={[styles.icon, !item.isRead && styles.unreadIcon]}
        >
          <AppText style={[styles.iconText, item.isRead && styles.readIcon]}>
            {notificationLetter(item.type)}
          </AppText>
        </View>
      )}
      <View style={styles.body}>
        <View style={styles.textBox}>
          <AppText style={styles.category}>
            {getNotificationCategory(item)}
          </AppText>
          <AppText style={[styles.message, item.isRead && styles.readMessage]}>
            {item.message}
          </AppText>
        </View>
        <AppText style={styles.time}>
          {formatNotificationTime(item.createdAt)}
        </AppText>
      </View>
    </Pressable>
  );
}
