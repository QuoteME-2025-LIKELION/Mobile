import { Redirect } from "expo-router";
import { NotificationsScreen } from "@/features/notifications/screens/NotificationsScreen";
export default function NotificationsRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <NotificationsScreen />;
}
