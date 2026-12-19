import { AndroidImportance } from "expo-notifications";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { getApiBaseUrl } from "@/api/apiConfig";
import type { RequestOptions } from "@/api/createApiClient";
import appConfig from "../../../../app.json";

type SendTokenRequest = (
  path: string,
  options: RequestOptions
) => Promise<unknown>;

const TOKEN_PATH = "/api/push/tokens";
const TOKEN_STORAGE_KEY = "quoteme.android-push-tokens";

async function readRegisteredTokens() {
  const raw = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
  const stored: unknown = raw ? JSON.parse(raw) : [];
  return new Set<string>(
    Array.isArray(stored)
      ? stored.filter(
          (token): token is string => typeof token === "string" && !!token
        )
      : []
  );
}

async function saveRegisteredTokens(tokens: Set<string>) {
  if (tokens.size === 0) {
    await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
    return;
  }
  await SecureStore.setItemAsync(
    TOKEN_STORAGE_KEY,
    JSON.stringify([...tokens])
  );
}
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
        const registeredTokens = await readRegisteredTokens();
        if (!active) return;
        // 응답을 받지 못해도 서버에 등록됐을 수 있어 로그아웃 시 삭제를 시도한다.
        if (!registeredTokens.has(token.data)) {
          registeredTokens.add(token.data);
          await saveRegisteredTokens(registeredTokens);
        }
        if (!active) return;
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
          await saveRegisteredTokens(registeredTokens);
        }
      })
      .catch(() => {
        // 푸시 등록 실패와 로그인 상태는 별개로 처리한다.
      });
  }

  void (async () => {
    await Notifications.setNotificationChannelAsync("default", {
      name: appConfig.expo.name,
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
  if (Platform.OS !== "android" || !canSyncPushTokens()) return;
  await pendingRegistration;
  try {
    const registeredTokens = await readRegisteredTokens();
    if (registeredTokens.size === 0) return;
    await Promise.allSettled(
      Array.from(registeredTokens, async (token) => {
        await request(TOKEN_PATH, { method: "DELETE", body: { token } });
        registeredTokens.delete(token);
      })
    );
    await saveRegisteredTokens(registeredTokens);
  } catch {
    // 저장소를 사용할 수 없어도 세션 로그아웃은 진행한다.
  }
}
