import { useRef, type ComponentRef } from "react";
import type { ScrollView } from "react-native";

import { PICKER_ROW_HEIGHT } from "../constants/pickerLayout";

// 고정 높이의 선택 목록에서 항목을 열의 가운데로 이동한다.
export function usePickerScroll() {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollToIndex = (index: number, animated = false) => {
    if (index < 0) return;
    ref.current?.scrollTo({ y: index * PICKER_ROW_HEIGHT, animated });
  };
  return { ref, scrollToIndex };
}
