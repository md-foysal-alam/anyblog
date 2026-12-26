import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { ImagePlus, Send, X } from "lucide-react";

import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import MarkdownToolbar from "../../../Components/MarkdownToolbar.jsx";
import PageLoader from "../../../Components/PageLoader.jsx";
import PeopleTagInput from "../../../Components/PeopleTagInput.jsx";
import PostThemePicker from "../../../Components/PostThemePicker.jsx";
import TagInput from "../../../Components/TagInput.jsx";
import UploadProgressOverlay from "../../../Components/UploadProgressOverlay.jsx";
import { groupsApi } from "../../../api/groups.js";
import {
  MAX_POST_IMAGES,
  MAX_POST_VIDEOS,
  POST_IMAGE_ASPECT_RATIO,
  getCropTransformStyle,
  hasCropAdjustment,
  uploadPostImage,
  uploadPostVideo,
} from "../../../api/media.js";
import { getAvatarUrl } from "../../../utils/avatar.js";
import {
  DEFAULT_POST_THEME,
  getPostThemeClass,
  hasCustomPostTheme,
} from "../../../postThemes.js";
import { logger } from "../../../utils/logger.js";

const MarkdownSourceEditor = lazy(() =>
  import("../../../Components/MarkdownSourceEditor.jsx")
);
const ImageCropper = lazy(() => import("../../../Components/ImageCropper.jsx"));

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const MAX_TITLE_LENGTH = 200;
const MAX_CONTENT_LENGTH = 100000;

const isCropDisabled = (file) =>
  ["image/gif", "image/svg+xml"].includes(
    String(file?.type ?? "").toLowerCase()
  );

const getInitialMedia = (post) => {
  const media = Array.isArray(post?.media)
    ? post.media.filter((item) => item?.url)
    : [];
  if (media.length > 0) return media;
  const legacy = [];
  if (post?.videoUrl) legacy.push({ type: "video", url: post.videoUrl });
  if (post?.imageUrl) legacy.push({ type: "image", url: post.imageUrl });
  return legacy;
};

