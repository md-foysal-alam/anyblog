import { initialsOf } from "../utils.js";

export default function Avatar({
  user,
  name,
  iconUrl,
  isGroup = false,
  size = "md",
}) {
  const url = iconUrl ?? user?.avatarUrl;
  return (
    <span
      className={`discuss-avatar discuss-avatar-${size}${
        isGroup ? " discuss-avatar-group" : ""
      }`}
      aria-hidden="true"
    >
      {url ? (
        <img src={url} alt="" loading="lazy" />
      ) : isGroup ? (
        initialsOf({ displayName: name || "Group" })
      ) : (
        initialsOf(user)
      )}
    </span>
  );
}
