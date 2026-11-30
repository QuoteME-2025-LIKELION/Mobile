import { StyleSheet } from "react-native";
import { colors, fonts, withOpacity } from "@/styles/theme";

const IMAGE_WIDTH = 360;
const CREDIT_INSET = 21;
export const CREDIT_WIDTH = IMAGE_WIDTH - CREDIT_INSET * 2;
export const CREDIT_GAP = 16;

const muted = withOpacity(colors.white, 0.75);

export const styles = StyleSheet.create({
  image: {
    position: "absolute",
    left: -10000,
    top: 0,
    width: IMAGE_WIDTH,
    height: 450,
    backgroundColor: colors.primary,
  },
  month: {
    position: "absolute",
    top: 30,
    width: "100%",
    textAlign: "center",
    fontFamily: fonts.date,
    fontSize: 27,
    lineHeight: 36,
    color: colors.white,
  },
  weekday: {
    position: "absolute",
    top: 60,
    width: "100%",
    textAlign: "center",
    fontFamily: fonts.quote,
    fontSize: 11,
    lineHeight: 17,
    color: muted,
  },
  day: {
    position: "absolute",
    top: 75,
    width: "100%",
    textAlign: "center",
    fontFamily: fonts.date,
    fontSize: 53,
    lineHeight: 68,
    color: colors.white,
  },
  quote: {
    position: "absolute",
    top: 144,
    bottom: 141,
    left: 21,
    right: 21,
    justifyContent: "flex-end",
  },
  mark: {
    fontFamily: fonts.quote,
    fontSize: 47,
    lineHeight: 53,
    color: colors.white,
  },
  content: {
    fontFamily: fonts.quote,
    fontSize: 31,
    lineHeight: 39,
    flexShrink: 1,
    color: colors.white,
  },
  credit: {
    position: "absolute",
    top: 331,
    left: CREDIT_INSET,
    right: CREDIT_INSET,
    bottom: 38,
    borderTopWidth: 1,
    borderColor: muted,
    paddingTop: 15,
    gap: 4,
  },
  creditRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: CREDIT_GAP,
  },
  creditMeasure: {
    position: "absolute",
    left: CREDIT_INSET,
    top: 331,
    width: CREDIT_WIDTH,
    opacity: 0,
  },
  author: {
    maxWidth: "100%",
    fontFamily: fonts.quote,
    fontSize: 11,
    lineHeight: 15,
    color: muted,
  },
  tags: {
    maxWidth: "100%",
    textAlign: "right",
    fontFamily: fonts.quote,
    fontSize: 11,
    lineHeight: 15,
    color: muted,
  },
  tagsInRow: { flex: 1, minWidth: 0 },
  brand: {
    position: "absolute",
    top: 418,
    width: "100%",
    textAlign: "center",
    fontFamily: fonts.quote,
    fontSize: 12,
    lineHeight: 18,
    color: colors.white,
  },
});
