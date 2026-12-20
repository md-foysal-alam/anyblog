// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import Header from "../../Components/Header.jsx";
import SmartLoader from "../../Components/SmartLoader.jsx";

import { useAuth } from "../../context/AuthContext.jsx";
import useGlobalSettings from "../../context/useGlobalSettings.js";
import { postApi } from "../../api/posts.js";
import { buildPostPath, getPostUrl } from "../../api/postUrl.js";
import { buildProfilePath } from "../../api/postUrl.js";
import { getTags } from "../Feed/utils.js";

import usePostData from "./hooks/usePostData.js";
import useComments from "./hooks/useComments.js";
import useRelatedPosts from "./hooks/useRelatedPosts.js";
import useSeoMeta from "./hooks/useSeoMeta.js";
import useCanonicalRedirect from "./hooks/useCanonicalRedirect.js";
import useScrollProgress from "./hooks/useScrollProgress.js";
import useReaderSettings from "./hooks/useReaderSettings.js";
import useSavedPost from "./hooks/useSavedPost.js";
import useCopyLink from "./hooks/useCopyLink.js";

import PostActionRail from "./components/PostActionRail.jsx";
import PostArticle from "./components/PostArticle.jsx";
import DiscussionSection from "./components/DiscussionSection.jsx";
import AuthorCard from "./components/AuthorCard.jsx";
import RelatedStories from "./components/RelatedStories.jsx";
import ReaderSettings from "./components/ReaderSettings.jsx";
import PostNotFound from "./components/PostNotFound.jsx";

import { isPostSaved } from "./utils/storage.js";
import {
  countAll, updateCommentInTree, removeCommentFromTree,
} from "./utils/commentTree.js";
import {
  getResponseData, normalizeCommentNode, attachCommentAuthor,
} from "./utils/commentNormalize.js";
import { errorMessage } from "./utils/errors.js";

import "./PostDetail.css";

