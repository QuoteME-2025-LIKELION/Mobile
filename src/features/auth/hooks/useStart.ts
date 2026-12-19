import { useState } from "react";
import { useSession } from "../stores/useSession";
import { useSocialAuth } from "./useSocialAuth";

export function useStart() {
  const [loginOpen, setLoginOpen] = useState(false);
  const [testLoginOpen, setTestLoginOpen] = useState(false);
  const auth = useSession();
  const social = useSocialAuth(() => setLoginOpen(false));
  const busy = auth.busy || !!social.pending;
  return {
    busy,
    social,
    loginOpen,
    openLogin: () => {
      if (!busy) setLoginOpen(true);
    },
    closeLogin: () => {
      if (!busy) setLoginOpen(false);
    },
    testLoginOpen,
    openTestLogin: () => {
      if (__DEV__ && !busy) setTestLoginOpen(true);
    },
    closeTestLogin: () => {
      if (!busy) setTestLoginOpen(false);
    },
  };
}