export default function GroupPostComposer({
  group,
  account,
  token,
  onCreated,
  editingPost = null,
  onUpdated,
  onCancel,
}) {
  const formId = useId();
  const isEditing = Boolean(editingPost?.id);
  const [title, setTitle] = useState(() => editingPost?.title || "");
  const [content, setContent] = useState(() => editingPost?.content || "");
  const [theme, setTheme] = useState(
    () => editingPost?.theme || DEFAULT_POST_THEME
  );
  const [tags, setTags] = useState(() =>
    Array.isArray(editingPost?.tags) ? editingPost.tags : []
  );
  const [taggedUsers, setTaggedUsers] = useState(() =>
    Array.isArray(editingPost?.taggedUsers) ? editingPost.taggedUsers : []
  );

  const [images, setImages] = useState(() =>
    getInitialMedia(editingPost)
      .filter((item) => item.type === "image")
      .map((item, index) => ({
        id: `existing-image-${index}`,
        file: null,
        url: item.url,
        previewUrl: item.url,
        existing: true,
        cropPosition: null,
      }))
  );
  const [videos, setVideos] = useState(() =>
    getInitialMedia(editingPost)
      .filter((item) => item.type === "video")
      .map((item, index) => ({
        id: `existing-video-${index}`,
        file: null,
        url: item.url,
        previewUrl: item.url,
        existing: true,
      }))
  );
  const [editingImageId, setEditingImageId] = useState(null);
  const [uploads, setUploads] = useState({});

  const [tab, setTab] = useState("write");
  const [markdownEditorReady, setMarkdownEditorReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);

  const fileInputRef = useRef(null);
  const markdownEditorRef = useRef(null);
  const previewUrlsRef = useRef(new Set());
  const uploadCacheRef = useRef(new Map());
  const imageIdRef = useRef(0);
  const videoIdRef = useRef(0);

  const editingImage = images.find((image) => image.id === editingImageId);

  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    return () => {
      previewUrls.forEach((url) => URL.revokeObjectURL(url));
      previewUrls.clear();
    };
  }, []);

  const hasBody = Boolean(
    content.trim() || title.trim() || images.length > 0 || videos.length > 0
  );

  const wordCount = useMemo(
    () =>
      content
        .trim()
        .split(/\s+/)
        .filter(Boolean).length,
    [content]
  );
  const readingTime = Math.max(1, Math.ceil(wordCount / 200));

  const composerName = (account?.displayName || account?.username || "")
    .trim()
    .split(/\s+/)[0];
  const composerPlaceholder = composerName
    ? `What's on your mind, ${composerName}?`
    : "What's on your mind?";

  const themeSurfaceClass = hasCustomPostTheme(theme)
    ? `post-theme-surface ${getPostThemeClass(theme)}`
    : "";

  const uploadKey = (kind, id) => `${kind}-${id}`;
  const uploadKeys = [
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

  const onMediaPick = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const imageFiles = files.filter((file) => file.type.startsWith("image/"));
    const videoFiles = files.filter((file) => file.type.startsWith("video/"));
    if (imageFiles.length + videoFiles.length !== files.length) {
      setError("Please choose image or video files only.");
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
    if (imageFiles.some((file) => file.size > MAX_IMAGE_BYTES)) {
      setError("Post images must be under 8 MB.");
      return;
    }
    if (videoFiles.some((file) => file.size > MAX_VIDEO_BYTES)) {
      setError("Post videos must be under 200 MB.");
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

  const removeImage = (imageId) => {
    const image = images.find((item) => item.id === imageId);
    if (image && !image.existing) {
      URL.revokeObjectURL(image.previewUrl);
      previewUrlsRef.current.delete(image.previewUrl);
    }
    setImages((current) => current.filter((item) => item.id !== imageId));
  };

  const removeVideo = (videoId) => {
    const video = videos.find((item) => item.id === videoId);
    if (video && !video.existing) {
      URL.revokeObjectURL(video.previewUrl);
      previewUrlsRef.current.delete(video.previewUrl);
    }
    setVideos((current) => current.filter((item) => item.id !== videoId));
  };

  const uploadItem = async (kind, item, startUpload) => {
    const key = uploadKey(kind, item.id);
    const cacheKey = `${key}-${
      item.cropPosition ? JSON.stringify(item.cropPosition) : ""
    }`;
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
      .catch((err) => {
        uploadCacheRef.current.delete(cacheKey);
        setUploads((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
        throw err;
      });

    uploadCacheRef.current.set(cacheKey, task);
    return task;
  };

  const uploadImages = () =>
    Promise.all(
      images.map((image) =>
        image.existing
          ? Promise.resolve(image.url)
          : uploadItem("image", image, (onProgress) =>
              uploadPostImage(image.file, token, image.cropPosition, {
                onProgress,
              })
            )
      )
    );

  const uploadVideos = () =>
    Promise.all(
      videos.map((video) =>
        video.existing
          ? Promise.resolve(video.url)
          : uploadItem("video", video, (onProgress) =>
              uploadPostVideo(video.file, token, { onProgress })
            )
      )
    );

  const resetComposer = () => {
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    uploadCacheRef.current.clear();
    setTitle("");
    setContent("");
    setTheme(DEFAULT_POST_THEME);
    setTags([]);
    setTaggedUsers([]);
    setImages([]);
    setVideos([]);
    setUploads({});
    setEditingImageId(null);
    setTab("write");
    setMarkdownEditorReady(false);
    markdownEditorRef.current = null;
  };

  const submit = async (event) => {
    event?.preventDefault();
    if (loading || !hasBody) return;
    if (!token) {
      setError("You need to sign in to post.");
      return;
    }

    setError("");
    setLoading(true);
    setUploads({});

    try {
      const [imageUrls, videoUrls] = await Promise.all([
        uploadImages(),
        uploadVideos(),
      ]);

      const payload = {
        title: title.trim(),
        content: content.trim(),
        theme,
        tags,
        taggedUserIds: taggedUsers.map((person) => person.id),
        imageUrls,
        videoUrls,
      };
      if (isEditing) {
        const res = await groupsApi.updatePost(
          group.slug,
          editingPost.id,
          payload,
          token
        );
        const updated = res?.data?.post ?? res?.post;
        if (!updated?.id) {
          throw new Error("Update failed: the server returned no post.");
        }
        onUpdated?.(updated);
      } else {
        const res = await groupsApi.createPost(group.slug, payload, token);
        const created = res?.data?.post ?? res?.post;
        if (!created?.id) {
          throw new Error("Post was created, but the server returned no post.");
        }
        resetComposer();
        onCreated?.(created);
      }
    } catch (err) {
      logger.error(
        isEditing
          ? "Group post update failed:"
          : "Group post creation failed:",
        err
      );
      setError(
        err?.message ||
          (isEditing
            ? "Couldn't save your changes."
            : "Couldn't publish your post.")
      );
    } finally {
      setLoading(false);
    }
  };

  const submitDisabled =
    loading || !hasBody || taggedUsers.length > 10;

  return (
    <form className="group-composer group-composer-rich" onSubmit={submit}>
      <header className="group-composer-head">
        <img
          src={getAvatarUrl(account, 128)}
          alt=""
          className="group-avatar group-composer-avatar"
          loading="lazy"
          decoding="async"
        />
        <div className="group-composer-ident">
          <strong>
            {account?.displayName ||
              account?.username ||
              (isEditing ? "Edit post" : "Create post")}
          </strong>
          <span className="group-composer-sub">
            {isEditing ? "Edit post" : "Create post"}
            {group?.name ? ` · ${group.name}` : ""}
          </span>
        </div>
      </header>

      <div className="group-composer-main">
        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}

        <input
          id={`${formId}-media`}
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          disabled={loading}
          onChange={(event) => {
            onMediaPick(event.target.files);
            event.target.value = "";
          }}
        />

        <input
          className="group-composer-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Add a title (optional)…"
          maxLength={MAX_TITLE_LENGTH}
          disabled={loading}
          aria-label="Post title"
        />

        {/* Editor tabs + content (Facebook-style "What's on your mind?") */}
        <div
          className="group-composer-tabs"
          role="tablist"
          aria-label="Post editor view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "write"}
            className={`group-composer-tab ${tab === "write" ? "active" : ""}`}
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
            className={`group-composer-tab ${tab === "markdown" ? "active" : ""}`}
            onClick={() => selectEditorTab("markdown")}
            disabled={loading}
          >
            Markdown
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "preview"}
            className={`group-composer-tab ${tab === "preview" ? "active" : ""}`}
            onClick={() => selectEditorTab("preview")}
            disabled={loading}
          >
            <span aria-hidden="true">◉</span>
            Preview
          </button>
        </div>

        {tab === "write" ? (
          <textarea
            className={`group-composer-content ${themeSurfaceClass}`.trim()}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={composerPlaceholder}
            aria-label="Write a group post"
            rows={6}
            maxLength={MAX_CONTENT_LENGTH}
            disabled={loading}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                submit(event);
              }
            }}
          />
        ) : tab === "markdown" ? (
          <div className="group-composer-markdown">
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
                placeholder={"# A heading\n\nWrite Markdown here. Use the toolbar to format your post."}
                disabled={loading}
              />
            </Suspense>
          </div>
        ) : (
          <div
            className={`group-composer-preview ${themeSurfaceClass}`.trim()}
          >
            {title && <h2 className="group-composer-preview-title">{title}</h2>}
            {content.trim() ? (
              <MarkdownContent
                content={content}
                className="group-composer-preview-body"
              />
            ) : (
              <p className="muted">Nothing to preview yet — start writing!</p>
            )}
          </div>
        )}

        {/* Add-to-post action row */}
        <div
          className={`group-composer-action-row${isDraggingMedia ? " is-dragging" : ""}`}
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
          <button
            type="button"
            className="group-composer-action-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
          >
            <ImagePlus size={18} aria-hidden="true" />
            <span>Photos &amp; videos</span>
          </button>
          <span className="group-composer-action-hint">
            Drag &amp; drop or click · up to {MAX_POST_IMAGES} photos and{" "}
            {MAX_POST_VIDEOS} videos
          </span>
        </div>

        {images.length > 0 || videos.length > 0 ? (
          <div
            className={`group-composer-media-grid${isDraggingMedia ? " is-dragging" : ""}`}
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
              const cropDisabled = image.existing || isCropDisabled(image.file);
              return (
                <div className="group-composer-media-preview" key={image.id}>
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
                    className="group-media-adjust"
                    onClick={() => setEditingImageId(image.id)}
                    disabled={loading || cropDisabled}
                    title={
                      image.existing
                        ? "Remove and re-add the image to crop it"
                        : cropDisabled
                          ? "Animated GIF and SVG images cannot be cropped"
                          : "Adjust crop"
                    }
                    aria-label={`Adjust crop for image ${index + 1}`}
                  >
                    Adjust
                  </button>
                  <button
                    type="button"
                    className="group-media-remove"
                    onClick={() => removeImage(image.id)}
                    disabled={loading}
                    aria-label={`Remove image ${index + 1}`}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              );
            })}

            {videos.map((video, index) => {
              const upload = uploads[uploadKey("video", video.id)];
              return (
                <div
                  className="group-composer-media-preview is-video"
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
                    className="group-media-remove"
                    onClick={() => removeVideo(video.id)}
                    disabled={loading}
                    aria-label={`Remove video ${index + 1}`}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              className="group-composer-media-add"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
            >
              + Add media
            </button>
          </div>
        ) : null}

        <div className="group-composer-field">
          <label className="group-composer-label" htmlFor={`${formId}-tags`}>
            Tags
          </label>
          <TagInput
            id={`${formId}-tags`}
            tags={tags}
            onChange={setTags}
            disabled={loading}
          />
        </div>

        <div className="group-composer-field">
          <label className="group-composer-label" htmlFor={`${formId}-people`}>
            Tag people
          </label>
          <PeopleTagInput
            id={`${formId}-people`}
            account={account}
            token={token}
            selected={taggedUsers}
            onChange={setTaggedUsers}
            disabled={loading}
          />
        </div>

        <PostThemePicker
          value={theme}
          onChange={setTheme}
          disabled={loading}
          idPrefix={`${formId}-theme`}
        />

        {group.requirePostApproval && group.myRole === "member" && (
          <p className="group-muted-note">
            New posts are reviewed by admins before publishing.
          </p>
        )}

        <div className="group-composer-foot">
          <div className="group-composer-tools">
            <span className="group-muted-note">
              {wordCount} words · {readingTime} min read ·{" "}
              {content.length}/{MAX_CONTENT_LENGTH}
            </span>
          </div>
          <div className="group-composer-actions">
            {onCancel && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onCancel}
                disabled={loading}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={submitDisabled}
            >
              <Send size={14} aria-hidden="true" />
              {loading
                ? uploadingCount > 0
                  ? `Uploading ${uploadPercent}%`
                  : isEditing
                    ? "Saving…"
                    : "Posting…"
                : isEditing
                  ? "Save changes"
                  : "Post"}
            </button>
          </div>
        </div>
      </div>

      {editingImage && (
        <Suspense fallback={null}>
          <ImageCropper
            key={editingImage.id}
            src={editingImage.previewUrl}
            title={`Crop image ${
              images.findIndex((image) => image.id === editingImage.id) + 1
            }`}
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
    </form>
  );
}
