import type { ComponentRef } from "react";
import type { View } from "react-native";

export const supportsQuoteImageSharing = false;

export async function shareQuoteImage(_view: ComponentRef<typeof View>) {
  throw new Error("Image sharing unavailable");
}
