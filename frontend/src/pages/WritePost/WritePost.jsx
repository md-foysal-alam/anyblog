import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Columns2, ImagePlus, RotateCcw, Trash2 } from "lucide-react";

import { postApi } from "../../api/posts.js";
import MarkdownContent from "../../Components/MarkdownContent.jsx";
import MarkdownToolbar from "../../Components/MarkdownToolbar.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import PeopleTagInput from "../../Components/PeopleTagInput.jsx";
import PostThemePicker from "../../Components/PostThemePicker.jsx";
import TagInput from "../../Components/TagInput.jsx";
import UploadProgressOverlay from "../../Components/UploadProgressOverlay.jsx";
import {
  MAX_POST_IMAGES,
  MAX_POST_VIDEOS,
  POST_IMAGE_ASPECT_RATIO,
  getCropTransformStyle,
  hasCropAdjustment,
  uploadPostCover,
  uploadPostImage,
  uploadPostVideo,
} from "../../api/media.js";
import { getPostUrl } from "../../api/postUrl.js";

import { useAuth } from "../../context/AuthContext.jsx";
import {
  DEFAULT_POST_THEME,
  getPostThemeClass,
  hasCustomPostTheme,
} from "../../postThemes.js";
import { invalidateFeedCache } from "../Feed/feedCache.js";
import Header from "../../Components/Header.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import { logger } from "../../utils/logger.js";

import "./WritePost.css";

const MarkdownSourceEditor = lazy(() =>
  import("../../Components/MarkdownSourceEditor.jsx")
);
const ImageCropper = lazy(() => import("../../Components/ImageCropper.jsx"));

const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_FILE_BYTES = 100 * 1024 * 1024;
const draftStorageKey = (accountId) =>
  `anyblog:write-draft:${accountId || "anon"}`;

const readSavedDraft = (key) => {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.title?.trim() && !parsed.content?.trim() && !(parsed.tags?.length > 0)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const clearSavedDraft = (key) => {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore storage failures */
  }
};

/* =============== Write Post =================== */

