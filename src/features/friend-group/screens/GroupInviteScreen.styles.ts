import { StyleSheet } from "react-native";
import { colors, fonts } from "@/styles/theme";

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.secondary },
  content: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 32,
    gap: 36,
  },
  title: {
    fontFamily: fonts.quoteBold,
    color: colors.black,
    fontSize: 16,
    letterSpacing: -0.32,
  },
  guide: {
    paddingVertical: 64,
    textAlign: "center",
    color: colors.territory,
    fontSize: 14,
  },
  pending: { gap: 15 },
  footer: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 24 },
  link: {
    minHeight: 44,
    backgroundColor: colors.primary,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  linkText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "500",
    letterSpacing: -0.28,
  },
});
