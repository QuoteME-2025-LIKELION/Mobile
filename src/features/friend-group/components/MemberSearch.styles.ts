import { StyleSheet } from "react-native";
import { colors, fonts } from "@/styles/theme";

export const styles = StyleSheet.create({
  container: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors["grey-00"],
    paddingHorizontal: 10,
    gap: 8,
  },
  icon: { width: 14, height: 14 },
  input: {
    flex: 1,
    minWidth: 0,
    color: colors["grey-950"],
    fontFamily: fonts.body,
  },
  clear: {
    minWidth: 40,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
