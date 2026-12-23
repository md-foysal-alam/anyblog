import { Globe, Lock, Users } from "lucide-react";

export const REEL_PAGE_SIZE = 6;

export const VISIBILITY_OPTIONS = [
  { value: "public", label: "Public", Icon: Globe },
  { value: "followers", label: "Followers", Icon: Users },
  { value: "private", label: "Only me", Icon: Lock },
];

export const VISIBILITY = {
  public: { label: "Public", Icon: Globe },
  followers: { label: "Followers", Icon: Users },
  private: { label: "Only me", Icon: Lock },
};

export const getReelVisibility = (visibility) =>
  VISIBILITY[visibility] || VISIBILITY.public;

export function formatCount(value) {
  const count = Number(value) || 0;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(count);
}

export const prefersReducedMotion = () => {
  if (typeof window === "undefined") return false;
  if (document.documentElement?.dataset?.reduceMotion === "true") return true;
  return Boolean(
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
  );
};
