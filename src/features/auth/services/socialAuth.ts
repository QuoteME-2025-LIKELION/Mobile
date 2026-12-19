import { requireOptionalNativeModule } from "expo";
import { openAuthSessionAsync } from "expo-web-browser";
import { getApiBaseUrl } from "@/api/apiConfig";
import { ApiError } from "@/api/createApiClient";
import {
  SOCIAL_CALLBACK,
  type AuthMode,
  type SocialProvider,
} from "../constants/socialAuth";
import { session } from "./session";

type SocialMode = AuthMode | "link";
type PkceModule = {
  createAsync(): Promise<{ verifier: string; challenge: string }>;
};
export type LinkedAccount = { provider: string };

class SocialAuthError extends Error {}

export function socialAuthMessage(error: unknown, mode: SocialMode) {
  if (error instanceof SocialAuthError) return error.message;
  if (error instanceof ApiError) {
    if (error.code === "400-30" || error.code === "400-32")
      return "인증이 만료되었거나 유효하지 않아요.";
    if (error.code === "409-2") return "이미 연동된 계정이에요.";
    if (mode === "link" && error.status === 403)
      return "이 계정은 연동할 수 없어요.";
  }
  if (mode === "link") return "계정을 연동하지 못했어요.";
  return mode === "signup"
    ? "회원가입에 실패했어요."
    : "소셜 로그인에 실패했어요.";
}

function callbackCode(url: string, provider: SocialProvider, mode: SocialMode) {
  if (!url.startsWith(`${SOCIAL_CALLBACK}?`) || url.includes("#"))
    throw new Error("Invalid OAuth callback");
  const params = new URL(url).searchParams;
  const reason = params.get("reason");
  if (reason !== null) {
    switch (reason) {
      case "account_not_found":
        throw new SocialAuthError("가입된 계정이 없어요.");
      case "email_not_verified":
        throw new SocialAuthError("소셜 계정의 이메일 인증이 필요해요.");
      case "already_linked":
      case "provider_already_linked":
        throw new SocialAuthError("이미 연동된 계정이에요.");
      default:
        throw new Error("OAuth failed");
    }
  }
  const codes = params.getAll("code");
  const linked = params.getAll("linked");
  if (
    codes.length !== 1 ||
    !/^[A-Za-z0-9_-]+$/.test(codes[0]) ||
    (mode === "link"
      ? linked.length !== 1 || linked[0] !== provider
      : linked.length !== 0)
  )
    throw new Error("Invalid OAuth response");
  return codes[0];
}

async function startLink(
  provider: SocialProvider,
  challenge: string,
  signal: AbortSignal
) {
  const { authorizationUrl } = await session.request<{
    authorizationUrl: string;
  }>(`/api/profile/account/link/${provider}/start`, {
    method: "POST",
    signal,
    body: {
      redirectUri: SOCIAL_CALLBACK,
      codeChallenge: challenge,
      codeChallengeMethod: "S256",
    },
  });
  const url = new URL(authorizationUrl);
  if (
    url.origin !== getApiBaseUrl() ||
    url.username ||
    url.password ||
    url.hash ||
    url.pathname !== "/oauth2/link" ||
    !url.searchParams.get("ticket") ||
    url.searchParams.get("provider") !== provider
  )
    throw new Error("Invalid account link URL");
  return authorizationUrl;
}

function loginUrl(provider: SocialProvider, mode: AuthMode, challenge: string) {
  const params = new URLSearchParams({
    mode,
    client: "app",
    redirect_uri: SOCIAL_CALLBACK,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  return `${getApiBaseUrl()}/oauth2/authorization/${provider}?${params}`;
}

// 브라우저를 연 요청만 검증값을 보유한다. 취소하거나 앱이 종료되면 새 인증을 시작한다.
export async function authenticateSocial(
  provider: SocialProvider,
  mode: SocialMode,
  signal: AbortSignal
) {
  const initial = session.getSnapshot();
  const current = () => {
    const auth = session.getSnapshot();
    return (
      !signal.aborted &&
      !auth.busy &&
      (mode === "link"
        ? auth.status === "authenticated" &&
          auth.member?.id === initial.member?.id
        : auth.status === "anonymous")
    );
  };
  if (!current()) return;
  const pkce = requireOptionalNativeModule<PkceModule>("QuotePkce");
  if (!pkce)
    throw new SocialAuthError(
      __DEV__
        ? "새 개발 빌드를 설치해 주세요."
        : "소셜 인증을 사용할 수 없어요."
    );
  const { verifier, challenge } = await pkce.createAsync();
  if (!current()) return;
  const url =
    mode === "link"
      ? await startLink(provider, challenge, signal)
      : loginUrl(provider, mode, challenge);
  if (!current()) return;
  const result = await openAuthSessionAsync(url, SOCIAL_CALLBACK);
  if (!current() || result.type === "cancel" || result.type === "dismiss")
    return;
  if (result.type !== "success")
    throw new Error("Authentication browser unavailable");
  const code = callbackCode(result.url, provider, mode);
  const body = { code, codeVerifier: verifier };
  if (mode !== "link") {
    await session.login(body, mode === "signup" ? provider : undefined);
    return;
  }
  const { linkedAccounts } = await session.request<{
    linkedAccounts: LinkedAccount[];
  }>("/api/profile/account/link/confirm", { method: "POST", body, signal });
  if (
    !linkedAccounts.some(
      (account) => account.provider === provider.toUpperCase()
    )
  )
    throw new Error("Account link was not confirmed");
  return linkedAccounts;
}
