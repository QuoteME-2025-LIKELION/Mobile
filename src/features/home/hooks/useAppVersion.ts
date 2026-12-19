import { useEffect, useRef, useState } from "react";
import { session } from "@/features/auth/services/session";

const VERSION_CACHE_MS = 5 * 60 * 1000;

export function useAppVersion(visible: boolean) {
  const [label, setLabel] = useState("버전 확인 중");
  const expiresAt = useRef(0);
  useEffect(() => {
    if (!visible || Date.now() < expiresAt.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      setLabel("버전 확인 중");
      try {
        const { latestVersion } = await session.request<{
          latestVersion: string;
        }>("/api/app-version", { signal });
        if (signal.aborted) return;
        if (typeof latestVersion !== "string" || !latestVersion.trim()) {
          setLabel("버전 확인 불가");
          return;
        }
        expiresAt.current = Date.now() + VERSION_CACHE_MS;
        setLabel(`버전 ${latestVersion.trim()}`);
      } catch {
        if (!signal.aborted) setLabel("버전 확인 불가");
      }
    }
    void load();
    return () => controller.abort();
  }, [visible]);
  return label;
}