export default function WritePost() {
  usePageMeta({
    title: "Write a story",
    description:
      "Draft, preview, and publish a new story with Markdown, images, and videos on anyBlog.",
    path: "/write",
    noindex: true,
  });

  const nav = useNavigate();

  const { account, token, refreshAccount } = useAuth();

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [theme, setTheme] = useState(DEFAULT_POST_THEME);
  const [tags, setTags] = useState([]);
  const [taggedUsers, setTaggedUsers] = useState([]);

  const [status, setStatus] = useState("published");

  const [cover, setCover] = useState(null);
  const [isCoverCropOpen, setIsCoverCropOpen] = useState(false);
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);
  const [isDraggingCover, setIsDraggingCover] = useState(false);

  const [images, setImages] = useState([]);
  const [videos, setVideos] = useState([]);
  const [editingImageId, setEditingImageId] = useState(null);
  const [uploads, setUploads] = useState({});

  const [tab, setTab] = useState("write");
  const [markdownEditorReady, setMarkdownEditorReady] = useState(false);

  const draftKey = draftStorageKey(account?.id);
  const [pendingDraft, setPendingDraft] = useState(() => readSavedDraft(draftKey));
  const [draftSavedAt, setDraftSavedAt] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fileInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const contentTextareaRef = useRef(null);
  const markdownEditorRef = useRef(null);
  const formRef = useRef(null);
  const previewUrlsRef = useRef(new Set());
  const uploadCacheRef = useRef(new Map());
  const imageIdRef = useRef(0);
  const videoIdRef = useRef(0);
  const submitStatusRef = useRef(status);
  const editingImage = images.find((image) => image.id === editingImageId);

  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    return () => {
      previewUrls.forEach((url) => URL.revokeObjectURL(url));
      previewUrls.clear();
    };
  }, []);

  /* =============== Derived values =======================*/

  const wordCount = useMemo(
    () =>
      content
        .trim()
        .split(/\s+/)
        .filter(Boolean).length,
    [content]
  );

  const readingTime = Math.max(
    1,
    Math.ceil(wordCount / 200)
  );

  const canSubmit =
    Boolean(title.trim()) &&
    !loading;

  const themeSurfaceClass = hasCustomPostTheme(theme)
    ? `post-theme-surface ${getPostThemeClass(theme)}`
    : "";

  const uploadKey = (kind, id) => `${kind}-${id}`;
  const uploadKeys = [
    ...(cover ? [uploadKey("cover", cover.id)] : []),
    ...images.map((image) => uploadKey("image", image.id)),
    ...videos.map((video) => uploadKey("video", video.id)),
  ];
  const uploadingCount = uploadKeys.filter(
    (key) => uploads[key] && !uploads[key].done
  ).length;
  const uploadPercent = uploadKeys.length
    ? Math.round(
        (uploadKeys.reduce(
          (sum, key) => sum + (uploads[key]?.progress ?? 0),
          0
        ) /
          uploadKeys.length) *
          100
      )
    : 0;

  const selectEditorTab = (nextTab) => {
    if (nextTab !== "markdown") {
      markdownEditorRef.current = null;
      setMarkdownEditorReady(false);
    }
    setTab(nextTab);
  };

  /* =============== Draft autosave ================ */

  useEffect(() => {
    if (pendingDraft) return undefined;
    if (!title.trim() && !content.trim() && tags.length === 0) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          draftKey,
          JSON.stringify({
            title,
            content,
            theme,
            tags,
            status,
            savedAt: Date.now(),
          })
        );
        setDraftSavedAt(Date.now());
      } catch {
        /* ignore quota errors */
      }
    }, 600);

    return () => window.clearTimeout(timer);
  }, [draftKey, pendingDraft, title, content, theme, tags, status]);

  const restoreDraft = () => {
    if (!pendingDraft) return;
    setTitle(pendingDraft.title || "");
    setContent(pendingDraft.content || "");
    setTheme(pendingDraft.theme || DEFAULT_POST_THEME);
    setTags(Array.isArray(pendingDraft.tags) ? pendingDraft.tags : []);
    if (pendingDraft.status === "draft" || pendingDraft.status === "published") {
      setStatus(pendingDraft.status);
    }
    setDraftSavedAt(pendingDraft.savedAt || Date.now());
    setPendingDraft(null);
  };

  const discardDraft = () => {
    clearSavedDraft(draftKey);
    setPendingDraft(null);
    setDraftSavedAt(null);
  };

  /* =============== Cover & media selection ================ */

  const onCoverPick = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file for your cover photo.");
      return;
    }
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      setError("Cover photo must be under 10 MB.");
      return;
    }
    setError("");
    if (cover?.previewUrl) {
      URL.revokeObjectURL(cover.previewUrl);
      previewUrlsRef.current.delete(cover.previewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    previewUrlsRef.current.add(previewUrl);
    imageIdRef.current += 1;
    setCover({
      id: imageIdRef.current,
      file,
      previewUrl,
      cropPosition: null,
      sourceImageId: null,
    });
  };

  const removeCover = () => {
    if (cover?.previewUrl) {
      URL.revokeObjectURL(cover.previewUrl);
      previewUrlsRef.current.delete(cover.previewUrl);
    }
    setCover(null);
    setIsCoverCropOpen(false);
    if (coverInputRef.current) coverInputRef.current.value = "";
  };

  const setImageAsCover = (image) => {
    if (!image) return;
    if (cover?.previewUrl) {
      URL.revokeObjectURL(cover.previewUrl);
      previewUrlsRef.current.delete(cover.previewUrl);
    }
    const previewUrl = URL.createObjectURL(image.file);
    previewUrlsRef.current.add(previewUrl);
    imageIdRef.current += 1;
    setCover({
      id: imageIdRef.current,
      file: image.file,
      previewUrl,
      cropPosition: image.cropPosition,
      sourceImageId: image.id,
    });
  };

  const moveImage = (index, direction) => {
    const target = index + direction;
    setImages((current) => {
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const onMediaPick = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const imageFiles = files.filter((file) => file.type.startsWith("image/"));
    const videoFiles = files.filter((file) => file.type.startsWith("video/"));
    if (imageFiles.length + videoFiles.length !== files.length) {
      setError("Please choose image or video files only.");
      return;
    }
    if (imageFiles.some((file) => file.size > MAX_IMAGE_FILE_BYTES)) {
      setError("Each image must be under 10 MB.");
      return;
    }
    if (videoFiles.some((file) => file.size > MAX_VIDEO_FILE_BYTES)) {
      setError("Each video must be under 100 MB.");
      return;
    }
    if (images.length + imageFiles.length > MAX_POST_IMAGES) {
      setError(`You can add up to ${MAX_POST_IMAGES} photos per post.`);
      return;
    }
    if (videos.length + videoFiles.length > MAX_POST_VIDEOS) {
      setError(`You can add up to ${MAX_POST_VIDEOS} videos per post.`);
      return;
    }

    setError("");

    if (imageFiles.length > 0) {
      const newImages = imageFiles.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        previewUrlsRef.current.add(previewUrl);
        imageIdRef.current += 1;
        return {
          id: imageIdRef.current,
          file,
          previewUrl,
          cropPosition: null,
        };
      });
      setImages((current) => [...current, ...newImages]);
    }

    if (videoFiles.length > 0) {
      const newVideos = videoFiles.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        previewUrlsRef.current.add(previewUrl);
        videoIdRef.current += 1;
        return { id: videoIdRef.current, file, previewUrl };
      });
      setVideos((current) => [...current, ...newVideos]);
    }
  };

  const handlePasteMedia = (event) => {
    const items = Array.from(event.clipboardData?.items || []);
    const pastedFiles = items
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (pastedFiles.length > 0) {
      event.preventDefault();
      onMediaPick(pastedFiles);
    }
  };

  const removeImage = (imageId) => {
    const image = images.find((item) => item.id === imageId);
    if (image) {
      URL.revokeObjectURL(image.previewUrl);
      previewUrlsRef.current.delete(image.previewUrl);
    }
    setImages((current) => current.filter((item) => item.id !== imageId));
  };

  const removeVideo = (videoId) => {
    const video = videos.find((item) => item.id === videoId);
    if (video) {
      URL.revokeObjectURL(video.previewUrl);
      previewUrlsRef.current.delete(video.previewUrl);
    }
    setVideos((current) => current.filter((item) => item.id !== videoId));
  };

  const uploadItem = async (kind, item, startUpload) => {
    const key = uploadKey(kind, item.id);
    const cacheKey = `${key}-${item.cropPosition ? JSON.stringify(item.cropPosition) : ""}`;
    const cached = uploadCacheRef.current.get(cacheKey);

    if (cached) {
      setUploads((current) => ({
        ...current,
        [key]: { progress: 1, done: true },
      }));
      return cached;
    }

    const setProgress = (progress) =>
      setUploads((current) => ({
        ...current,
        [key]: { ...current[key], progress },
      }));

    setUploads((current) => ({
      ...current,
      [key]: { progress: 0, done: false },
    }));

    const task = startUpload(setProgress)
      .then((url) => {
        setUploads((current) => ({
          ...current,
          [key]: { progress: 1, done: true },
        }));
        return url;
      })
      .catch((error) => {
        uploadCacheRef.current.delete(cacheKey);
        setUploads((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
        throw error;
      });

    uploadCacheRef.current.set(cacheKey, task);
    return task;
  };

  const uploadCover = () =>
    cover
      ? uploadItem("cover", cover, (onProgress) =>
          uploadPostCover(cover.file, token, cover.cropPosition, {
            onProgress,
          })
        )
      : Promise.resolve(null);

  const uploadImages = () =>
    Promise.all(
      images.map((image) =>
        uploadItem("image", image, (onProgress) =>
          uploadPostImage(image.file, token, image.cropPosition, {
            onProgress,
          })
        )
      )
    );

  const uploadVideos = () =>
    Promise.all(
      videos.map((video) =>
        uploadItem("video", video, (onProgress) =>
          uploadPostVideo(video.file, token, { onProgress })
        )
      )
    );

  /* =======================Submit post ============================== */

  const submitWithStatus = (nextStatus) => {
    submitStatusRef.current = nextStatus;
    setStatus(nextStatus);
    formRef.current?.requestSubmit();
  };

  const submit = async (event) => {
    event?.preventDefault();

    if (!canSubmit) return;

    if (!token) {
      nav("/signin");
      return;
    }

    const targetStatus = submitStatusRef.current || status;
    submitStatusRef.current = targetStatus;

    setError("");
    setLoading(true);
    setUploads({});

    try {
      const [coverUrl, imageUrls, videoUrls] = await Promise.all([
        uploadCover(),
        uploadImages(),
        uploadVideos(),
      ]);

      // 2. Create post.
      // Backend generates the unique SEO slug.
      const response = await postApi.createPost(
        {
          title: title.trim(),
          content: content.trim(),
          ...(coverUrl ? { coverUrl } : {}),
          theme,
          status: targetStatus,
          tags,
          taggedUserIds: taggedUsers.map((person) => person.id),
          ...(imageUrls.length > 0 ? { imageUrls } : {}),
          ...(videoUrls.length > 0 ? { videoUrls } : {}),
        },
        token
      );

      // API response:
      // { success: true, data: { id, title, slug, ... } }
      const createdPost = response?.data ?? response;

      if (!createdPost?.id) {
        throw new Error(
          "Post was created, but the server returned invalid post data."
        );
      }

      clearSavedDraft(draftKey);
      // Drop the cached feed so the new story is loaded on the next feed visit.
      invalidateFeedCache();

      // 3. Refresh account information.
      try {
        await refreshAccount();
      } catch (refreshError) {
        logger.error("Account refresh failed:", refreshError);
      }

      // 4. Published posts open directly using their slug.
      if (targetStatus === "published") {
        if (!createdPost.slug) {
          logger.error(
            "The backend did not return the generated post slug:",
            createdPost
          );

          // Avoid navigating to an invalid public URL.
          nav("/dashboard", { replace: true });
          return;
        }

        const publicUrl = getPostUrl(
          createdPost,
          account?.username
        );

        // New URL:
        // /username/post-title-unique-suffix
        nav(publicUrl, { replace: true });

        return;
      }

      // 5. Drafts remain in the dashboard.
      nav("/dashboard", { replace: true });

    } catch (err) {
      logger.error("Post creation failed:", err);

      setError(
        err?.message ||
        "Something went wrong while creating your post."
      );

    } finally {
      setLoading(false);
    }
  };

  /* =============== Unsaved changes guard ============================= */

  useEffect(() => {
    if (
      !title.trim() &&
      !content.trim() &&
      theme === DEFAULT_POST_THEME &&
      tags.length === 0 &&
      taggedUsers.length === 0 &&
      !cover &&
      images.length === 0 &&
      videos.length === 0
    ) {
      return undefined;
    }

    const handler = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handler);

    return () => {
      window.removeEventListener("beforeunload", handler);
    };
  }, [title, content, theme, tags.length, taggedUsers.length, cover, images.length, videos.length]);

  /* ===================Ctrl + Enter / Cmd + Enter ====================== */

  useEffect(() => {
    const handler = (event) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key === "Enter"
      ) {
        event.preventDefault();

        if (canSubmit) {
          formRef.current?.requestSubmit();
        }
      }
    };

    window.addEventListener("keydown", handler);

    return () => {
      window.removeEventListener("keydown", handler);
    };
  }, [canSubmit]);

  /* ========================= Render ============================== */

  return (
    <>
      {/* =================HEADER ========================== */}

      <Header>
        <span className="editor-hint">
          ⌘ / Ctrl + Enter to{" "}
          {status === "published" ? "publish" : "save"}
        </span>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => nav("/dashboard")}
          disabled={loading}
        >
          Cancel
        </button>
      </Header>

      {/* ======================================================
          EDITOR
      ====================================================== */}

      <main className="container editor-container editor-page">

        {/* Heading */}
        <div className="editor-page-heading">
          <span className="editor-eyebrow">
            YOUR CREATIVE SPACE
          </span>

          <h1>Craft your next story.</h1>

          <p>
            Put your thoughts into words and share them
            with the anyBlog community.
          </p>
        </div>

        {/* ==================================================
            POST FORM
        ================================================== */}

        <form
          ref={formRef}
          onSubmit={submit}
          className="editor-card"
        >

          {/* Error */}
          {error && (
            <div
              className="alert alert-error"
              role="alert"
            >
              {error}
            </div>
          )}

          {/* Local draft restore banner */}
          {pendingDraft && (
            <div className="editor-draft-banner" role="status">
              <div className="editor-draft-copy">
                <strong>Unsaved draft found</strong>
                <span>
                  {pendingDraft.title
                    ? `“${pendingDraft.title.slice(0, 60)}”`
                    : "Restore your previous writing session?"}
                </span>
              </div>
              <div className="editor-draft-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={restoreDraft}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Restore
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={discardDraft}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Discard
                </button>
              </div>
            </div>
          )}

          {/* ==================================================
              COVER IMAGE (Dedicated hero cover)
          ================================================== */}

          <input
            id="post-cover-upload"
            ref={coverInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              onCoverPick(event.target.files?.[0]);
              event.target.value = "";
            }}
          />

          <div
            className={`editor-hero-cover${isDraggingCover ? " is-dragging" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDraggingCover(true);
            }}
            onDragLeave={() => setIsDraggingCover(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDraggingCover(false);
              onCoverPick(event.dataTransfer.files?.[0]);
            }}
          >
            {cover ? (
              <div className="editor-hero-cover-preview">
                <img
                  src={cover.previewUrl}
                  alt="Post cover preview"
                  draggable={false}
                  style={{
                    objectFit: "cover",
                    objectPosition: `${cover.cropPosition?.x ?? 50}% ${
                      cover.cropPosition?.y ?? 50
                    }%`,
                    ...getCropTransformStyle({
                      zoom: cover.cropPosition?.zoom ?? 1,
                      rotation: cover.cropPosition?.rotation ?? 0,
                      aspectRatio: POST_IMAGE_ASPECT_RATIO,
                      origin: `${cover.cropPosition?.x ?? 50}% ${
                        cover.cropPosition?.y ?? 50
                      }%`,
                    }),
                  }}
                />
                {uploads[uploadKey("cover", cover.id)] &&
                  !uploads[uploadKey("cover", cover.id)].done && (
                    <UploadProgressOverlay
                      progress={uploads[uploadKey("cover", cover.id)].progress}
                      label="Uploading cover photo"
                    />
                  )}
                <div className="editor-hero-cover-bar">
                  <span className="editor-cover-badge">Cover photo</span>
                  <div className="editor-hero-cover-btns">
                    <button
                      type="button"
                      className="editor-cover-adjust"
                      onClick={() => setIsCoverCropOpen(true)}
                      disabled={
                        loading ||
                        ["image/gif", "image/svg+xml"].includes(
                          cover.file.type.toLowerCase()
                        )
                      }
                    >
                      Adjust crop
                    </button>
                    <button
                      type="button"
                      className="editor-cover-adjust"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={loading}
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      className="editor-cover-remove"
                      onClick={removeCover}
                      disabled={loading}
                    >
                      ✕ Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="editor-hero-cover-drop"
                onClick={() => coverInputRef.current?.click()}
                disabled={loading}
              >
                <ImagePlus size={18} aria-hidden="true" />
                <span>Add a cover photo</span>
                <small>Optional · drag &amp; drop or click · 16:9 recommended</small>
              </button>
            )}
          </div>

          {/* ==================================================
              GALLERY MEDIA (Additional photos & videos)
          ================================================== */}

          {/* Keep the input mounted so more media can be added later. */}
          <input
            id="media-upload"
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(event) => {
              onMediaPick(event.target.files);
              event.target.value = "";
            }}
          />

          {images.length > 0 || videos.length > 0 ? (
            <div
              className={`editor-media-grid${isDraggingMedia ? " is-dragging" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDraggingMedia(true);
              }}
              onDragLeave={() => setIsDraggingMedia(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDraggingMedia(false);
                onMediaPick(event.dataTransfer.files);
              }}
            >
              {images.map((image, index) => {
                const upload = uploads[uploadKey("image", image.id)];
                const isCover = cover?.sourceImageId === image.id;

                return (
                  <div className="editor-media-preview" key={image.id}>
                    <img
                      src={image.previewUrl}
                      alt={`Selected image ${index + 1}`}
                      draggable={false}
                      style={{
                        objectFit: hasCropAdjustment(image.cropPosition)
                          ? "cover"
                          : "contain",
                        objectPosition: `${
                          image.cropPosition?.x ?? 50
                        }% ${image.cropPosition?.y ?? 50}%`,
                        ...getCropTransformStyle({
                          zoom: image.cropPosition?.zoom ?? 1,
                          rotation: image.cropPosition?.rotation ?? 0,
                          aspectRatio: POST_IMAGE_ASPECT_RATIO,
                          origin: `${image.cropPosition?.x ?? 50}% ${
                            image.cropPosition?.y ?? 50
                          }%`,
                        }),
                      }}
                    />

                    {upload && !upload.done && (
                      <UploadProgressOverlay
                        progress={upload.progress}
                        label={`Uploading image ${index + 1}`}
                      />
                    )}

                    <button
                      type="button"
                      className="editor-cover-adjust"
                      onClick={() => setEditingImageId(image.id)}
                      disabled={
                        loading ||
                        ["image/gif", "image/svg+xml"].includes(
                          image.file.type.toLowerCase()
                        )
                      }
                      title={
                        ["image/gif", "image/svg+xml"].includes(
                          image.file.type.toLowerCase()
                        )
                          ? "Animated GIF and SVG images cannot be cropped"
                          : undefined
                      }
                      aria-label={`Adjust crop for image ${index + 1}`}
                    >
                      Adjust
                    </button>
                    <button
                      type="button"
                      className="editor-cover-remove"
                      onClick={() => removeImage(image.id)}
                      disabled={loading}
                      aria-label={`Remove image ${index + 1}`}
                    >
                      ✕
                    </button>
                    <div className="editor-media-tools">
                      {!isCover && (
                        <button
                          type="button"
                          className="editor-media-tool-btn"
                          onClick={() => setImageAsCover(image)}
                          disabled={loading}
                        >
                          Set cover
                        </button>
                      )}
                      {isCover && (
                        <span className="editor-media-cover-chip">Cover</span>
                      )}
                      <div className="editor-media-reorder">
                        <button
                          type="button"
                          className="editor-media-tool-btn"
                          onClick={() => moveImage(index, -1)}
                          disabled={loading || index === 0}
                          aria-label={`Move image ${index + 1} left`}
                        >
                          <ArrowLeft size={12} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="editor-media-tool-btn"
                          onClick={() => moveImage(index, 1)}
                          disabled={loading || index === images.length - 1}
                          aria-label={`Move image ${index + 1} right`}
                        >
                          <ArrowRight size={12} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {videos.map((video, index) => {
                const upload = uploads[uploadKey("video", video.id)];

                return (
                  <div
                    className="editor-media-preview is-video"
                    key={video.id}
                  >
                    <video
                      src={video.previewUrl}
                      controls
                      preload="metadata"
                      playsInline
                      aria-label={`Selected video ${index + 1}`}
                    />
                    {upload && !upload.done && (
                      <UploadProgressOverlay
                        progress={upload.progress}
                        label={`Uploading video ${index + 1}`}
                      />
                    )}
                    <button
                      type="button"
                      className="editor-cover-remove"
                      onClick={() => removeVideo(video.id)}
                      disabled={loading}
                      aria-label={`Remove video ${index + 1}`}
                    >
                      ✕ Remove
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                className="editor-media-add"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
              >
                + Add media
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={`editor-cover-drop${isDraggingMedia ? " is-dragging" : ""}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDraggingMedia(true);
              }}
              onDragLeave={() => setIsDraggingMedia(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDraggingMedia(false);
                onMediaPick(event.dataTransfer.files);
              }}
              disabled={loading}
            >
              <span className="editor-cover-icon">
                🖼️
              </span>

              <span className="editor-cover-label">
                Add photos &amp; videos
              </span>

              <span className="editor-cover-hint">
                Optional · drag &amp; drop, paste images, or click · up to {MAX_POST_IMAGES} photos &amp; {MAX_POST_VIDEOS} videos
              </span>
            </button>
          )}

          {/* ==================================================
              POST TITLE
          ================================================== */}

          <div className="editor-title-wrap">

            <input
              className="editor-title-input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Give your story a compelling title…"
              maxLength={200}
              required
              disabled={loading}
            />

            <div className="editor-title-count">
              {title.length} / 200
            </div>

          </div>

          {/* ==================================================
              TAGS
          ================================================== */}

          <div className="editor-tags">
            <label className="editor-tags-label" htmlFor="post-tags">
              Tags
            </label>

            <TagInput
              id="post-tags"
              tags={tags}
              onChange={setTags}
              disabled={loading}
            />
          </div>

          {/* ==================================================
              TAG PEOPLE
          ================================================== */}

          <div className="editor-tags">
            <label className="editor-tags-label" htmlFor="post-people">
              Tag people
            </label>

            <PeopleTagInput
              id="post-people"
              account={account}
              token={token}
              selected={taggedUsers}
              onChange={setTaggedUsers}
              disabled={loading}
            />
          </div>

          {/* ==================================================
              POST BACKGROUND THEME
          ================================================== */}

          <PostThemePicker
            value={theme}
            onChange={setTheme}
            disabled={loading}
            idPrefix="write-post-theme"
          />

          {/* ==================================================
              WRITE / MARKDOWN / PREVIEW TABS
          ================================================== */}

          <div
            className="editor-tabs"
            role="tablist"
            aria-label="Editor view"
          >

            <button
              type="button"
              role="tab"
              aria-selected={tab === "write"}
              className={`editor-tab ${
                tab === "write" ? "active" : ""
              }`}
              onClick={() => selectEditorTab("write")}
              disabled={loading}
            >
              <span aria-hidden="true">✎</span>
              Write
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === "markdown"}
              className={`editor-tab ${
                tab === "markdown" ? "active" : ""
              }`}
              onClick={() => selectEditorTab("markdown")}
              disabled={loading}
            >
              Markdown
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === "split"}
              className={`editor-tab editor-tab-split ${
                tab === "split" ? "active" : ""
              }`}
              onClick={() => selectEditorTab("split")}
              disabled={loading}
            >
              <Columns2 size={14} aria-hidden="true" />
              Split
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === "preview"}
              className={`editor-tab ${
                tab === "preview" ? "active" : ""
              }`}
              onClick={() => selectEditorTab("preview")}
              disabled={loading}
            >
              <span aria-hidden="true">◉</span>
              Preview
            </button>

          </div>

          {/* ==================================================
              CONTENT EDITOR
          ================================================== */}

          {tab === "write" ? (
            <textarea
              className={`editor-content-input ${themeSurfaceClass}`.trim()}
              ref={contentTextareaRef}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              onPaste={handlePasteMedia}
              placeholder={
                "Tell your story…\n\nStart with an idea, a question, or a moment worth sharing.\n\n(Tip: Paste an image from your clipboard or switch to Split for live preview.)"
              }
              rows={16}
              disabled={loading}
            />
          ) : tab === "split" ? (
            <div className="editor-split">
              <textarea
                className={`editor-content-input ${themeSurfaceClass}`.trim()}
                ref={contentTextareaRef}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                onPaste={handlePasteMedia}
                placeholder="Write Markdown on the left, see it rendered live on the right…"
                rows={16}
                disabled={loading}
              />
              <div className={`editor-preview ${themeSurfaceClass}`.trim()}>
                {title && <h1 className="editor-preview-title">{title}</h1>}
                {content ? (
                  <MarkdownContent
                    content={content}
                    className="editor-preview-body"
                  />
                ) : (
                  <p className="muted">Live preview appears here as you type.</p>
                )}
              </div>
            </div>
          ) : tab === "markdown" ? (
            <div className="editor-markdown">
              <MarkdownToolbar
                content={content}
                editorViewRef={markdownEditorRef}
                onChange={setContent}
                disabled={loading}
                ready={markdownEditorReady}
              />
              <Suspense
                fallback={
                  <PageLoader
                    label="Loading Markdown editor…"
                    className="page-loader-editor"
                  />
                }
              >
                <MarkdownSourceEditor
                  content={content}
                  onChange={setContent}
                  onCreateEditor={(view) => {
                    markdownEditorRef.current = view;
                    setMarkdownEditorReady(true);
                  }}
                  placeholder={
                    "# A heading\n\nWrite Markdown here. Use the toolbar to format your post."
                  }
                  disabled={loading}
                />
              </Suspense>
            </div>
          ) : (
            <div className={`editor-preview ${themeSurfaceClass}`.trim()}>

              {title && (
                <h1 className="editor-preview-title">
                  {title}
                </h1>
              )}

              {content ? (
                <MarkdownContent
                  content={content}
                  className="editor-preview-body"
                />
              ) : (
                <p className="muted">
                  Nothing to preview yet — start writing!
                </p>
              )}

            </div>
          )}

          {/* ==================================================
              FOOTER
          ================================================== */}

          <div className="editor-footer">

            {/* Word count */}
            <div
              className="editor-stats"
              aria-live="polite"
            >
              <span>{wordCount} words</span>

              <span className="editor-stat-sep">
                •
              </span>

              <span>{readingTime} min read</span>

              {draftSavedAt && (
                <>
                  <span className="editor-stat-sep">•</span>
                  <span className="editor-autosave">Draft saved locally</span>
                </>
              )}
            </div>

            {/* Controls */}
            <div className="editor-controls">

              <button
                type="button"
                className="btn btn-ghost editor-submit"
                onClick={() => submitWithStatus("draft")}
                disabled={!canSubmit}
              >
                {loading && status === "draft"
                  ? uploadingCount > 0
                    ? `Uploading ${uploadPercent}%`
                    : "Saving…"
                  : "Save Draft"}
              </button>

              <button
                type="button"
                className="btn btn-primary editor-submit"
                onClick={() => submitWithStatus("published")}
                disabled={!canSubmit}
              >
                {loading && status === "published"
                  ? uploadingCount > 0
                    ? `Uploading ${uploadPercent}%`
                    : "Publishing…"
                  : "Publish Post"}
              </button>

            </div>
          </div>

        </form>
      </main>
      {editingImage && (
        <Suspense fallback={null}>
          <ImageCropper
            key={editingImage.id}
            src={editingImage.previewUrl}
            title={`Crop image ${images.findIndex(
              (image) => image.id === editingImage.id
            ) + 1}`}
            aspectRatio={POST_IMAGE_ASPECT_RATIO}
            initialPosition={editingImage.cropPosition}
            onSave={(cropPosition) => {
              setImages((current) =>
                current.map((image) =>
                  image.id === editingImage.id
                    ? { ...image, cropPosition }
                    : image
                )
              );
              setEditingImageId(null);
            }}
            onCancel={() => setEditingImageId(null)}
          />
        </Suspense>
      )}
      {cover && isCoverCropOpen && (
        <Suspense fallback={null}>
          <ImageCropper
            key={`cover-${cover.id}`}
            src={cover.previewUrl}
            title="Crop cover photo"
            aspectRatio={POST_IMAGE_ASPECT_RATIO}
            initialPosition={cover.cropPosition}
            onSave={(cropPosition) => {
              setCover((current) =>
                current ? { ...current, cropPosition } : current
              );
              setIsCoverCropOpen(false);
            }}
            onCancel={() => setIsCoverCropOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}