import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  friendGroupApi,
  type FriendRequest,
  type GroupRequest,
} from "../services/friendGroupApi";

type Result<T> =
  | { status: "loading" | "error"; data?: undefined }
  | { status: "ready"; data: T };

export function useFriendGroupData<T>(
  load: (signal: AbortSignal) => Promise<T>,
  enabled = true
) {
  const [{ version, manual }, setReload] = useState({
    version: 0,
    manual: false,
  });
  const [response, setResponse] = useState<{
    load: typeof load;
    version: number;
    result: Result<T>;
  }>();
  const reload = useCallback((manual = false) => {
    setReload((current) => ({ version: current.version + 1, manual }));
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      const controller = new AbortController();
      load(controller.signal).then(
        (data) => {
          if (!controller.signal.aborted)
            setResponse({ load, version, result: { status: "ready", data } });
        },
        () => {
          if (!controller.signal.aborted)
            setResponse({ load, version, result: { status: "error" } });
        }
      );
      return () => controller.abort();
    }, [enabled, load, version])
  );

  const result: Result<T> =
    response &&
    response.load === load &&
    (response.version === version || response.result.status === "ready")
      ? response.result
      : { status: "loading" };
  return {
    ...result,
    reload,
    refreshing: enabled && manual && response?.version !== version,
  };
}

type RequestTargets = Map<number, "SENT" | "RECEIVED">;

function friendRequestTargets(items: FriendRequest[]) {
  const targets: RequestTargets = new Map();
  for (const item of items) {
    const sent = item.direction === "SENT";
    const id = sent ? item.receiverId : item.senderId;
    if (id != null) targets.set(id, sent ? "SENT" : "RECEIVED");
  }
  return targets;
}

function joinRequestTargets(items: GroupRequest[]): RequestTargets {
  return new Map(items.map((item) => [item.groupId, "SENT"]));
}

function useRequestList<T>(
  load: (signal: AbortSignal) => Promise<T[]>,
  send: (id: number) => Promise<unknown>,
  getTargets: (items: T[]) => RequestTargets,
  enabled = true
) {
  // 목록 갱신이 실패해도 검색 결과에서 이미 확인한 요청을 다시 보내지 않게 한다.
  const [targets, setTargets] = useState(() => getTargets([]));
  const loadRequests = useCallback(
    async (signal: AbortSignal) => {
      const items = await load(signal);
      if (!signal.aborted) setTargets(getTargets(items));
      return items;
    },
    [load, getTargets]
  );
  const requests = useFriendGroupData(loadRequests, enabled);
  const submit = async (id: number) => {
    await send(id);
    setTargets((current) => new Map(current).set(id, "SENT"));
  };
  return { ...requests, targets, submit };
}

export function useFriendGroupRequests(adding: boolean, searching: boolean) {
  const friendRequests = useRequestList(
    friendGroupApi.friendRequests,
    friendGroupApi.sendFriend,
    friendRequestTargets,
    adding || searching
  );
  const groupInvitations = useFriendGroupData(
    friendGroupApi.groupInvitations,
    adding
  );
  const sentJoinRequests = useRequestList(
    friendGroupApi.sentJoinRequests,
    friendGroupApi.joinGroup,
    joinRequestTargets
  );
  return { friendRequests, groupInvitations, sentJoinRequests };
}

export function useFriendGroupSearch(keyword: string) {
  const [debounced, setDebounced] = useState("");
  const normalized = keyword.trim();
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(normalized), 350);
    return () => clearTimeout(timer);
  }, [normalized]);
  return normalized && normalized === debounced ? debounced : "";
}

export function useFriendGroupActions(refresh: () => void) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const run = async (
    action: () => Promise<unknown>,
    success: string,
    failure: string | ((error: unknown) => string)
  ) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await action();
      refresh();
      setToast(success);
    } catch (error) {
      refresh();
      setToast(typeof failure === "string" ? failure : failure(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { busy, toast, closeToast: () => setToast(""), run };
}