export default function PostDetail() {
  const { username: routeUsername, slug } = useParams();
  const urlUsername = String(routeUsername ?? "").trim().toLowerCase();

  const { account, token, loading: authLoading } = useAuth();
  const { settings, updateSettings } = useGlobalSettings();

  const navigate = useNavigate();
  const location = useLocation();

  const [commentSort, setCommentSort] = useState("newest");
  const [newComment, setNewComment] = useState("");
  const [commentComposerRevision, setCommentComposerRevision] = useState(0);
  const [replyingTo, setReplyingTo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState(null);
  const [newCommentId, setNewCommentId] = useState(null);
  const [readTime, setReadTime] = useState(1);

  const newCommentRef = useRef(null);
  const submittingRef = useRef(false);

  /* Hooks */
  const { post, setPost, loading, loadError, commentsTotal, setCommentsTotal } = usePostData({
    urlUsername, slug, token, authLoading,
  });

  const postMatchesUrl = Boolean(
    post && post.slug === slug &&
    String(post.author?.username ?? "").toLowerCase() === urlUsername
  );

  const internalPostId = post?.id;

  const {
    comments, setComments, commentsLoading, commentsLoadingMore,
    commentsHasMore, topLevelTotal, setTopLevelTotal, totalComments,
    loadMoreComments, loadReplies,
  } = useComments({ internalPostId, postMatchesUrl, commentSort, token });

  const { relatedLoading, relatedError, relatedPosts, retryRelated } =
    useRelatedPosts({ post, token });

  const { showSettings, setShowSettings, settingsRef } = useReaderSettings();
  const { saved, toggleSaved } = useSavedPost(post?.id, isPostSaved(post?.id));

  /* Derived */
  const canonicalPath = useMemo(() => {
    if (post?.slug) {
      const path = getPostUrl(post);
      if (path) return path;
    }
    return buildPostPath(routeUsername, slug) ?? "/";
  }, [post, routeUsername, slug]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return canonicalPath;
    return new URL(canonicalPath, window.location.origin).toString();
  }, [canonicalPath]);

  const tweetUrl = useMemo(
    () => `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      post?.title || ""
    )}&url=${encodeURIComponent(shareUrl)}`,
    [post?.title, shareUrl]
  );

  const { copied, copyLink } = useCopyLink(shareUrl);
  const scrollProgress = useScrollProgress(Boolean(post?.id));

  const sortedComments = useMemo(() => {
    const list = [...comments];
    const getTime = (c) => new Date(c?.createdAt || 0).getTime() || 0;
    const getCount = (c) =>
      c?.replyCount !== undefined ? Number(c.replyCount) || 0 : countAll(c?.replies || []);
    if (commentSort === "newest") return list.sort((a, b) => getTime(b) - getTime(a));
    if (commentSort === "replies") {
      return list.sort((a, b) => getCount(b) - getCount(a) || getTime(b) - getTime(a));
    }
    return list.sort((a, b) => getTime(a) - getTime(b));
  }, [comments, commentSort]);

  /* Sync post commentCount → comments hook */
  useEffect(() => {
    if (commentsTotal != null) setCommentsTotal(commentsTotal);
  }, [commentsTotal, setCommentsTotal]);

  /* Post-derived read time */
  useEffect(() => {
    if (!post) return;
    const words = String(post.content || "").trim().split(/\s+/).filter(Boolean).length;
    setReadTime(Math.max(1, Math.ceil(words / 200)));
  }, [post]);

  /* SEO + canonical redirect */
  useSeoMeta({ post, shareUrl });
  useCanonicalRedirect({ post });

  /* Scroll to #comments */
  useEffect(() => {
    if (!post?.id || location.hash !== "#comments") return undefined;
    const timer = window.setTimeout(() => {
      document.getElementById("comments")?.scrollIntoView({ block: "start" });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [post?.id, location.hash]);

  /* Focus new comment */
  useEffect(() => {
    if (newCommentId && newCommentRef.current) {
      newCommentRef.current.scrollIntoView({ behavior: "auto", block: "center" });
    }
  }, [newCommentId]);

  useEffect(() => {
    if (!newCommentId) return undefined;
    const timer = window.setTimeout(() => setNewCommentId(null), 3000);
    return () => window.clearTimeout(timer);
  }, [newCommentId]);

  /* Handlers */
  const backToFeed = useCallback((event) => {
    if (location.state?.fromFeed) {
      event.preventDefault();
      navigate(-1);
    }
  }, [location.state, navigate]);

  const needAuth = useCallback(() => {
    const from = `${canonicalPath}${location.hash || ""}`;
    navigate("/signin", { state: { from } });
  }, [navigate, canonicalPath, location.hash]);

  const handleReactionChange = useCallback((liked, likeCount) => {
    setPost((current) =>
      current ? { ...current, likedByMe: liked, likeCount } : current
    );
  }, [setPost]);

  const handleVoteChange = useCallback((myVote, voteCount) => {
    setPost((current) =>
      current ? { ...current, myVote, voteCount } : current
    );
  }, [setPost]);

  const handleCommentReactionChange = useCallback(
    (commentId, liked, likeCount) => {
      setComments((prev) =>
        updateCommentInTree(prev, commentId, { likedByMe: liked, likeCount })
      );
    },
    [setComments]
  );

  const scrollToComments = () =>
    document.getElementById("comments")?.scrollIntoView({ behavior: "auto", block: "start" });

  const handleAddComment = async (event) => {
    event?.preventDefault();
    const text = newComment.trim();
    if (!text || !token || !account || !internalPostId || commentsLoading || submittingRef.current) return;
    submittingRef.current = true;

    const tempId = `temp-${Date.now()}`;
    const optimistic = {
      id: tempId, parentId: null, content: text,
      createdAt: new Date().toISOString(),
      author: {
        id: account.id, username: account.username,
        displayName: account.displayName, avatarUrl: account.avatarUrl,
      },
      replyCount: 0, likeCount: 0, likedByMe: false,
      replies: [], repliesHasMore: false, repliesNextCursor: null,
      _optimistic: true,
    };

    setComments((prev) => [...prev, optimistic]);
    setNewComment("");
    setSubmitting(true);

    try {
      const response = await postApi.addComment(internalPostId, text, null, token);
      const savedComment = normalizeCommentNode(
        attachCommentAuthor(getResponseData(response), account)
      );
      setComments((prev) =>
        prev.map((c) => (c.id === tempId ? savedComment : c))
      );
      setCommentsTotal((prev) => prev + 1);
      setTopLevelTotal((prev) => prev + 1);
      setCommentComposerRevision((prev) => prev + 1);
      setNewCommentId(savedComment.id);
    } catch (error) {
      setComments((prev) => prev.filter((c) => c.id !== tempId));
      setNewComment(text);
      window.alert(errorMessage(error));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const submitReply = async (content, parentId, onSuccess) => {
    if (!token || !internalPostId || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const response = await postApi.addComment(internalPostId, content, parentId, token);
      const savedReply = normalizeCommentNode(
        attachCommentAuthor(getResponseData(response), account)
      );
      const addReplyToTree = (nodes) =>
        nodes.map((node) => {
          if (String(node.id) === String(parentId)) {
            return {
              ...node,
              replyCount: (Number(node.replyCount) || 0) + 1,
              replies: [savedReply, ...(node.replies || [])],
            };
          }
          if (node.replies?.length) {
            return { ...node, replies: addReplyToTree(node.replies) };
          }
          return node;
        });
      setComments((prev) => addReplyToTree(prev));
      setCommentsTotal((prev) => prev + 1);
      onSuccess?.();
    } catch (error) {
      window.alert(errorMessage(error));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleEditComment = async (comment, content) => {
    const text = String(content ?? "").trim();
    if (!comment?.id || !text) return;
    if (!token || !internalPostId) {
      throw new Error("You need to sign in to edit this comment.");
    }
    const response = await postApi.updateComment(internalPostId, comment.id, text, token);
    const updated = getResponseData(response) || {};
    const nextContent = typeof updated.content === "string" ? updated.content : text;
    const nextUpdatedAt = updated.updatedAt || new Date().toISOString();
    setComments((prev) =>
      updateCommentInTree(prev, comment.id, { content: nextContent, updatedAt: nextUpdatedAt })
    );
    return { ...updated, content: nextContent, updatedAt: nextUpdatedAt };
  };

  const handleDeleteComment = async (comment) => {
    if (!token || !internalPostId || deletingCommentId) return;
    if (!window.confirm("Delete this comment and any replies to it?")) return;
    setDeletingCommentId(comment.id);
    try {
      const response = await postApi.deleteComment(internalPostId, comment.id, token);
      const deletedData = getResponseData(response);
      const deletedCount = Math.max(1, Number(deletedData?.deletedCount) || 1);
      setComments((prev) => removeCommentFromTree(prev, comment.id));
      setCommentsTotal((prev) => Math.max(0, prev - deletedCount));
      if (!comment.parentId) {
        setTopLevelTotal((prev) => Math.max(0, prev - 1));
      }
      setReplyingTo(null);
    } catch (error) {
      window.alert(errorMessage(error));
    } finally {
      setDeletingCommentId(null);
    }
  };

  /* Loading / error states */
  const showSkeleton = authLoading || loading || (Boolean(post) && !postMatchesUrl);
  if (showSkeleton) {
    return (
      <>
        <Header />
        <main className="smart-loader-story-container">
          <SmartLoader variant="story" label="Loading story…" />
        </main>
      </>
    );
  }
  if (!post) {
    return (
      <>
        <Header />
        <PostNotFound loadError={loadError} backToFeed={backToFeed} />
      </>
    );
  }

  /* Derived post data */
  const authorLabel = post.author?.displayName || post.author?.username || "Anonymous";
  const authorProfileUrl = buildProfilePath(post.author?.username);
  const accountProfileUrl = buildProfilePath(account?.username);
  const postImages = Array.isArray(post.media) ? post.media.filter((i) => i?.url) : [];
  const postTags = getTags(post);
  const postTaggedUsers = Array.isArray(post.taggedUsers)
    ? post.taggedUsers.filter((p) => p?.username) : [];
  const followers = post.author?.stats?.followersCount ?? post.author?.followersCount;
  const returnToPost = `${canonicalPath}${location.hash || ""}`;
  const theme = settings.theme;
  const fontSize = settings.readerFontSize;
  const fontFamily = settings.readerFontFamily === "sans" ? "var(--font-sans)" : "var(--font-serif)";

  return (
    <>
      <div className="reading-progress-container" aria-hidden="true">
        <div className="reading-progress-bar" style={{ width: `${scrollProgress}%` }} />
      </div>

      <Header />

      <main className="container reader reader-page">
        <PostActionRail
          post={post} account={account} token={token} needAuth={needAuth}
          handleVoteChange={handleVoteChange} handleReactionChange={handleReactionChange}
          totalComments={totalComments} scrollToComments={scrollToComments}
          saved={saved} toggleSaved={toggleSaved} copied={copied} copyLink={copyLink}
          tweetUrl={tweetUrl}
        />

        <div className="post-column">
          <PostArticle
            post={post} postImages={postImages} postTags={postTags}
            postTaggedUsers={postTaggedUsers} authorLabel={authorLabel}
            authorProfileUrl={authorProfileUrl} account={account} token={token}
            needAuth={needAuth} followers={followers} readTime={readTime}
            backToFeed={backToFeed}
          />

          <DiscussionSection
            totalComments={totalComments} topLevelTotal={topLevelTotal}
            commentsHasMore={commentsHasMore} commentSort={commentSort}
            setCommentSort={setCommentSort} account={account}
            accountProfileUrl={accountProfileUrl} newComment={newComment}
            setNewComment={setNewComment} handleAddComment={handleAddComment}
            commentComposerRevision={commentComposerRevision} submitting={submitting}
            commentsLoading={commentsLoading} sortedComments={sortedComments}
            internalPostId={internalPostId}
            postAuthorUsername={post.author?.username}
            replyingTo={replyingTo} setReplyingTo={setReplyingTo}
            submitReply={submitReply} token={token} needAuth={needAuth}
            handleCommentReactionChange={handleCommentReactionChange}
            deletingCommentId={deletingCommentId}
            handleDeleteComment={handleDeleteComment}
            handleEditComment={handleEditComment} loadReplies={loadReplies}
            newCommentId={newCommentId} newCommentRef={newCommentRef}
            loadMoreComments={loadMoreComments}
            commentsLoadingMore={commentsLoadingMore} returnToPost={returnToPost}
          />
        </div>

        <aside className="post-aside" aria-label="Author and related stories">
          <AuthorCard
            authorLabel={authorLabel} authorProfileUrl={authorProfileUrl}
            post={post} account={account} token={token} needAuth={needAuth}
            followers={followers}
          />
          <RelatedStories
            relatedLoading={relatedLoading} relatedError={relatedError}
            relatedPosts={relatedPosts} retryRelated={retryRelated}
          />
        </aside>

        <ReaderSettings
          showSettings={showSettings} setShowSettings={setShowSettings}
          settingsRef={settingsRef} theme={theme} updateSettings={updateSettings}
          fontSize={fontSize} fontFamily={fontFamily}
        />
      </main>
    </>
  );
}