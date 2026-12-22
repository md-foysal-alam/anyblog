import { getOptimizedImageUrl } from "../api/mediaUrl.js";

// Avatar helper shared by headers, cards, comments, search, and notifications.
// Cloudinary avatars are resized automatically; other URL types pass through.
export function getAvatarUrl(user, size = 160) {
  if (!user) return "";
  if (user.avatarUrl) return getOptimizedImageUrl(user.avatarUrl, size);
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(
    user.displayName || user.username || "user"
  )}&background=af6a51&color=fff`;
}
