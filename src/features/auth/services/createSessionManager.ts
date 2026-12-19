import { ApiError, type RequestOptions } from "@/api/createApiClient";
import type { SocialProvider } from "../constants/socialAuth";

export type SessionMember = {
  id: number;
  nickname: string;
  profileCompleted: boolean;
  signupProvider?: SocialProvider;
};
export type SessionSnapshot = {
  status: "loading" | "anonymous" | "authenticated" | "error";
  member: SessionMember | null;
  busy: boolean;
  retryable?: boolean;
  accountDeleted?: boolean;
};
type AuthResponse = {
  data?: {
    accessToken?: unknown;
    refreshToken?: unknown;
    isNewUser?: unknown;
    profileCompleted?: unknown;
    item?: unknown;
  };
};
type Storage = {
  read: () => Promise<string | null>;
  write: (value: string) => Promise<void>;
  remove: () => Promise<void>;
};
type Transport = <T>(path: string, options?: RequestOptions) => Promise<T>;
export class SessionChangedError extends Error {
  constructor() {
    super("Session changed");
    this.name = "SessionChangedError";
  }
}
function token(value: unknown): string {
  if (typeof value !== "string" || !value.trim())
    throw new Error("Invalid token response");
  return value;
}
function member(value: unknown): SessionMember {
  const item = value as SessionMember | null;
  if (
    !item ||
    !Number.isSafeInteger(item.id) ||
    item.id <= 0 ||
    typeof item.nickname !== "string" ||
    typeof item.profileCompleted !== "boolean"
  ) {
    throw new Error("Invalid member response");
  }
  return {
    id: item.id,
    nickname: item.nickname,
    profileCompleted: item.profileCompleted,
  };
}

