import appConfig from "../../../../app.json";

export const SOCIAL_CALLBACK = `${appConfig.expo.scheme}://oauth2/callback`;
export type SocialProvider = "google" | "kakao";
export type AuthMode = "signup" | "login";
