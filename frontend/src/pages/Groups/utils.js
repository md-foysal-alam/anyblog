import { getOptimizedImageUrl } from "../../api/mediaUrl.js";

export const GROUP_PRIVACY_LABEL = {
  public: "Public group",
  private: "Private group",
};

export const formatRelativeTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  const timestamp = date.getTime();
  if (Number.isNaN(timestamp)) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
};

export const getGroupCoverUrl = (url, width = 1200) =>
  url ? getOptimizedImageUrl(url, width) : "";

export const ROLE_LABEL = {
  owner: "Owner",
  admin: "Admin",
  moderator: "Moderator",
  member: "Member",
};

export const GROUP_CATEGORIES = [
  { value: "all", label: "All" },
  { value: "general", label: "General" },
  { value: "tech", label: "Tech" },
  { value: "education", label: "Education" },
  { value: "sports", label: "Sports" },
  { value: "health", label: "Health" },
  { value: "business", label: "Business" },
  { value: "arts", label: "Arts" },
  { value: "travel", label: "Travel" },
  { value: "food", label: "Food" },
  { value: "music", label: "Music" },
  { value: "gaming", label: "Gaming" },
  { value: "local", label: "Local" },
  { value: "other", label: "Other" },
];

export const GROUP_CATEGORY_LABEL = Object.fromEntries(
  GROUP_CATEGORIES.filter((item) => item.value !== "all").map((item) => [
    item.value,
    item.label,
  ])
);

export const GROUP_SORT_OPTIONS = [
  { value: "recent", label: "Newest" },
  { value: "popular", label: "Most popular" },
  { value: "name", label: "A–Z" },
];
