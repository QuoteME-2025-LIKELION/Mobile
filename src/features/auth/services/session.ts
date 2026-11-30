import { resetModerationFixtures } from "@/features/moderation/stores/moderationStore";
import { getApiBaseUrl } from "@/api/apiConfig";
import { createApiClient } from "@/api/createApiClient";
import { createSessionManager } from "./createSessionManager";
import { tokenStorage } from "./tokenStorage";
export const session = createSessionManager(
  createApiClient(getApiBaseUrl),
  tokenStorage,
  resetModerationFixtures
);
