import { useLocalSearchParams } from "expo-router";
import { GroupDetailScreen } from "@/features/friend-group/screens/GroupDetailScreen";

export default function GroupDetailRoute() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  return (
    <GroupDetailScreen
      key={`${id}/${tab ?? ""}`}
      id={Number(id)}
      openJoinRequests={tab === "join-requests"}
    />
  );
}
