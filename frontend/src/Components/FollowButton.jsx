import { useEffect, useState } from "react";
import { UserCheck, UserPlus } from "lucide-react";
import { userApi } from "../api/users.js";
import { logger } from "../utils/logger.js";
import {
  cacheKey,
  deleteCachedRelationship,
  getCachedRelationship,
  setCachedRelationship,
  storeRelationship,
  subscribeToRelationship,
  viewerCacheId,
} from "./followRelationshipStore.js";
import "./FollowButton.css";

// A feed post's author may not include relationship data. In that case we load
// the public profile once per viewer/author pair and reuse the result.
const unwrapResponse = (response) => {
  const body = response?.data ?? response;
  return body?.data ?? body;
};

const readProfileRelationship = async (username, token, key) => {
  const cached = getCachedRelationship(key);
  if (cached) return cached; // May be either a state object or an in-flight promise.

  const pending = userApi.getProfile(username, token).then((response) => {
    const profile = unwrapResponse(response);
    const relationship = profile?.relationship ?? {};
    const stats = profile?.stats ?? {};
    return {
      isFollowing: Boolean(relationship.isFollowing),
      followersCount: Number.isFinite(Number(stats.followersCount))
        ? Number(stats.followersCount)
        : null,
    };
  });

  setCachedRelationship(key, pending);
  try {
    const state = await pending;
    storeRelationship(key, state);
    return state;
  } catch (error) {
    deleteCachedRelationship(key, pending);
    throw error;
  }
};

export default function FollowButton({
  userId,
  username,
  account,
  token,
  onNeedAuth,
  onFollowingChange,
  initialIsFollowing,
  initialFollowersCount,
  className = "",
}) {
  const normalizedUsername = String(username ?? "").trim().toLowerCase();
  const viewerId = viewerCacheId(account);
  const isSelf = Boolean(
    account?.username &&
      account.username.trim().toLowerCase() === normalizedUsername
  );
  const key = cacheKey(viewerId, normalizedUsername);
  const hasInitialRelationship = typeof initialIsFollowing === "boolean";

  const [isFollowing, setIsFollowing] = useState(
    hasInitialRelationship ? initialIsFollowing : false
  );
  const [followersCount, setFollowersCount] = useState(
    Number.isFinite(Number(initialFollowersCount)) && initialFollowersCount != null
      ? Number(initialFollowersCount)
      : null
  );
  const [loading, setLoading] = useState(
    Boolean(normalizedUsername && account && token && !hasInitialRelationship)
  );
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Keep repeated cards for the same author in sync (for example, when an
  // author has more than one post in the feed).
  useEffect(() => {
    if (!account || !token || isSelf) return undefined;

    return subscribeToRelationship(key, (state) => {
      setIsFollowing(state.isFollowing);
      setFollowersCount(state.followersCount);
    });
  }, [account, token, isSelf, key]);

  useEffect(() => {
    let active = true;

    if (!normalizedUsername || isSelf) {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    if (hasInitialRelationship) {
      const initialState = {
        isFollowing: initialIsFollowing,
        followersCount: Number.isFinite(Number(initialFollowersCount)) &&
          initialFollowersCount != null
          ? Number(initialFollowersCount)
          : null,
      };
      setErrorMessage("");
      setIsFollowing(initialState.isFollowing);
      setFollowersCount(initialState.followersCount);
      if (account && token) storeRelationship(key, initialState);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    // Guests cannot have a follow relationship. They can still click the button
    // and will be sent to sign-in.
    if (!account || !token) {
      setIsFollowing(false);
      setFollowersCount(null);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    readProfileRelationship(normalizedUsername, token, key)
      .then((state) => {
        if (!active) return;
        setErrorMessage("");
        setIsFollowing(state.isFollowing);
        setFollowersCount(state.followersCount);
      })
      .catch((error) => {
        // Keep the button usable even if the profile-state lookup fails.
        logger.warn("Could not load follow state:", error);
        if (active) {
          setIsFollowing(false);
          setFollowersCount(null);
          setErrorMessage("Could not load follow status. Try again.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    normalizedUsername,
    account,
    token,
    isSelf,
    hasInitialRelationship,
    initialIsFollowing,
    initialFollowersCount,
    key,
  ]);

  if (!normalizedUsername || isSelf) return null;

  const handleClick = async () => {
    if (!account || !token) {
      onNeedAuth?.();
      return;
    }
    if (busy || loading || !userId) return;

    setErrorMessage("");
    const previousFollowing = isFollowing;
    const previousCount = followersCount;
    const nextFollowing = !previousFollowing;

    // Optimistic UI; restore it if the request fails.
    const optimisticCount = previousCount == null
      ? null
      : Math.max(0, previousCount + (nextFollowing ? 1 : -1));
    const optimisticState = {
      isFollowing: nextFollowing,
      followersCount: optimisticCount,
    };
    setIsFollowing(optimisticState.isFollowing);
    setFollowersCount(optimisticState.followersCount);
    storeRelationship(key, optimisticState);
    setBusy(true);

    try {
      const response = nextFollowing
        ? await userApi.follow(userId, token)
        : await userApi.unfollow(userId, token);
      const result = unwrapResponse(response);
      const nextState = {
        isFollowing:
          typeof result?.isFollowing === "boolean"
            ? result.isFollowing
            : typeof result?.following === "boolean"
              ? result.following
              : nextFollowing,
        followersCount: Number.isFinite(Number(result?.followersCount))
          ? Number(result.followersCount)
          : previousCount == null
            ? null
            : Math.max(0, previousCount + (nextFollowing ? 1 : -1)),
      };

      setIsFollowing(nextState.isFollowing);
      setFollowersCount(nextState.followersCount);
      storeRelationship(key, nextState);
      onFollowingChange?.(nextState.isFollowing);
    } catch (error) {
      setIsFollowing(previousFollowing);
      setFollowersCount(previousCount);
      storeRelationship(key, {
        isFollowing: previousFollowing,
        followersCount: previousCount,
      });
      setErrorMessage(
        error?.message || "Could not update follow. Please try again."
      );
      logger.error("Follow action failed:", error);
    } finally {
      setBusy(false);
    }
  };

  const disabled = loading || busy || !userId;
  const label = loading ? "Loading…" : busy ? "Saving…" : isFollowing ? "Following" : "Follow";

  return (
    <span className="follow-control">
      <button
        type="button"
        className={`follow-btn ${isFollowing ? "following" : ""} ${className}`.trim()}
        onClick={handleClick}
        disabled={disabled}
        aria-pressed={isFollowing}
        aria-label={isFollowing ? `Unfollow ${username}` : `Follow ${username}`}
        title={
          followersCount == null
            ? label
            : `${label} · ${followersCount} followers`
        }
      >
        {isFollowing ? (
          <UserCheck size={14} className="follow-icon" aria-hidden="true" />
        ) : (
          <UserPlus size={14} className="follow-icon" aria-hidden="true" />
        )}
        {label}
      </button>
      {errorMessage && (
        <span className="follow-error" role="alert">
          {errorMessage}
        </span>
      )}
    </span>
  );
}
