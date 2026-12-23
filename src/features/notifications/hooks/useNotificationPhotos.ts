import { useEffect, useState } from "react";
import { useIsFocused } from "expo-router";
import { friendGroupApi } from "@/features/friend-group/services/friendGroupApi";
import { createNotificationAvatar } from "../utils/notificationAvatar";

const noPhoto = createNotificationAvatar([]);

// 사진 조회가 느리거나 실패해도 알림은 바로 읽을 수 있다.
export function useNotificationPhotos(refreshing: boolean) {
  const focused = useIsFocused();
  const [getPhoto, setPhotoLookup] = useState(() => noPhoto);
  useEffect(() => {
    if (!focused || refreshing) return;
    const controller = new AbortController();
    const { signal } = controller;
    void friendGroupApi
      .friends(signal)
      .then(createNotificationAvatar)
      .then(
        (lookup) => {
          if (!signal.aborted) setPhotoLookup(() => lookup);
        },
        () => {
          if (!signal.aborted) setPhotoLookup(() => noPhoto);
        }
      );
    return () => controller.abort();
  }, [focused, refreshing]);
  return getPhoto;
}
