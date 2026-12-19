# Mobile 코드 구조

이 문서는 2026-11-11 구조 정리에서 선택한 프로젝트 기준이다. React Native가 강제하는 폴더 규칙은 아니며, 기능이 늘어날 때도 화면과 동작을 함께 찾기 쉽게 유지하기 위한 기준이다.

```text
src/
  app/                       Expo Router 경로·세션/개발 접근 제한·공통 레이아웃
  api/                       앱 JSON 전송·공개 API origin 설정
  styles/theme.ts            공통 색상·폰트·투명도·브랜드/달력 강조색
  components/                공용 UI와 각 컴포넌트의 .styles.ts
  fixtures/                  기능 간 공유하는 개발용 예시 데이터
  utils/                     공용 순수 계산 함수
  features/
    auth/
    home/
    archive/
    profile/
    write/
      screens/               화면 JSX와 같은 이름의 .styles.ts
      components/            해당 기능의 작은 UI 구성요소와 .styles.ts
      hooks/                 화면 상태·effect·이벤트/비동기 처리
      fixtures/              개발용 예시 목록·강제 상태 데이터
      utils/                 해당 기능의 검증·변환·날짜 계산
      services/              사진 선택 등 외부 기능 접근이 필요한 경우
      constants/             단계 정의·입력 레이아웃처럼 필요한 고정 설정
```

모든 기능에 위 하위 폴더를 기계적으로 만들지는 않는다. 현재 사용하는 역할만 둔다.

## 화면과 동작

- `app/home.tsx` 등은 `HomeScreen` 같은 실제 화면을 연결한다. 경로 파일 안에 스타일·fixture·일반 컴포넌트를 만들지 않는다.
- 화면은 `HomeScreen`, `WriteScreen`, `ArchiveScreen`, `ProfileSetupScreen`, `ProfileCenterScreen`, `StartScreen`으로 이름을 붙인다. API 연동 전이라는 이유로 화면 이름에 `Preview`를 붙이지 않는다.
- 화면의 상태와 동작은 `useHomeFeed`, `useWrite`, `useArchive`, `useProfileSetup`, `useProfileCenter`, `useStart`에 둔다. 화면에는 JSX, 조건부 표시, 스타일 조합, 간단한 UI 이벤트 연결을 둔다.
- 사진 선택·이탈 방지·추천 상태 전환·입력 제한·날짜 이동 같은 동작은 훅/유틸에서 관리한다. 화면과 훅 사이에서 mutable ref를 직접 수정하지 않는다.
- 작은 UI 컴포넌트의 로컬 상태(아바타 오류, 검색 포커스, 애니메이션 등)는 해당 컴포넌트에 둘 수 있다. 같은 동작을 공유하지 않는데 추상화만을 위해 훅을 늘리지 않는다.

## 스타일과 테마

- `*.tsx`의 고정 스타일은 같은 위치의 `*.styles.ts`에서 `StyleSheet.create`로 정의하고 named export `styles`를 사용한다.
- 화면 크기, Safe Area, 선택 상태 등 런타임 값은 JSX에서 기존 styles와 조합한다. 스타일 분리 때문에 값·우선순위·텍스트 폭을 바꾸지 않는다.
- 테마는 `@/styles/theme`에서 가져온다. 기존 웹 팔레트의 모든 키·값은 유지하고, 기본 팔레트 밖의 브랜드색/강조색도 이 모듈에서 관리한다. Frontend 소스를 직접 import하지 않는다.
- 합의된 명언·따옴표 배치는 `components/QuoteText.tsx`, `utils/quoteLayout.ts` 및 해당 스타일에 있다. 구조 변경을 이유로 크기·줄 높이·본문 가용 폭·정렬을 다시 보정하지 않는다.

## 개발 데이터와 실제 연동

- 예시 데이터는 `fixtures`로 드러낸다. `archiveFixtures` 및 아직 미연동인 계정·알림·공지 fixture는 실제 로그인 사용자/서버 응답이 아니다.
- `profileSetupSteps`는 실제 화면 단계/문구이고, `writeLayout`은 실제 입력 레이아웃 상수이므로 fixture와 구분한다.
- 이번 구조 정리는 개발 접근 제한·길게 누르기·추천 지연/시나리오·비활성 저장/게시 버튼을 제거하지 않았다. 이름 변경 자체가 인증/API 연동 완료를 뜻하지 않는다.
- 작성의 AI 사용량/추천·친구 선택·게시도 실제 API로 교체하고 추천/친구 fixture와 가짜 지연·강제 시나리오를 제거했다. 게시 성공 시 홈을 무효화하고 복귀 focus에서 서버 데이터를 다시 조회한다.
- 홈/내 프로필 조회는 실제 응답으로 교체하고 `homeFixtures`·`userFixture`를 삭제했다. 실제 연동 범위부터 fixture·개발 시나리오·가짜 성공을 제거하고 최종 잔여를 전수 점검한다.
- 실제 연동 때 fixture·개발 진입 동작을 종합 점검하고 서비스/쿼리 계층을 확정한다. 현재 존재하지 않는 API 계약을 구조 이름만으로 확정하지 않는다.

