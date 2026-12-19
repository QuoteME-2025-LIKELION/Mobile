import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

if (process.env.EAS_BUILD_PLATFORM === "android") {
  const { expo } = JSON.parse(readFileSync("app.json", "utf8"));
  const { googleServicesFile, package: packageName } = expo.android;
  const source = process.env.GOOGLE_SERVICES_JSON;

  // 공개 앱 설정에는 빌드 서버의 파일 경로나 Firebase 설정 내용을 넣지 않는다.
  let contents, clients;
  try {
    contents = readFileSync(source || googleServicesFile, "utf8");
    clients = JSON.parse(contents)?.client;
  } catch {
    throw new Error("Firebase 설정 파일을 확인해 주세요.");
  }
  if (
    !Array.isArray(clients) ||
    !clients.some(
      (client) =>
        client?.client_info?.android_client_info?.package_name === packageName
    )
  ) {
    throw new Error("Firebase 설정에 앱 패키지가 등록되어 있지 않아요.");
  }

  if (source && resolve(source) !== resolve(googleServicesFile)) {
    try {
      writeFileSync(googleServicesFile, contents, { flag: "wx", mode: 0o600 });
    } catch {
      throw new Error(
        "Firebase 설정 파일을 복사할 수 없어요. 기존 파일을 확인해 주세요."
      );
    }
  }
}
