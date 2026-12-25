import {
  Award,
  House,
  Flame,
  Clock,
  Rocket,
  Star,
  Trophy,
  MessageSquareMore,
  Users,
  Clapperboard,
} from "lucide-react";

export const KEYS = {
  saved: "anyblog:saved-posts",
  hidden: "anyblog:hidden-posts",
  muted: "anyblog:muted-authors",
  tags: "anyblog:followed-tags",
  read: "anyblog:read-posts",
  prefs: "anyblog:feed-prefs",
  streak: "anyblog:reading-streak",
};

export const PAGE_SIZE = 10;
export const POLL_MS = 30_000;

// Lets PostDetail know it can go back in history to the exact feed entry.
export const FEED_LINK_STATE = { fromFeed: true };

export const SORT_TABS = [
  { value: "for you", label: "For you", Icon: Star },
  { value: "hot", label: "Hot", Icon: Flame },
  { value: "new", label: "New", Icon: Clock },
  { value: "rising", label: "Rising", Icon: Rocket },
  { value: "top", label: "Top", Icon: Trophy },
  { value: "best", label: "Best", Icon: Award },
];

export const RANGES = [
  { value: "day", label: "Today", ms: 86_400_000 },
  { value: "week", label: "Week", ms: 7 * 86_400_000 },
  { value: "month", label: "Month", ms: 30 * 86_400_000 },
  { value: "year", label: "Year", ms: 365 * 86_400_000 },
  { value: "all", label: "All time", ms: Infinity },
];

export const LANGUAGES = [
  { value: "", label: "Any language" },
  { value: "en", label: "English" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "hi", label: "Hindi" },
  { value: "bn", label: "Bengali" },
  { value: "ja", label: "Japanese" },
  { value: "other", label: "Other" },
];

export const KNOWN_LANGUAGE_CODES = new Set(
  LANGUAGES.map(({ value }) => value).filter(
    (value) => value && value !== "other"
  )
);

export const MIN_READ_OPTIONS = [
  { value: 0, label: "Any length" },
  { value: 3, label: "3+ min" },
  { value: 5, label: "5+ min" },
  { value: 10, label: "10+ min" },
];

export const NAV_ITEMS = [
  { to: "/", label: "Home", Icon: House, active: true },
  { path: "/reels", label: "Reels", Icon: Clapperboard },
  { path: "/discuss", label: "Discuss", Icon: MessageSquareMore },
  { path: "/groups", label: "Groups", Icon: Users },
];