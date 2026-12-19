import { useState } from "react";
export type ModerationTarget = {
  memberId?: number;
  quoteId?: number;
  nickname: string;
  introduction?: string;
  content: string | null;
  isAiGenerated?: boolean;
};
export type MenuAnchor = {
  x: number;
  y: number;
  width: number;
  height: number;
};
export function useFeedModeration() {
  const [menu, setMenu] = useState<{
    target: ModerationTarget;
    anchor: MenuAnchor;
  } | null>(null);
  const [dialog, setDialog] = useState<{
    kind: "report" | "block";
    target: ModerationTarget;
  } | null>(null);
  const [toast, setToast] = useState("");
  const unavailable = (kind: "report" | "block") => {
    setToast(
      kind === "report"
        ? "신고 기능을 준비 중이에요."
        : "차단 기능을 준비 중이에요."
    );
  };
  const choose = (kind: "report" | "block") => {
    if (!menu || (kind === "report" && menu.target.content === null)) return;
    setMenu(null);
    // 서버 연결 전에는 배포 앱에서 신고 내용이나 차단 확인을 받지 않는다.
    if (!__DEV__) return unavailable(kind);
    setDialog({ kind, target: menu.target });
  };
  const confirm = () => {
    if (!dialog || !__DEV__) return;
    unavailable(dialog.kind);
    setDialog(null);
  };
  return {
    menu,
    dialog,
    toast,
    choose,
    confirm,
    openMenu: (target: ModerationTarget, anchor: MenuAnchor) => {
      setMenu({ target, anchor });
    },
    closeMenu: () => setMenu(null),
    closeDialog: () => setDialog(null),
    closeToast: () => setToast(""),
  };
}