/** 접근 토큰은 메모리에 유지하고 갱신 토큰만 보안 저장소에 저장한다. 비동기 결과는 세션 세대로 검증한다. */
export function createSessionManager(
  transport: Transport,
  storage: Storage,
  resetSessionData: () => void = () => {},
  beforeLogout: (token: string | null) => Promise<void> = async () => {}
) {
  let snapshot: SessionSnapshot = {
    status: "loading",
    member: null,
    busy: false,
  };
  let accessToken: string | null = null;
  let refreshToken: string | null = null;
  let generation = 0;
  let storageQueue: Promise<unknown> = Promise.resolve();
  let initializeTask: Promise<void> | null = null;
  let loginTask: Promise<void> | null = null;
  let deleteTask: Promise<void> | null = null;
  let logoutTask: Promise<void> | null = null;
  let refreshTask: { generation: number; task: Promise<void> } | null = null;
  const listeners = new Set<() => void>();
  const emit = (next: SessionSnapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };
  const check = (version: number) => {
    if (version !== generation) throw new SessionChangedError();
  };
  // 로그인과 로그아웃의 저장소 작업이 서로 덮어쓰지 않도록 순서대로 실행한다.
  const stored = (action: () => Promise<void>) => {
    const task = storageQueue.then(action, action);
    storageQueue = task.catch(() => {});
    return task;
  };
  async function clear(version: number, accountDeleted = false) {
    check(version);
    generation++;
    accessToken = refreshToken = null;
    resetSessionData();
    emit({ status: "loading", member: null, busy: false });
    try {
      await stored(() => storage.remove());
      emit({
        status: "anonymous",
        member: null,
        busy: false,
        ...(accountDeleted ? { accountDeleted } : {}),
      });
    } catch {
      emit({
        status: "error",
        member: null,
        busy: false,
        ...(accountDeleted ? { accountDeleted } : {}),
      });
      throw new Error("로그인 정보를 지우지 못했어요.");
    }
  }
  // 같은 로그인 세션에서 시작된 요청은 하나의 토큰 재발급을 공유한다.
  async function refresh(version: number) {
    check(version);
    if (logoutTask) throw new SessionChangedError();
    if (refreshTask?.generation === version) return refreshTask.task;
    const currentRefresh = refreshToken;
    const task = (async () => {
      try {
        if (!currentRefresh) throw new Error("Missing refresh token");
        const response = await transport<AuthResponse>("/api/auth/refresh", {
          method: "POST",
          body: { refreshToken: currentRefresh },
        });
        check(version);
        const nextAccess = token(response.data?.accessToken);
        const nextMember = member(response.data?.item);
        // 로그인 중 첫 설정 분기는 사진 저장까지 끝낸 뒤 완료 처리에서 전환한다.
        if (snapshot.member?.id === nextMember.id) {
          nextMember.profileCompleted = snapshot.member.profileCompleted;
          if (snapshot.member.signupProvider)
            nextMember.signupProvider = snapshot.member.signupProvider;
        }
        if (snapshot.status !== "authenticated") resetSessionData();
        accessToken = nextAccess;
        emit({ status: "authenticated", member: nextMember, busy: false });
      } catch (error) {
        if (
          version === generation &&
          error instanceof ApiError &&
          error.status === 401
        )
          await clear(version);
        throw error;
      } finally {
        if (refreshTask?.generation === version) refreshTask = null;
      }
    })();
    refreshTask = { generation: version, task };
    return task;
  }
  async function initialize() {
    if (initializeTask) return initializeTask;
    if (snapshot.status !== "loading" && !snapshot.retryable) return;
    emit({ status: "loading", member: null, busy: false });
    const version = generation;
    initializeTask = (async () => {
      try {
        const saved = await storage.read();
        check(version);
        if (!saved) {
          emit({ status: "anonymous", member: null, busy: false });
          return;
        }
        refreshToken = saved;
        await refresh(version);
      } catch {
        // 인증 거부는 clear에서 처리한다. 일시적 복원 실패는 저장 정보를 유지한다.
        if (version === generation)
          emit({ status: "error", member: null, busy: false, retryable: true });
      }
    })().finally(() => {
      initializeTask = null;
    });
    return initializeTask;
  }
  async function login(
    credentials:
      | { email: string; password: string }
      | { code: string; codeVerifier: string },
    signupProvider?: SocialProvider
  ) {
    if (loginTask) return loginTask;
    if (snapshot.status !== "anonymous")
      throw new Error("로그인 상태를 먼저 확인해 주세요.");
    const version = ++generation;
    emit({ status: "anonymous", member: null, busy: true });
    let storageTouched = false;
    loginTask = (async () => {
      try {
        const path =
          "code" in credentials ? "/api/auth/oauth2/token" : "/api/auth/login";
        const response = await transport<AuthResponse>(path, {
          method: "POST",
          body: credentials,
        });
        check(version);
        const nextAccess = token(response.data?.accessToken);
        const nextRefresh = token(response.data?.refreshToken);
        const nextMember = member(response.data?.item);
        if (
          response.data?.profileCompleted !== undefined &&
          response.data.profileCompleted !== nextMember.profileCompleted
        )
          throw new Error("Invalid profile status");
        // 가입 버튼으로 기존 계정에 로그인할 수도 있어 이번에 생성된 회원만 구분한다.
        if (
          "code" in credentials &&
          signupProvider &&
          response.data?.isNewUser === true &&
          !nextMember.profileCompleted
        )
          nextMember.signupProvider = signupProvider;
        storageTouched = true;
        await stored(async () => {
          check(version);
          await storage.write(nextRefresh);
        });
        check(version);
        accessToken = nextAccess;
        refreshToken = nextRefresh;
        resetSessionData();
        emit({ status: "authenticated", member: nextMember, busy: false });
      } catch (error) {
        if (version === generation) {
          if (storageTouched) await clear(version);
          else emit({ status: "anonymous", member: null, busy: false });
        }
        throw error;
      } finally {
        loginTask = null;
      }
    })();
    return loginTask;
  }
  async function request<T>(
    path: string,
    options: Omit<RequestOptions, "token"> = {}
  ): Promise<T> {
    if (snapshot.status !== "authenticated" || logoutTask)
      throw new Error("로그인이 필요해요.");
    if (path.startsWith("/api/auth/"))
      throw new Error("Use session authentication actions");
    const version = generation,
      currentAccess = accessToken;
    try {
      const result = await transport<T>(path, {
        ...options,
        token: currentAccess,
      });
      check(version);
      return result;
    } catch (error) {
      check(version);
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      if (error.code === "401-4") {
        await clear(version);
        throw error;
      }
      if (error.code !== "401-5") throw error;
      // 이전 접근 토큰의 실패 응답이 늦게 도착하면 이미 갱신된 토큰으로 재시도한다.
      if (accessToken === currentAccess) await refresh(version);
      check(version);
      try {
        const result = await transport<T>(path, {
          ...options,
          token: accessToken,
        });
        check(version);
        return result;
      } catch (retryError) {
        check(version);
        if (retryError instanceof ApiError && retryError.status === 401)
          await clear(version);
        throw retryError;
      }
    }
  }
  async function logout() {
    if (deleteTask) throw new SessionChangedError();
    if (logoutTask) return logoutTask;
    if (snapshot.status !== "authenticated") return;
    const version = ++generation;
    const currentAccess = accessToken,
      currentRefresh = refreshToken;
    emit({ ...snapshot, busy: true });
    logoutTask = (async () => {
      try {
        await beforeLogout(currentAccess);
        // 접근 토큰이 만료돼도 요청 본문의 갱신 토큰으로 로그아웃한다. 토큰 재발급은 하지 않는다.
        await transport("/api/auth/logout", {
          method: "POST",
          token: currentAccess,
          body: { refreshToken: currentRefresh },
        });
        check(version);
        await clear(version);
      } catch (error) {
        if (version === generation) emit({ ...snapshot, busy: false });
        throw error;
      } finally {
        logoutTask = null;
      }
    })();
    return logoutTask;
  }
  async function deleteAccount() {
    if (deleteTask) return deleteTask;
    if (snapshot.status !== "authenticated" || logoutTask)
      throw new SessionChangedError();
    const version = generation;
    deleteTask = (async () => {
      await request<void>("/api/profile/account", {
        method: "DELETE",
        ignoreResponseBody: true,
      });
      await clear(version, true);
    })().finally(() => {
      deleteTask = null;
    });
    return deleteTask;
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    initialize,
    login,
    logout,
    request,
    completeProfile(profile: SessionMember) {
      if (
        !profile.profileCompleted ||
        snapshot.status !== "authenticated" ||
        snapshot.member?.id !== profile.id
      )
        throw new SessionChangedError();
      emit({ ...snapshot, member: member(profile) });
    },
    deleteAccount,
    dismissAccountDeletion() {
      if (snapshot.status === "anonymous" && snapshot.accountDeleted)
        emit({ status: "anonymous", member: null, busy: false });
    },
    retryStorageCleanup: () => clear(generation, snapshot.accountDeleted),
  };
}
