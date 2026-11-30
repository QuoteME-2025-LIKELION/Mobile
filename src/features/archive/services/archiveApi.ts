import { session } from "@/features/auth/services/session";
import { archiveDateKey } from "../utils/archiveDate";

export type ArchiveTab = "all" | "mine" | "bookmarks";

type ArchiveResponse = {
  id: number;
  content: string;
  originalContent: string | null;
  authorName: string;
  authorBirthYear: number | null;
  taggedMemberNames: string[];
  tags: { nickname: string }[];
  createDate: string;
  isBookmarked: boolean;
};

export type ArchiveQuote = {
  id: number;
  content: string;
  originalContent: string | null;
  nickname: string;
  birthYear: number | null;
  tags: string[];
  taggedNicknames: string[];
  createdAt: string;
  isBookmarked: boolean;
};

export function getArchivePath(tab: ArchiveTab, date: Date, month: string) {
  if (tab === "mine") return "/api/archives/me";
  if (tab === "bookmarks") return `/api/archives/bookmarks?month=${month}`;
  return `/api/archives?date=${archiveDateKey(date)}`;
}

export async function getArchiveQuotes(path: string, signal: AbortSignal) {
  const quotes = await session.request<ArchiveResponse[]>(path, { signal });
  return quotes.map<ArchiveQuote>((quote) => ({
    id: quote.id,
    content: quote.content,
    originalContent: quote.originalContent,
    nickname: quote.authorName,
    birthYear: quote.authorBirthYear,
    tags: quote.taggedMemberNames,
    taggedNicknames: quote.tags.map(({ nickname }) => nickname),
    createdAt: quote.createDate.slice(0, 10),
    isBookmarked: quote.isBookmarked,
  }));
}
