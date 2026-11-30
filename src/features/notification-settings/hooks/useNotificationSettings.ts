import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { session } from "@/features/auth/services/session";
import {
  type NotificationKey,
  type ReminderTime,
} from "../constants/notificationOptions";

type Settings = Record<
  NotificationKey | "pokeEnabled" | "likeEnabled",
  boolean
> & {
  quoteReminderTime: string | null;
};

const path = "/api/notifications/settings";
const checkingMessage = "알림 설정 저장 결과를 확인 중이에요.";

function parseReminderTime(value: string | null): ReminderTime {
  const [hour, minute] = (value ?? "10:00").split(":").map(Number);
  return {
    meridiem: hour < 12 ? "오전" : "오후",
    hour: hour % 12 || 12,
    minute,
  };
}

function getMasterState(settings: Settings, previous: boolean) {
  const values = [
    settings.groupEnabled,
    settings.friendEnabled,
    settings.tagEnabled,
    settings.pokeEnabled,
    settings.likeEnabled,
    settings.quoteReminderEnabled,
  ];
  if (values.every((value) => value === true)) return true;
  if (values.every((value) => value === false)) return false;
  return previous;
}

export function useNotificationSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [allEnabled, setAllEnabled] = useState(true);
  const [draftTime, setDraftTime] = useState<ReminderTime | null>(null);
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const request = useRef<AbortController | null>(null);
  const pending = useRef(false);
  const needsSync = useRef(false);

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
        if (needsSync.current)
          setToast((previous) =>
            previous === checkingMessage ? "" : previous
          );
        needsSync.current = false;
        setUncertain(false);
      } catch {
        if (controller.signal.aborted) return;
        if (needsSync.current) {
          retryTimer = setTimeout(() => void load(), 5000);
        } else {
          setError(true);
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
    if (
      !settings ||
      pending.current ||
      needsSync.current ||
      !signal ||
      signal.aborted
    )
      return false;
    pending.current = true;
    setSaving(true);
    setSettings(next);
    setAllEnabled(master);
    try {
      const saved = await session.request<Settings>(path, {
        method: "PUT",
        signal,
        body:
          next.quoteReminderTime === null
            ? { ...next, quoteReminderTime: undefined }
            : next,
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
        setToast(checkingMessage);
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
    reminderTime: parseReminderTime(settings?.quoteReminderTime ?? null),
    draftTime,
    toast,
    retry: () => {
      setError(false);
      setAttempt((value) => value + 1);
    },
    toggleAll: () => {
      if (!settings || pending.current || needsSync.current) return;
      const enabled = !allEnabled;
      return save(
        {
          ...settings,
          groupEnabled: enabled,
          friendEnabled: enabled,
          tagEnabled: enabled,
          pokeEnabled: enabled,
          likeEnabled: enabled,
          quoteReminderEnabled: enabled,
        },
        enabled ? "전체 알림이 켜졌습니다." : "전체 알림이 꺼졌어요.",
        enabled
      );
    },
    selectItem: (key: NotificationKey) => {
      if (
        !settings ||
        pending.current ||
        needsSync.current ||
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
      if (!pending.current && !needsSync.current)
        setDraftTime((current) => current && { ...current, ...value });
    },
    cancelPicker: () => {
      if (!pending.current) setDraftTime(null);
    },
    finishPicker: async () => {
      if (!settings || !draftTime || pending.current || needsSync.current)
        return;
      const hour =
        (draftTime.hour % 12) + (draftTime.meridiem === "오후" ? 12 : 0);
      const quoteReminderTime = [hour, draftTime.minute]
        .map((value) => String(value).padStart(2, "0"))
        .join(":");
      if (
        await save({
          ...settings,
          quoteReminderEnabled: true,
          quoteReminderTime,
        })
      )
        setDraftTime(null);
    },
    closeToast: () => setToast(""),
    goBack: () => router.replace("/home"),
  };
}
