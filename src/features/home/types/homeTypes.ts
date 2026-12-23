export type TagRequestStatus = "NONE" | "PENDING" | "ACCEPTED" | "REJECTED";

export type FeedItem = {
  id: number;
  memberId?: number;
  birthYear?: string | null;
  nickname: string;
  introduction?: string;
  profileImage?: string;
  content: string | null;
  tags: string[];
  timeAgo?: string;
  isAiGenerated?: boolean;
  isBookmarked?: boolean;
  tagStatus?: TagRequestStatus | "TAGGED" | "LOADING" | "ERROR";
  canPoke?: boolean;
  pokedToday?: boolean;
};
export type FeedGroup = { id: number; name: string };
export type MyQuote = {
  id: number;
  content: string;
  nickname: string;
  birthYear: string | null;
  isBookmarked?: boolean;
  tags: string[];
};
export type MyProfile = {
  id: number;
  nickname: string;
  introduction: string;
  profileImage: string | null;
  profileCompleted: boolean;
};
export type HomeData = {
  profile: MyProfile;
  groups: FeedGroup[];
  myQuote: MyQuote | null;
  items: FeedItem[];
  unreadCount: number | null;
};
