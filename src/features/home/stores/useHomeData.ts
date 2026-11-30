import { useSyncExternalStore } from "react";
import { homeResource } from "./homeResource";
export function useHomeData(resource = homeResource) {
  return useSyncExternalStore(
    resource.subscribe,
    resource.getSnapshot,
    resource.getSnapshot
  );
}
