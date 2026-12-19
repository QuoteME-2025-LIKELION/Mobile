import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { session } from "@/features/auth/services/session";
import {
  parseReminderTime,
  serializeReminderTime,
  type NotificationKey,
  type ReminderTime,
} from "../constants/notificationOptions";

type Settings = Record<NotificationKey | "pokeEnabled", boolean> & {
  quoteReminderTime: string | null;
};

const path = "/api/notifications/settings";

const MASTER_SETTING_KEYS = [
  "groupEnabled",
  "friendEnabled",
  "tagEnabled",
  "pokeEnabled",
  "quoteReminderEnabled",
] as const satisfies readonly (keyof Settings)[];

// 일부 항목만 켜진 상태에서는 사용자가 마지막에 정한 전체 설정을 유지한다.
function getMasterState(settings: Settings, previous: boolean) {
  if (MASTER_SETTING_KEYS.every((key) => settings[key] === true)) return true;
  if (MASTER_SETTING_KEYS.every((key) => settings[key] === false)) return false;
  return previous;
}

// 알림 설정을 읽고 저장 결과가 확인될 때까지 편집 상태를 관리한다.
export function useNotificationSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [allEnabled, setAllEnabled] = useState(true);
  const [draftTime, setDraftTime] = useState<ReminderTime | null>(null);
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef<AbortController | null>(null);
  const pending = useRef(false);
  const needsSync = useRef(false);
  const pullActive = useRef<"empty" | "loaded" | null>(null);
  const isLocked = () =>
    pending.current || needsSync.current || pullActive.current !== null;

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const data = await session.request<Settings>(path, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setSettings(data);
        setAllEnabled((previous) => getMasterState(data, previous));
        setError(false);
        needsSync.current = false;
        setUncertain(false);
      } catch {
        if (controller.signal.aborted) return;
        // 저장 실패 후에는 서버값을 확인할 때까지 편집 잠금을 유지한다.
        if (needsSync.current) {
          retryTimer = setTimeout(() => void load(), 5000);
        } else if (pullActive.current === "loaded") {
          setToast("알림 설정을 불러오지 못했어요.");
        } else {
          setError(true);
        }
      } finally {
        if (!controller.signal.aborted && pullActive.current !== null) {
          pullActive.current = null;
          setRefreshing(false);
        }
      }
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(retryTimer);
    };
  }, [attempt]);

  async function save(
    next: Settings,
    message = "알림 설정이 저장되었습니다.",
    master = allEnabled
  ) {
    const signal = request.current?.signal;
    if (!settings || isLocked() || !signal || signal.aborted) return false;
    pending.current = true;
    setSaving(true);
    setSettings(next);
    setAllEnabled(master);
    try {
      const saved = await session.request<Settings>(path, {
        method: "PUT",
        signal,
        body: {
          ...next,
          // 서버의 필수 항목이므로 전체 알림을 켜도 비활성 상태로 보낸다.
          likeEnabled: false,
          quoteReminderTime: next.quoteReminderTime ?? undefined,
        },
      });
      if (signal.aborted) return false;
      setSettings(saved);
      setAllEnabled((previous) => getMasterState(saved, previous));
      setToast(message);
      return true;
    } catch {
      if (!signal.aborted) {
        setSettings(settings);
        setAllEnabled(allEnabled);
        needsSync.current = true;
        setUncertain(true);
        setToast("알림 설정을 저장하지 못했어요.");
        setAttempt((value) => value + 1);
      }
      return false;
    } finally {
      pending.current = false;
      if (!signal.aborted) setSaving(false);
    }
  }

  return {
    allEnabled,
    settings,
    error,
    saving,
    uncertain,
    refreshing,
    refresh: () => {
      if (isLocked() || draftTime || (!settings && !error)) return;
      pullActive.current = settings ? "loaded" : "empty";
      setRefreshing(true);
      setError(false);
      setAttempt((value) => value + 1);
    },
    reminderTime: parseReminderTime(settings?.quoteReminderTime ?? null),
    draftTime,
    toast,
    toggleAll: () => {
      if (!settings || isLocked()) return;
      const enabled = !allEnabled;
      const next = { ...settings };
      for (const key of MASTER_SETTING_KEYS) next[key] = enabled;
      return save(
        next,
        enabled ? "전체 알림이 켜졌습니다." : "전체 알림이 꺼졌어요.",
        enabled
      );
    },
    selectItem: (key: NotificationKey) => {
      if (
        !settings ||
        isLocked() ||
        (!allEnabled && key !== "marketingEnabled")
      )
        return;
      if (key === "quoteReminderEnabled") {
        setDraftTime(parseReminderTime(settings.quoteReminderTime));
        return;
      }
      return save({ ...settings, [key]: !settings[key] });
    },
    updateTime: (value: Partial<ReminderTime>) => {
      if (!isLocked())
        setDraftTime((current) => current && { ...current, ...value });
    },
    cancelPicker: () => {
      if (!pending.current) setDraftTime(null);
    },
    finishPicker: async () => {
      if (!settings || !draftTime || isLocked()) return;
      if (
        await save({
          ...settings,
          quoteReminderEnabled: true,
          quoteReminderTime: serializeReminderTime(draftTime),
        })
      )
        setDraftTime(null);
    },
    closeToast: () => setToast(""),
    goBack: () =>
      router.canGoBack() ? router.back() : router.replace("/home"),
  };
}
