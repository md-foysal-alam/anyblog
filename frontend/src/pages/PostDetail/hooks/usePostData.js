import { useEffect, useRef, useState } from "react";
import { groupsApi } from "../../../api/groups.js";
import { postApi } from "../../../api/posts.js";
import { logger } from "../../../utils/logger.js";
import { getResponseData } from "../utils/commentNormalize.js";
import { errorMessage } from "../utils/errors.js";
import { getPageCache, setPageCache } from "../../../utils/pageCache.js";

const cacheKeyFor = (
  urlUsername,
  slug,
  token,
  groupSlug = "",
  groupPostId = ""
) =>
  groupSlug && groupPostId
    ? `grouppost:${groupSlug}:${groupPostId}:${token || "guest"}`
    : `post:${urlUsername || ""}:${slug || ""}:${token || "guest"}`;

const normalizeGroupPost = (raw) => {
  const videoUrl = raw?.videoUrl || "";
  const imageUrl = raw?.imageUrl || "";
  let media = Array.isArray(raw?.media)
    ? raw.media.filter((item) => item?.url)
    : [];
  if (media.length === 0) {
    if (videoUrl) media.push({ type: "video", url: videoUrl });
    if (imageUrl) media.push({ type: "image", url: imageUrl });
  }
  return {
    ...raw,
    isGroupPost: true,
    title: raw?.title || "",
    theme: raw?.theme || "default",
    media,
    tags: Array.isArray(raw?.tags) ? raw.tags : [],
    taggedUsers: Array.isArray(raw?.taggedUsers) ? raw.taggedUsers : [],
    likeCount: Number(raw?.reactionCount) || 0,
    commentCount: Number(raw?.commentCount) || 0,
    likedByMe: Boolean(raw?.likedByMe),
    canInteract: raw?.myGroupStatus === "active",
  };
};

export default function usePostData({
  urlUsername,
  slug,
  token,
  authLoading,
  groupSlug = "",
  groupPostId = "",
}) {
  const isGroupPost = Boolean(groupSlug && groupPostId);
  const cacheKey = cacheKeyFor(
    urlUsername,
    slug,
    token,
    isGroupPost ? groupSlug : "",
    isGroupPost ? groupPostId : ""
  );
  const cachedPost = getPageCache(cacheKey);
  const [post, setPost] = useState(() => cachedPost ?? null);
  const [loading, setLoading] = useState(() => !cachedPost);
  const [loadError, setLoadError] = useState("");
  const [commentsTotal, setCommentsTotal] = useState(
    () => Number(cachedPost?.commentCount) || 0
  );
  const loadedRef = useRef(null);

  useEffect(() => {
    if (authLoading) return undefined;
    const loaded = loadedRef.current;
    const sameStory = Boolean(loaded) && (
      isGroupPost
        ? loaded.groupSlug === groupSlug && loaded.groupPostId === groupPostId
        : loaded.slug === slug && loaded.username === urlUsername
    );
    if (sameStory && loaded.token === token) return undefined;

    const cached = getPageCache(cacheKey);
    const hadData = Boolean(cached) || sameStory;
    let cancelled = false;
    const fetchPost = async () => {
      if (!hadData) {
        loadedRef.current = null;
        setLoading(true);
        setLoadError("");
        setPost(null);
        setCommentsTotal(0);
      } else if (cached && !sameStory) {
        setPost(cached);
        setLoading(false);
      }
      try {
        let fetchedPost;
        if (isGroupPost) {
          if (!groupSlug || !groupPostId) {
            throw new Error("Invalid group post URL.");
          }
          const groupResponse = await groupsApi.getPost(
            groupSlug,
            groupPostId,
            token
          );
          const groupData = getResponseData(groupResponse);
          const raw = groupData?.post ?? groupData;
          if (!raw?.id) throw new Error("Post not found.");
          fetchedPost = normalizeGroupPost(raw);
        } else {
          if (!slug || !urlUsername) throw new Error("Invalid post URL.");
          const postResponse = await postApi.getPostByPath(
            urlUsername,
            slug,
            token
          );
          fetchedPost = getResponseData(postResponse);
          if (!fetchedPost?.id) throw new Error("Post not found.");
        }
        if (cancelled) return;

        loadedRef.current = isGroupPost
          ? { groupSlug, groupPostId, token }
          : { username: urlUsername, slug: fetchedPost.slug, token };
        setPost(fetchedPost);
        setPageCache(cacheKey, fetchedPost);

        const postCommentCount = Number(fetchedPost.commentCount);
        if (Number.isFinite(postCommentCount)) {
          setCommentsTotal((prev) =>
            sameStory ? Math.max(prev, postCommentCount) : postCommentCount
          );
        }
        setLoading(false);
      } catch (error) {
        if (!cancelled && !hadData) {
          logger.error("Failed to load post:", error);
          setLoadError(errorMessage(error));
          setPost(null);
          setLoading(false);
        } else if (!cancelled) {
          setLoading(false);
        }
      }
    };
    fetchPost();
    return () => { cancelled = true; };
  }, [
    urlUsername,
    slug,
    token,
    authLoading,
    cacheKey,
    isGroupPost,
    groupSlug,
    groupPostId,
  ]);

  return {
    post, setPost, loading, loadError,
    commentsTotal, setCommentsTotal,
  };
}
