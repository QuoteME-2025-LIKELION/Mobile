import { SOCIAL_CALLBACK } from "@/features/auth/constants/socialAuth";

// 인증 브라우저만 복귀 코드를 처리한다. 만료된 복귀 주소도 화면 기록에 남기지 않는다.
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  return path.startsWith(SOCIAL_CALLBACK) ? null : path;
}
