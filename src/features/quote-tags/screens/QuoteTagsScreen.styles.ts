import { StyleSheet } from "react-native";
import { colors } from "@/styles/theme";

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.primary },
  statusBox: {
    minHeight: 220,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 15,
    height: 60,
  },
  headerButton: {
    minWidth: 40,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  headerIcon: { width: 20, height: 22 },
  scroll: { flex: 1, backgroundColor: colors.secondary },
  scrollContent: { flexGrow: 1 },
  feed: {
    zIndex: 3,
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 40,
    gap: 20,
  },
  actions: { flexDirection: "row" },
});
