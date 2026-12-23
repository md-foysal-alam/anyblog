import { Link } from "react-router-dom";
import { Globe2, Lock, Users } from "lucide-react";
import {
  getGroupCoverUrl,
  GROUP_CATEGORY_LABEL,
  GROUP_PRIVACY_LABEL,
} from "../utils.js";

export default function GroupCard({ group }) {
  const isPrivate = group.privacy === "private";
  const cover = getGroupCoverUrl(group.coverUrl, 800);
  let membershipLabel = "";
  if (group.membershipStatus === "active") {
    membershipLabel = group.myRole === "owner" ? "Owner" : "Joined";
  } else if (group.membershipStatus === "pending") {
    membershipLabel = "Request pending";
  }

  return (
    <Link to={`/groups/${encodeURIComponent(group.slug)}`} className="group-card">
      <div className="group-card-cover">
        {cover ? (
          <img
            src={cover}
            alt=""
            loading="lazy"
            decoding="async"
            width="800"
            height="450"
          />
        ) : (
          <span className="group-card-cover-fallback" aria-hidden="true">
            <Users size={34} />
          </span>
        )}
        <span className={`group-privacy-badge ${isPrivate ? "is-private" : ""}`}>
          {isPrivate ? (
            <Lock size={12} aria-hidden="true" />
          ) : (
            <Globe2 size={12} aria-hidden="true" />
          )}
          {GROUP_PRIVACY_LABEL[group.privacy] || "Group"}
        </span>
        {membershipLabel && (
          <span className="group-membership-badge">{membershipLabel}</span>
        )}
      </div>
      <div className="group-card-body">
        <h2 className="group-card-name">{group.name}</h2>
        <span className="group-category-chip">
          {GROUP_CATEGORY_LABEL[group.category] || "General"}
        </span>
        <p className="group-card-description">
          {group.description || "No description yet."}
        </p>
        <div className="group-card-meta">
          <span>
            <Users size={14} aria-hidden="true" />
            {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
          </span>
          <span>
            {group.postCount} {group.postCount === 1 ? "post" : "posts"}
          </span>
        </div>
      </div>
    </Link>
  );
}
