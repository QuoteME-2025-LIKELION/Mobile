import { AndroidImportance } from "expo-notifications";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { getApiBaseUrl } from "@/api/apiConfig";
import type { RequestOptions } from "@/api/createApiClient";

type SendTokenRequest = (
  path: string,
  options: RequestOptions
) => Promise<unknown>;

const TOKEN_PATH = "/api/push/tokens";
const registeredTokens = new Set<string>();
let pendingRegistration: Promise<void> = Promise.resolve();

function canSyncPushTokens() {
  try {
    return new URL(getApiBaseUrl()).protocol === "https:";
  } catch {
    return false;
  }
}

export function startAndroidPushRegistration(request: SendTokenRequest) {
  if (Platform.OS !== "android") return;
  let active = true;
  let subscription:
    | ReturnType<typeof Notifications.addPushTokenListener>
    | undefined;

  function register(token: Notifications.DevicePushToken) {
    if (token.type !== "android") return;
    pendingRegistration = pendingRegistration
      .then(async () => {
        if (!active) return;
        // 응답을 받지 못해도 서버에 등록됐을 수 있어 로그아웃 시 삭제를 시도한다.
        registeredTokens.add(token.data);
        await request(TOKEN_PATH, {
          method: "POST",
          body: { token: token.data, platform: "ANDROID" },
        });
        for (const previousToken of registeredTokens) {
          if (previousToken === token.data) continue;
          await request(TOKEN_PATH, {
            method: "DELETE",
            body: { token: previousToken },
          });
          registeredTokens.delete(previousToken);
        }
      })
      .catch(() => {
        // 푸시 등록 실패와 로그인 상태는 별개로 처리한다.
      });
  }

  void (async () => {
    await Notifications.setNotificationChannelAsync("default", {
      name: "QuoteME",
      importance: AndroidImportance.DEFAULT,
    });
    if (!active) return;
    const current = await Notifications.getPermissionsAsync();
    if (!active) return;
    const permission =
      current.granted || !current.canAskAgain
        ? current
        : await Notifications.requestPermissionsAsync();
    if (!active || !permission.granted || !canSyncPushTokens()) return;

    let rotated = false;
    subscription = Notifications.addPushTokenListener((token) => {
      rotated = true;
      register(token);
    });
    const token = await Notifications.getDevicePushTokenAsync();
    if (!rotated) register(token);
  })().catch(() => {
    // 권한이나 기기 토큰을 확인할 수 없으면 푸시 등록을 보류한다.
  });

  return () => {
    active = false;
    subscription?.remove();
  };
}

export async function unregisterAndroidPushTokens(request: SendTokenRequest) {
  if (!canSyncPushTokens()) return;
  await pendingRegistration;
  await Promise.allSettled(
    Array.from(registeredTokens, async (token) => {
      await request(TOKEN_PATH, { method: "DELETE", body: { token } });
      registeredTokens.delete(token);
    })
  );
}
