import { router, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { session } from "@/features/auth/services/session";
import { homeResource } from "@/features/home/stores/homeResource";
import { loadQuoteTags, saveQuoteTags } from "../services/quoteTagsApi";

type QuoteTags = Awaited<ReturnType<typeof loadQuoteTags>>;

// 선택한 내 명언과 태그 요청을 읽어 태그 변경을 저장한다.
export function useQuoteTags(date: string, quoteId: number, fromFeed: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<QuoteTags | "error">();
  const [selectedDraft, setSelectedDraft] = useState<number[]>();
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const lifetime = useRef<AbortController | null>(null);
  const submitting = useRef(false);
  const allowExit = usePreventRemove(saving, () => {});

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    void loadQuoteTags(session.request, date, quoteId, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setData(result);
      },
      () => {
        if (!controller.signal.aborted) setData("error");
      }
    );
    return () => controller.abort();
  }, [date, quoteId, attempt]);

  const details = data && data !== "error" ? data : null;
  const selected = selectedDraft ?? details?.selectedIds ?? [];

  async function submit() {
    const signal = lifetime.current?.signal;
    if (!details || !signal || signal.aborted || submitting.current) return;
    if (!details.canSave) {
      setToast("태그 정보를 불러오지 못했어요.");
      return;
    }
    const available = new Set(details.candidates.map(({ id }) => id));
    if (selected.some((id) => !available.has(id))) {
      setToast("새 태그는 친구만 선택할 수 있어요.");
      return;
    }

    submitting.current = true;
    setSaving(true);
    try {
      await saveQuoteTags(
        session.request,
        quoteId,
        selected,
        details.requests,
        signal
      );
      if (signal.aborted) return;
      homeResource.invalidate();
      allowExit();
      if (fromFeed && router.canGoBack()) router.back();
      else router.replace({ pathname: "/notification-feed", params: { date } });
    } catch {
      if (signal.aborted) return;
      setToast("태그 저장이 완료되지 않았어요.");
      homeResource.invalidate();
      // 일부 요청만 수락됐을 수 있으므로 재시도 전에 서버 상태를 다시 읽는다.
      const latest = await loadQuoteTags(
        session.request,
        date,
        quoteId,
        signal
      ).catch(() => "error" as const);
      if (!signal.aborted) setData(latest);
    } finally {
      submitting.current = false;
      if (!signal.aborted) setSaving(false);
    }
  }

  return {
    data,
    details,
    retry: () => {
      if (submitting.current) return;
      setData(undefined);
      setAttempt((value) => value + 1);
    },
    selected,
    saving,
    submit,
    toast,
    closeToast: () => setToast(""),
    toggle: (id: number) => {
      if (submitting.current) return;
      setSelectedDraft((draft) => {
        const ids = draft ?? details?.selectedIds ?? [];
        return ids.includes(id)
          ? ids.filter((value) => value !== id)
          : [...ids, id];
      });
    },
    close: () => {
      if (submitting.current) return;
      if (router.canGoBack()) router.back();
      else if (fromFeed)
        router.replace({ pathname: "/notification-feed", params: { date } });
      else router.replace("/notification");
    },
  };
}
