// UTF-16 대신 코드포인트로 세어 보조 평면 이모지도 한 글자로 계산한다.
export const countCodePoints = (value: string) => Array.from(value).length;
export const limitQuoteInput = (value: string) =>
  Array.from(value).slice(0, 50).join("");

export function hasQuoteText(value: string): boolean {
  const withoutJamo = value
    .normalize("NFC")
    .replace(
      /[\u1100-\u11ff\u3130-\u318f\ua960-\ua97f\ud7b0-\ud7ff\uffa0-\uffdc]/gu,
      ""
    );
  return /\p{L}/u.test(withoutJamo);
}

// 앱 입력 단계에서 직접 게시와 AI 추천에 각각 문자·길이 제한을 적용한다.
export function getQuoteInputError(
  value: string,
  mode: "quote" | "ai"
): string | null {
  const text = value.trim();
  const length = countCodePoints(text);
  if (!hasQuoteText(text))
    return "초성·숫자·특수문자·이모지만으로는 작성할 수 없어요.";
  if (mode === "ai" && length < 16) return "16자 이상부터 추천받을 수 있어요.";
  if (length > (mode === "ai" ? 50 : 30)) {
    return mode === "ai"
      ? "AI 추천 원문은 50자 이하로 입력해 주세요."
      : "명언은 30자 이하로 입력해 주세요.";
  }
  return null;
}
