import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { postApi } from "../../../api/posts.js";
import {
  MAX_POST_IMAGES,
  MAX_POST_VIDEOS,
  POST_IMAGE_ASPECT_RATIO,
  getCropTransformStyle,
  hasCropAdjustment,
  uploadPostCover,
  uploadPostImage,
  uploadPostVideo,
} from "../../../api/media.js";
import { normalizeTagList } from "../../../api/tags.js";
import {
  getImageSrcSet,
  getOptimizedImageUrl,
  getPlayableVideoUrl,
  getVideoPosterUrl,
} from "../../../api/mediaUrl.js";
import ImageCropper from "../../../Components/ImageCropper.jsx";
import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import MarkdownToolbar from "../../../Components/MarkdownToolbar.jsx";
import PeopleTagInput from "../../../Components/PeopleTagInput.jsx";
import PostThemePicker from "../../../Components/PostThemePicker.jsx";
import SmartLoader from "../../../Components/SmartLoader.jsx";
import TagInput from "../../../Components/TagInput.jsx";
import UploadProgressOverlay from "../../../Components/UploadProgressOverlay.jsx";
import ModalShell from "./ModalShell.jsx";
import "../Dashboard.css";
import { invalidateFeedCache } from "../../Feed/feedCache.js";
import {
  DEFAULT_POST_THEME,
  getPostThemeClass,
  hasCustomPostTheme,
  normalizePostTheme,
} from "../../../postThemes.js";

const MarkdownSourceEditor = lazy(() =>
  import("../../../Components/MarkdownSourceEditor.jsx")
);

