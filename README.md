# QuoteMe Mobile

QuoteMe 웹의 화면과 사용자 흐름을 참고해 Expo / React Native로 개발하는 앱입니다. 앱 코드와 이슈는 Mobile 저장소에서 관리합니다.

## 개발 실행

의존성을 설치하고, 개발 빌드가 설치된 Android 기기에서 테스트합니다. 맥과 폰을 같은 Wi-Fi에 연결한 뒤 이 저장소에서 실행합니다.

```bash
npx expo start --dev-client
```

폰에 설치한 개발 앱에서 현재 서버를 선택하거나 QR을 스캔합니다. 기존 Metro가 실행 중이면 중복 실행하지 않습니다.

Android 개발 빌드 전에 Firebase 콘솔에서 패키지명이 `com.quoteme.app`인 앱의 `google-services.json`을 다운로드해 Mobile 저장소 루트에 둡니다. 이 파일은 Git에 추가하지 않습니다.

Android 패키지명, 앱 스킴, Firebase 또는 스플래시 설정을 바꾸면 Android 네이티브 설정을 다시 생성하고 개발 빌드를 설치합니다. `npx expo prebuild --platform android --clean`은 생성된 `android/` 폴더를 다시 만들므로 직접 수정한 내용이 있다면 먼저 확인합니다. 기기가 ADB에 연결되어 있으면 `npm run android -- --device`로 빌드하고 설치할 수 있습니다.

## Android 푸시 테스트

`expo-notifications`와 Firebase 설정이 포함된 Android 개발 빌드를 사용합니다. HTTP 테스트 서버에서도 로그인 후 Android 알림 채널과 알림 권한을 확인할 수 있습니다. 권한 팝업은 Android 13 이상에서 권한을 아직 결정하지 않았을 때 표시됩니다.

친구 요청으로 실제 푸시를 받으려면 FCM 발송이 활성화된 HTTPS 테스트 서버가 필요합니다. 앱의 FCM 기기 토큰 등록·삭제는 HTTPS에서만 실행됩니다.

1. `.env.local`의 `EXPO_PUBLIC_API_URL`을 HTTPS 테스트 서버 주소로 설정한 뒤 개발 앱을 다시 로드합니다.
2. 수신 계정으로 로그인하고 알림 권한을 허용합니다. 앱의 알림 설정에서 친구 알림을 켭니다.
3. 앱을 백그라운드로 보낸 뒤, 다른 계정에서 수신 계정으로 친구 요청을 보냅니다.
4. Android 알림이 도착하는지 확인하고, 알림을 눌러 친구 요청 화면으로 이동하는지 확인합니다.

## 코드 검사

```bash
npx tsc --noEmit
npm run lint
```

앱 소스는 `src/`, Expo Router 화면은 `src/app/`에서 관리합니다. 변경한 동작은 관련 기기에서 확인하고, 확인하지 못한 플랫폼·기능은 PR에 명시합니다. 코드 검사 통과와 실제 기기 동작 확인은 구분합니다.

## 커밋 컨벤션, 브랜치 전략

웹 저장소와 같은 커밋·브랜치 형식을 사용합니다. 브랜치의 이슈 번호는 이 Mobile 저장소에 생성된 실제 번호를 사용합니다. 아래 번호는 예시이며 Frontend 이슈 번호를 그대로 가져오지 않습니다.

### 커밋 메시지 컨벤션

- 커밋의 시작은 아래의 목록을 참고하여 gitmoji & 커밋이름 삽입
- 커밋의 끝맺음은 "~ 기능 추가", "~ 작업", "~ 개발" 과 같이 명사로 통일

```
🎉 Init: 프로젝트 세팅
✨ Feat: 새로운 기능 추가
🐛 Fix: 버그 수정
💄 Design: UI 스타일/디자인 수정
♻️ Refactor: 코드 리팩토링
✏️ Typo: 오타 수정,타입 수정
🚚 Rename: 폴더 구조 이동, 파일명 변경
🍱 Assets: 이미지, 폰트 등 리소스 추가/삭제
🔥 Del: 파일 삭제
📝 Docs: 문서 수정, 목데이터 작업 등
🔧 Chore: 설정파일 보완, 환경 설정
➕ Deps: 새로운 라이브러리 설치
➖ Deps: 불필요한 라이브러리 삭제
🔙 : 커밋 내용 복구
```

예시

```
✨ Feat: 메인페이지 개발
♻️ Refactor: 등록 플로우 - 글 작성 페이지 로직 정리
```

### 브랜치 전략

| 브랜치 이름                   | 설명                       |
| -------------------------- | -------------------------- |
| main                       | Mobile 기본 브랜치 및 기능 통합 대상 |
| feat/이슈번호/기능이름     | 새로운 기능 개발 시        |
| refactor/이슈번호/기능이름 | 코드 리팩토링              |
| fix/이슈번호/버그이름      | 버그 수정                  |
| design/이슈번호/요소       | 디자인 및 스타일 변경      |
| chore/이슈번호/내용        | 설정, 의존성 등 기타 작업  |

예시

```
feat/#12/login-page  // 로그인 기능 개발
refactor/#34/reduce-duplicated-code  // 코드 리팩토링
chore/#56/update-eslint  // eslint 설정 수정
```

Mobile의 `main`에서 작업 브랜치를 만들고, PR은 작업 범위별로 나누어 `main`을 대상으로 올립니다.

## 이슈와 PR 작성

- 이슈 템플릿: `.github/ISSUE_TEMPLATE/issue_template.md`
- PR 템플릿: `.github/pull_request_template.md`
- 이슈가 남아 있으면 번호만 연결하고, 이슈 전체를 완료한 PR에서만 `Closes #번호`를 사용합니다.
- 실제 기기 확인 결과, 타입·린트 결과, 미검증 범위를 구분해 기록합니다.

## 현재 구현 범위

- 시작 화면의 로그인 방법 선택과 개발용 로그인, 인증 세션 저장 및 복원
- 홈 피드, 명언 작성과 AI 추천, 태그, 이미지 공유
- 프로필과 계정 관리, 친구·그룹 관리, 알림 목록과 설정, 공지
- 아카이브, 내 명언, 북마크
- 소셜 로그인·계정 연동과 Android 푸시 수신은 후속 검증 및 연동 범위입니다.

화면 경로를 추가한 뒤 경로 타입이 오래된 상태라면 `npx expo start --dev-client` 실행으로 Expo Router 타입을 갱신하고 타입 검사를 실행합니다.
