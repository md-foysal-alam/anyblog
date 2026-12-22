export function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

import { getAvatarUrl as buildAvatarUrl } from "../../../utils/avatar.js";

export function getAvatarUrl(user) {
  return buildAvatarUrl(user, 160);
}