## 앱 세션 기반

- `features/auth/services/createSessionManager.ts`는 네트워크·저장소를 주입받아 계정 입력 로그인, 복원, 재발급, 로그아웃을 처리한다. `session.ts`가 실제 JSON 전송과 SecureStore를 연결하고 `stores/useSession.ts`가 화면에 토큰을 제외한 상태만 제공한다.
- 재발급의 401 인증 거부만 세션을 삭제한다. 네트워크·시간 초과·서버 오류는 토큰을 보존하며, 시작 시 복원 실패 화면에서 재시도하거나 실행 중 원래 요청을 다시 시도할 수 있다.
- access는 메모리에만, refresh는 SecureStore에만 저장한다. 일반 API는 `session.request`를 사용한다. 앱 헤더·본문 refresh를 사용하며 쿠키를 보내지 않는다.
- `.env.local`의 `EXPO_PUBLIC_API_URL`은 공개 origin 설정이며 Git에서 제외한다. `.env.example`에는 인증정보나 실제 주소를 담지 않는다. 서비스 API는 개발·배포 빌드에서 HTTPS만 사용한다. Android 개발 빌드의 Metro 연결에는 Expo 기본 HTTP 설정을 사용한다.
- 개발용 계정 입력 로그인은 시작 화면 QuoteMe 로고 longpress의 이메일/비밀번호 입력창으로만 제공한다. 시작 화면에 상시 게스트 버튼·설명·인라인 개발 안내를 추가하지 않는다(2026-11-14 사용자 요청).
- 계정 입력 진입은 개발용이다. 루트 Stack의 세션 보호와 각 화면의 개발 모드 제한을 함께 유지한다. 홈·드로어·프로필 조회는 실제 서버 데이터이며 계정 설정·알림 목록·작성·아카이브 등 미연동 데이터는 후속 교체한다.
- `features/home/services/createHomeResource.ts`는 서버 응답 변환·조회 순서/취소를 관리한다. `stores/homeResource.ts`가 실제 세션 요청을 연결하고 로그아웃/계정 교체 시 데이터를 지운다. 홈은 /api/quotes 전체 응답을 사용하며 그룹 필터는 서버에 다시 조회한다.
- 로그인/복원/종료 시 개발용 차단·알림 상태를 초기화한다. 소셜 인증, profileCompleted별 설정 저장 흐름, 푸시 등록/해제는 후속 단위다.

## 검증

- 기본 확인: `npm run lint`, `npx tsc --noEmit`, `node --test tests/*.test.mjs`.
- `tests/helpers/readSource.mjs`는 분리된 실제 훅·스타일·fixture·상수를 함께 읽어 기존 RN 대체 요소 하네스로 검사한다. 훅 동작을 복사해 테스트하지 않는다.
- Node 검사는 실제 RN 글꼴·터치·네이티브 렌더링을 증명하지 않는다. 화면 변경은 폰 확인 결과와 자동 검사를 구분해서 기록한다.

## 포맷 통일

- `npm run format`으로 전체 적용하고 `npm run format:check`로 검사한다. Prettier 3.6.2를 개발 의존성으로 고정했다.
- `.prettierrc`는 웹과 동일한 큰따옴표·2칸·80자 기준이다. 설정을 찾은 CLI와 VS Code Prettier 확장이 같은 규칙을 사용하도록 한다.
- Mobile 폴더를 열 때는 Mobile/.vscode/settings.json, QuoteMe 루트를 열 때는 루트 .vscode/settings.json의 저장 시 포맷 설정을 사용한다. VS Code의 Prettier 확장이 설치·활성화되어 있어야 한다.
- `.prettierignore`로 생성물·네이티브 생성 폴더·의존성·잠금 파일을 제외한다. 화면 동작·스타일 값 변경은 포맷 커밋과 섞지 않는다.
