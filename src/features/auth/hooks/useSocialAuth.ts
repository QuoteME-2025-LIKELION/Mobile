import { useEffect, useRef, useState } from "react";
import type { AuthMode, SocialProvider } from "../constants/socialAuth";
import { authenticateSocial, socialAuthMessage } from "../services/socialAuth";

export function useSocialAuth(onError?: () => void) {
  const [pending, setPending] = useState<SocialProvider | null>(null);
  const [message, setMessage] = useState("");
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  async function start(provider: SocialProvider, mode: AuthMode | "link") {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setMessage("");
    setPending(provider);
    try {
      const linked = await authenticateSocial(
        provider,
        mode,
        controller.signal
      );
      if (controller.signal.aborted) return;
      if (linked) setMessage("계정이 연동되었습니다.");
      return linked;
    } catch (error) {
      if (controller.signal.aborted) return;
      onError?.();
      setMessage(socialAuthMessage(error, mode));
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setPending(null);
    }
  }

  return { pending, message, start, clearMessage: () => setMessage("") };
}
