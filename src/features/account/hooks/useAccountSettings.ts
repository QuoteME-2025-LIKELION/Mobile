import { useModerationState } from "@/features/moderation/stores/moderationStore";
import type { SocialProvider } from "@/features/auth/constants/socialAuth";
import { useSocialAuth } from "@/features/auth/hooks/useSocialAuth";
import { session } from "@/features/auth/services/session";
import { useSession } from "@/features/auth/stores/useSession";
import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { getAccount, updateAccount } from "../services/accountApi";
import { getBirthYears, type Gender } from "../constants/accountOptions";

type Sheet = "gender" | "birth" | null;
// 계정 정보의 조회·편집과 세션 로그아웃을 관리한다.
export function useAccountSettings() {
  const [account, setAccount] = useState<Awaited<
    ReturnType<typeof getAccount>
  > | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const gender = account?.gender ?? null;
  const birthYear = account?.birthYear ? Number(account.birthYear) : null;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [draftGender, setDraftGender] = useState<Gender | null>(null);
  const [draftBirthYear, setDraftBirthYear] = useState<number | null>(null);
  const [logoutError, setLogoutError] = useState("");
  const [logoutPending, setLogoutPending] = useState(false);
  const logoutRef = useRef(false);
  const auth = useSession();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const { blocked } = useModerationState();
  const years = getBirthYears();
  function load() {
    void getAccount().then(setAccount, () => setLoadError(true));
  }
  useEffect(() => {
    load();
  }, []);
  const social = useSocialAuth();
  const linkedProviders = account
    ? [
        account.provider,
        ...account.linkedAccounts.map(({ provider }) => provider),
      ]
    : null;
  const canLink =
    !!account &&
    auth.status === "authenticated" &&
    !auth.busy &&
    !saving &&
    !logoutPending &&
    !social.pending;
  const linkAccount = async (provider: SocialProvider) => {
    if (!canLink || linkedProviders?.includes(provider.toUpperCase())) return;
    const linkedAccounts = await social.start(provider, "link");
    if (linkedAccounts)
      setAccount((previous) => previous && { ...previous, linkedAccounts });
  };
  const openSheet = (next: Exclude<Sheet, null>) => {
    if (!account || savingRef.current || social.pending) return;
    if (sheet === null) {
      setDraftGender(gender);
      setDraftBirthYear(birthYear);
    }
    setSaveError("");
    setSheet(next);
  };
  const finishSheet = async () => {
    if (!account || !sheet || savingRef.current) return;
    if (sheet === "gender" && !draftGender) return;
    if (sheet === "birth" && !draftBirthYear) return;
    if (!draftGender || !draftBirthYear) {
      setSheet(draftGender ? "birth" : "gender");
      return;
    }
    if (draftGender === gender && draftBirthYear === birthYear) {
      setSheet(null);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    const body = {
      email: account.email,
      gender: draftGender,
      birthYear: String(draftBirthYear),
    };
    try {
      await updateAccount(body);
      setAccount({ ...account, ...body });
      setSheet(null);
    } catch {
      setSaveError("계정 정보를 저장하지 못했어요.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const confirmLogout = async () => {
    if (logoutRef.current || social.pending || auth.status !== "authenticated")
      return;
    logoutRef.current = true;
    setLogoutPending(true);
    setLogoutOpen(false);
    setLogoutError("");
    try {
      await session.logout();
    } catch {
      setLogoutError("로그아웃하지 못했어요.");
    } finally {
      logoutRef.current = false;
      setLogoutPending(false);
    }
  };
  return {
    loading: !account && !loadError,
    loadError,
    saving,
    saveError,
    linkedProviders,
    canLink,
    linkAccount,
    linking: social.pending,
    linkMessage: social.message,
    clearLinkMessage: social.clearMessage,
    logoutError,
    logoutPending,
    canLogout:
      auth.status === "authenticated" &&
      !auth.busy &&
      !logoutPending &&
      !social.pending,
    confirmLogout,
    blockedCount: blocked.length,
    openBlocked: () => router.push("/blocked-members"),
    gender,
    birthYear,
    sheet,
    draftGender,
    draftBirthYear,
    years,
    logoutOpen,
    openSheet,
    finishSheet,
    setDraftGender,
    setDraftBirthYear,
    closeSheet: () => {
      if (!savingRef.current) setSheet(null);
    },
    openLogout: () => setLogoutOpen(true),
    closeLogout: () => setLogoutOpen(false),
    goBack: () =>
      router.canGoBack() ? router.back() : router.replace("/home"),
    openDelete: () => router.push("/account-delete"),
  };
}