const isUncroppableImageUrl = (url) =>
  /\.(gif|svg)$/i.test(String(url ?? "").split(/[?#]/)[0]);

// Pull the stored original back into the browser so it can be re-cropped.
async function fetchImageFile(url) {
  try {
    const response = await fetch(url, { mode: "cors", credentials: "omit" });
    if (!response.ok) throw new Error("Could not download the image.");
    const blob = await response.blob();
    const extension = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
    return new File([blob], `image.${extension}`, {
      type: blob.type || "image/jpeg",
    });
  } catch {
    throw new Error("Could not load the image for cropping. Try again.");
  }
}

export default function EditPostModal({ postId, token, account, onClose, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [theme, setTheme] = useState(DEFAULT_POST_THEME);
  const [contentTab, setContentTab] = useState("write");
  const [markdownEditorReady, setMarkdownEditorReady] = useState(false);
  const [status, setStatus] = useState("draft");
  const [tags, setTags] = useState([]);
  const [taggedUsers, setTaggedUsers] = useState([]);
  const [coverUrl, setCoverUrl] = useState("");
  const [newCover, setNewCover] = useState(null);
  const [coverDirty, setCoverDirty] = useState(false);
  const [existingImages, setExistingImages] = useState([]);
  const [newImages, setNewImages] = useState([]);
  const [existingVideos, setExistingVideos] = useState([]);
  const [newVideos, setNewVideos] = useState([]);
  const [editingImageTarget, setEditingImageTarget] = useState(null);
  const [imagesDirty, setImagesDirty] = useState(false);
  const [videosDirty, setVideosDirty] = useState(false);
  const [uploads, setUploads] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const fileRef = useRef(null);
  const coverFileRef = useRef(null);
  const markdownEditorRef = useRef(null);
  const previewUrlsRef = useRef(new Set());
  const uploadCacheRef = useRef(new Map());
  const imageIdRef = useRef(0);
  const videoIdRef = useRef(0);
  const editingExistingImage =
    editingImageTarget?.kind === "existing"
      ? existingImages.find((image) => image.id === editingImageTarget.id)
      : null;
  const editingNewImage =
    editingImageTarget?.kind === "new"
      ? newImages.find((image) => image.id === editingImageTarget.id)
      : null;
  const editingImage = editingNewImage || editingExistingImage;
  const editingImageIndex = editingExistingImage
    ? existingImages.findIndex((image) => image.id === editingExistingImage.id)
    : newImages.findIndex((image) => image.id === editingNewImage?.id);
  const editingImageSrc = editingExistingImage
    ? getOptimizedImageUrl(editingExistingImage.url, 1600)
    : editingNewImage?.previewUrl || "";

  const uploadKey = (kind, id) => `${kind}-${id}`;
  const themeSurfaceClass = hasCustomPostTheme(theme)
    ? `post-theme-surface ${getPostThemeClass(theme)}`
    : "";
  // Existing images only re-upload when the user actually changed their crop.
  const croppedExistingImages = imagesDirty
    ? existingImages.filter((image) => hasCropAdjustment(image.cropPosition))
    : [];
  const uploadKeys = [
    ...(coverDirty && newCover ? [uploadKey("cover", newCover.id)] : []),
    ...(imagesDirty
      ? newImages.map((image) => uploadKey("image", image.id))
      : []),
    ...croppedExistingImages.map((image) =>
      uploadKey("existing-image", image.id)
    ),
    ...(videosDirty
      ? newVideos.map((video) => uploadKey("video", video.id))
      : []),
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

  const selectContentTab = (nextTab) => {
    if (nextTab !== "markdown") {
      markdownEditorRef.current = null;
      setMarkdownEditorReady(false);
    }
    setContentTab(nextTab);
  };

  // Editing continues to use the internal database ID. Public links use slugs.
  useEffect(() => {
    let cancelled = false;

    postApi
      .getPost(postId, token)
      .then((res) => {
        if (cancelled) return;
        const p = res.data;
        setTitle(p.title ?? "");
        setContent(p.content ?? "");
        setTheme(normalizePostTheme(p.theme));
        setCoverUrl(p.coverUrl ?? "");
        setStatus(p.status ?? "draft");
        setTags(normalizeTagList(p.tags ?? p.tagList));
        setTaggedUsers(
          Array.isArray(p.taggedUsers)
            ? p.taggedUsers
                .filter((person) => person?.id)
                .map((person) => ({
                  id: person.id,
                  username: person.username,
                  displayName: person.displayName,
                  avatarUrl: person.avatarUrl
                }))
            : []
        );
        setExistingImages(
          (p.media ?? [])
            .filter((image) => image?.type === "photo" && image?.url)
            .map((image) => ({
              id: image.id,
              url: image.url,
              cropPosition: null,
            }))
        );
        setExistingVideos(
          (p.media ?? [])
            .filter((video) => video?.type === "video" && video?.url)
            .map((video) => ({ id: video.id, url: video.url }))
        );
      })
      .catch((err) => !cancelled && setLoadErr(err.message))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [postId, token]);

  // Revoke local previews when the modal unmounts.
  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    return () => {
      previewUrls.forEach((url) => URL.revokeObjectURL(url));
      previewUrls.clear();
    };
  }, []);

  // Close on Escape. While the cropper is open, Escape is left to the cropper.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !editingImageTarget && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, editingImageTarget, saving]);

  const requestClose = () => {
    if (!saving) onClose();
  };

  const handleCoverPick = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file for the cover photo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Cover photo must be under 10 MB.");
      return;
    }
    setError("");
    if (newCover?.previewUrl) {
      URL.revokeObjectURL(newCover.previewUrl);
      previewUrlsRef.current.delete(newCover.previewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    previewUrlsRef.current.add(previewUrl);
    imageIdRef.current += 1;
    setNewCover({ id: imageIdRef.current, file, previewUrl });
    setCoverDirty(true);
  };

  const handleRemoveCover = () => {
    if (newCover?.previewUrl) {
      URL.revokeObjectURL(newCover.previewUrl);
      previewUrlsRef.current.delete(newCover.previewUrl);
    }
    setNewCover(null);
    setCoverUrl("");
    setCoverDirty(true);
    if (coverFileRef.current) coverFileRef.current.value = "";
  };

  const handleMedia = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const imageFiles = files.filter((file) => file.type.startsWith("image/"));
    const videoFiles = files.filter((file) => file.type.startsWith("video/"));
    if (imageFiles.length + videoFiles.length !== files.length) {
      setError("Please choose image or video files only.");
      return;
    }
    if (
      existingImages.length + newImages.length + imageFiles.length >
      MAX_POST_IMAGES
    ) {
      setError(`You can add up to ${MAX_POST_IMAGES} photos per post.`);
      return;
    }
    if (
      existingVideos.length + newVideos.length + videoFiles.length >
      MAX_POST_VIDEOS
    ) {
      setError(`You can add up to ${MAX_POST_VIDEOS} videos per post.`);
      return;
    }

    setError("");

    if (imageFiles.length > 0) {
      setImagesDirty(true);
      const selectedImages = imageFiles.map((file) => {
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
      setNewImages((current) => [...current, ...selectedImages]);
    }

    if (videoFiles.length > 0) {
      setVideosDirty(true);
      const selectedVideos = videoFiles.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        previewUrlsRef.current.add(previewUrl);
        videoIdRef.current += 1;
        return { id: videoIdRef.current, file, previewUrl };
      });
      setNewVideos((current) => [...current, ...selectedVideos]);
    }
  };

  const handleRemoveExistingImage = (imageId) => {
    setExistingImages((current) =>
      current.filter((image) => image.id !== imageId)
    );
    setImagesDirty(true);
  };

  const handleRemoveNewImage = (imageId) => {
    const image = newImages.find((item) => item.id === imageId);
    if (image) {
      URL.revokeObjectURL(image.previewUrl);
      previewUrlsRef.current.delete(image.previewUrl);
    }
    setNewImages((current) => current.filter((image) => image.id !== imageId));
    setImagesDirty(true);
  };

  const handleRemoveExistingVideo = (videoId) => {
    setExistingVideos((current) =>
      current.filter((video) => video.id !== videoId)
    );
    setVideosDirty(true);
  };

  const handleRemoveNewVideo = (videoId) => {
    const video = newVideos.find((item) => item.id === videoId);
    if (video) {
      URL.revokeObjectURL(video.previewUrl);
      previewUrlsRef.current.delete(video.previewUrl);
    }
    setNewVideos((current) => current.filter((video) => video.id !== videoId));
    setVideosDirty(true);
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

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!title.trim()) {
      setError("Title is required.");
      return;
    }

    setSaving(true);
    setError("");
    setUploads({});

    try {
      const payload = {
        title: title.trim(),
        content: content.trim(),
        theme,
        status,
        tags,
        taggedUserIds: taggedUsers.map((person) => person.id)
      };

      const [uploadedCover, uploadedImages, uploadedCroppedImages, uploadedVideos] =
        await Promise.all([
          coverDirty && newCover
            ? uploadItem("cover", newCover, (onProgress) =>
                uploadPostCover(newCover.file, token, null, { onProgress })
              )
            : Promise.resolve(null),
          imagesDirty
            ? Promise.all(
                newImages.map((image) =>
                  uploadItem("image", image, (onProgress) =>
                    uploadPostImage(image.file, token, image.cropPosition, {
                      onProgress,
                    })
                  )
                )
              )
            : Promise.resolve([]),
          croppedExistingImages.length > 0
            ? Promise.all(
                croppedExistingImages.map((image) =>
                  uploadItem("existing-image", image, async (onProgress) => {
                    const file = await fetchImageFile(image.url);
                    return uploadPostImage(file, token, image.cropPosition, {
                      onProgress,
                    });
                  })
                )
              )
            : Promise.resolve([]),
          videosDirty
            ? Promise.all(
                newVideos.map((video) =>
                  uploadItem("video", video, (onProgress) =>
                    uploadPostVideo(video.file, token, { onProgress })
                  )
                )
              )
            : Promise.resolve([]),
        ]);

      if (coverDirty) {
        payload.coverUrl = uploadedCover || coverUrl || null;
      }

      if (imagesDirty) {
        // A re-cropped existing image points at its new URL; the old one is
        // then no longer in imageUrls, so the API deletes it from Cloudinary.
        const croppedUrlById = new Map(
          croppedExistingImages.map((image, index) => [
            image.id,
            uploadedCroppedImages[index],
          ])
        );
        payload.imageUrls = [
          ...existingImages.map(
            (image) => croppedUrlById.get(image.id) ?? image.url
          ),
          ...uploadedImages,
        ];
      }

      if (videosDirty) {
        payload.videoUrls = [
          ...existingVideos.map((video) => video.url),
          ...uploadedVideos,
        ];
      }

      await postApi.updatePost(postId, payload, token);
      invalidateFeedCache();
      onSaved();
    } catch (err) {
      setError(err.message || "Could not update post.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ModalShell onClose={onClose}>
        <div className="modal-head">
          <h3>Edit post</h3>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close edit post"
          >
            ✕
          </button>
        </div>
        <div className="modal-body">
          <SmartLoader variant="profile" label="Loading post…" />
        </div>
      </ModalShell>
    );
  }

  if (loadErr) {
    return (
      <ModalShell onClose={onClose}>
        <div className="modal-head">
          <h3>Cannot edit</h3>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close edit post"
          >
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div className="alert alert-error">{loadErr}</div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </ModalShell>
    );
  }

  return (
    <>
      <ModalShell onClose={requestClose} size="">
        <div className="modal-head">
          <h3>Edit post</h3>
          <button
            type="button"
            className="modal-close"
            onClick={requestClose}
            disabled={saving}
            aria-label="Close edit post"
          >
            ✕
          </button>
        </div>

        <form id="edit-post-form" className="modal-body" onSubmit={handleSubmit}>
          {error && <div className="alert alert-error">{error}</div>}

          <div className="profile-field">
            <label>Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              required
            />
          </div>

          <div className="profile-field">
            <label>Content</label>
            <div
              className="edit-content-tabs"
              role="tablist"
              aria-label="Content editor"
            >
              {[
                ["write", "Write"],
                ["markdown", "Markdown"],
                ["preview", "Preview"],
              ].map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={contentTab === tab}
                  className={`edit-content-tab ${
                    contentTab === tab ? "active" : ""
                  }`}
                  onClick={() => selectContentTab(tab)}
                  disabled={saving}
                >
                  {label}
                </button>
              ))}
            </div>

            {contentTab === "write" ? (
              <textarea
                className={`edit-post-theme-input ${themeSurfaceClass}`.trim()}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                rows={10}
                style={{ resize: "vertical" }}
                disabled={saving}
              />
            ) : contentTab === "markdown" ? (
              <div className="edit-markdown-editor">
                <MarkdownToolbar
                  content={content}
                  editorViewRef={markdownEditorRef}
                  onChange={setContent}
                  disabled={saving}
                  ready={markdownEditorReady}
                />
                <Suspense
                  fallback={
                    <SmartLoader
                      variant="profile"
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
                    placeholder="Write your post in Markdown…"
                    disabled={saving}
                  />
                </Suspense>
              </div>
            ) : (
              <div
                className={`edit-markdown-preview-panel ${themeSurfaceClass}`.trim()}
              >
                {content ? (
                  <MarkdownContent
                    content={content}
                    className="edit-markdown-preview"
                  />
                ) : (
                  <p className="muted">Nothing to preview yet.</p>
                )}
              </div>
            )}
          </div>

          <PostThemePicker
            value={theme}
            onChange={setTheme}
            disabled={saving}
            idPrefix="edit-post-theme"
          />

          <div className="profile-field">
            <label>Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>

          <div className="profile-field">
            <label htmlFor="edit-post-tags">Tags</label>
            <TagInput
              id="edit-post-tags"
              tags={tags}
              onChange={setTags}
              disabled={saving}
            />
          </div>

          <div className="profile-field">
            <label htmlFor="edit-post-people">Tag people</label>
            <PeopleTagInput
              id="edit-post-people"
              account={account}
              token={token}
              selected={taggedUsers}
              onChange={setTaggedUsers}
              disabled={saving}
            />
          </div>

          <div className="profile-field">
            <label>Cover photo</label>
            <input
              ref={coverFileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                handleCoverPick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {newCover || coverUrl ? (
              <div className="edit-media-preview" style={{ aspectRatio: "16 / 9" }}>
                <img
                  src={
                    newCover?.previewUrl ||
                    getOptimizedImageUrl(coverUrl, 960)
                  }
                  alt="Post cover preview"
                  style={{ objectFit: "cover" }}
                />
                {newCover &&
                  uploads[uploadKey("cover", newCover.id)] &&
                  !uploads[uploadKey("cover", newCover.id)].done && (
                    <UploadProgressOverlay
                      progress={uploads[uploadKey("cover", newCover.id)].progress}
                      label="Uploading cover photo"
                    />
                  )}
                <button
                  type="button"
                  className="edit-cover-adjust"
                  onClick={() => coverFileRef.current?.click()}
                  disabled={saving}
                >
                  Replace
                </button>
                <button
                  type="button"
                  className="edit-cover-remove"
                  onClick={handleRemoveCover}
                  disabled={saving}
                >
                  ✕ Remove
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="edit-media-add"
                style={{ width: "100%", aspectRatio: "16 / 5" }}
                onClick={() => coverFileRef.current?.click()}
                disabled={saving}
              >
                + Add cover photo
              </button>
            )}
          </div>

          <div className="profile-field">
            <label>Photos &amp; videos</label>

            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              multiple
              hidden
              onChange={(e) => {
                handleMedia(e.target.files);
                e.target.value = "";
              }}
            />

            <div className="edit-media-grid">
              {existingImages.map((image, index) => {
                const upload = uploads[uploadKey("existing-image", image.id)];
                const cropped = hasCropAdjustment(image.cropPosition);
                const uncroppable = isUncroppableImageUrl(image.url);

                return (
                  <div className="edit-media-preview" key={image.id}>
                    <img
                      src={getOptimizedImageUrl(
                        image.url,
                        cropped ? 960 : 640
                      )}
                      srcSet={
                        cropped
                          ? undefined
                          : getImageSrcSet(image.url, [160, 320, 480, 640])
                      }
                      sizes="(max-width: 640px) 45vw, 200px"
                      alt={`Post image ${index + 1}`}
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      style={
                        cropped
                          ? {
                              objectFit: "cover",
                              objectPosition: `${image.cropPosition?.x ?? 50}% ${
                                image.cropPosition?.y ?? 50
                              }%`,
                              ...getCropTransformStyle({
                                zoom: image.cropPosition?.zoom ?? 1,
                                rotation: image.cropPosition?.rotation ?? 0,
                                aspectRatio: POST_IMAGE_ASPECT_RATIO,
                                origin: `${image.cropPosition?.x ?? 50}% ${
                                  image.cropPosition?.y ?? 50
                                }%`,
                              }),
                            }
                          : undefined
                      }
                    />
                    {upload && !upload.done && (
                      <UploadProgressOverlay
                        progress={upload.progress}
                        label={`Updating image ${index + 1}`}
                      />
                    )}
                    <button
                      type="button"
                      className="edit-cover-adjust"
                      onClick={() =>
                        setEditingImageTarget({
                          kind: "existing",
                          id: image.id,
                        })
                      }
                      disabled={saving || uncroppable}
                      title={
                        uncroppable
                          ? "Animated GIF and SVG images cannot be cropped"
                          : undefined
                      }
                      aria-label={`Adjust crop for image ${index + 1}`}
                    >
                      Adjust
                    </button>
                    <button
                      type="button"
                      className="edit-cover-remove"
                      onClick={() => handleRemoveExistingImage(image.id)}
                      disabled={saving}
                      aria-label={`Remove image ${index + 1}`}
                    >
                      ✕ Remove
                    </button>
                  </div>
                );
              })}
              {newImages.map((image, index) => {
                const upload = uploads[uploadKey("image", image.id)];

                return (
                  <div className="edit-media-preview" key={`new-${image.id}`}>
                    <img
                      src={image.previewUrl}
                      alt={`New image ${index + 1}`}
                      draggable={false}
                      style={{
                        objectFit: hasCropAdjustment(image.cropPosition)
                          ? "cover"
                          : "contain",
                        objectPosition: `${image.cropPosition?.x ?? 50}% ${
                          image.cropPosition?.y ?? 50
                        }%`,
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
                      className="edit-cover-adjust"
                      onClick={() =>
                        setEditingImageTarget({ kind: "new", id: image.id })
                      }
                      disabled={
                        saving ||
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
                      aria-label={`Adjust crop for new image ${index + 1}`}
                    >
                      Adjust
                    </button>
                    <button
                      type="button"
                      className="edit-cover-remove"
                      onClick={() => handleRemoveNewImage(image.id)}
                      disabled={saving}
                      aria-label={`Remove new image ${index + 1}`}
                    >
                      ✕ Remove
                    </button>
                  </div>
                );
              })}
              {existingVideos.map((video, index) => (
                <div
                  className="edit-media-preview is-video"
                  key={video.id}
                >
                  <video
                    src={getPlayableVideoUrl(video.url)}
                    poster={getVideoPosterUrl(video.url, 640) || undefined}
                    controls
                    preload="metadata"
                    playsInline
                    aria-label={`Post video ${index + 1}`}
                    onError={(event) => {
                      const element = event.currentTarget;
                      if (element.dataset.fallbackApplied) return;
                      if (element.getAttribute("src") === video.url) return;
                      element.dataset.fallbackApplied = "true";
                      element.src = video.url;
                      element.load();
                    }}
                  />
                  <button
                    type="button"
                    className="edit-cover-remove"
                    onClick={() => handleRemoveExistingVideo(video.id)}
                    disabled={saving}
                    aria-label={`Remove video ${index + 1}`}
                  >
                    ✕ Remove
                  </button>
                </div>
              ))}
              {newVideos.map((video, index) => {
                const upload = uploads[uploadKey("video", video.id)];

                return (
                  <div
                    className="edit-media-preview is-video"
                    key={`new-${video.id}`}
                  >
                    <video
                      src={video.previewUrl}
                      controls
                      preload="metadata"
                      playsInline
                      aria-label={`New video ${index + 1}`}
                    />
                    {upload && !upload.done && (
                      <UploadProgressOverlay
                        progress={upload.progress}
                        label={`Uploading video ${index + 1}`}
                      />
                    )}
                    <button
                      type="button"
                      className="edit-cover-remove"
                      onClick={() => handleRemoveNewVideo(video.id)}
                      disabled={saving}
                      aria-label={`Remove new video ${index + 1}`}
                    >
                      ✕ Remove
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                className="edit-media-add"
                onClick={() => fileRef.current?.click()}
                disabled={saving}
              >
                + Add media
              </button>
            </div>
          </div>
        </form>

        <div className="modal-foot">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="edit-post-form"
            className="btn btn-primary"
            disabled={saving}
          >
            {saving
              ? uploadingCount > 0
                ? `Uploading ${uploadPercent}%`
                : "Saving…"
              : "Save changes"}
          </button>
        </div>
      </ModalShell>

      {/* Portaled to <body> in its own stacking context so the cropper
          always renders above the edit modal (z-index 150). */}
      {editingImage &&
        createPortal(
          <div style={{ position: "relative", zIndex: 300 }}>
            <ImageCropper
              key={`${editingImageTarget.kind}-${editingImage.id}`}
              src={editingImageSrc}
              title={`Crop image ${editingImageIndex + 1}`}
              aspectRatio={POST_IMAGE_ASPECT_RATIO}
              initialPosition={editingImage.cropPosition || { x: 50, y: 50 }}
              onSave={(cropPosition) => {
                if (editingImageTarget.kind === "existing") {
                  setExistingImages((current) =>
                    current.map((image) =>
                      image.id === editingImage.id
                        ? { ...image, cropPosition }
                        : image
                    )
                  );
                  setImagesDirty(true);
                } else {
                  setNewImages((current) =>
                    current.map((image) =>
                      image.id === editingImage.id
                        ? { ...image, cropPosition }
                        : image
                    )
                  );
                }
                setEditingImageTarget(null);
              }}
              onCancel={() => setEditingImageTarget(null)}
            />
          </div>,
          document.body
        )}
    </>
  );
}