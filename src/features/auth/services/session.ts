import { unregisterAndroidPushTokens } from "@/features/notifications/services/androidPushTokens";
import { resetModerationFixtures } from "@/features/moderation/stores/moderationStore";
import { getApiBaseUrl } from "@/api/apiConfig";
import { createApiClient } from "@/api/createApiClient";
import { createSessionManager } from "./createSessionManager";
import { tokenStorage } from "./tokenStorage";
const transport = createApiClient(getApiBaseUrl);
export const session = createSessionManager(
  transport,
  tokenStorage,
  resetModerationFixtures,
  (token) =>
    unregisterAndroidPushTokens((path, options) =>
      transport(path, { ...options, token })
    )
);
