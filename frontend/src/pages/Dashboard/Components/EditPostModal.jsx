import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { postApi } from "../../../api/posts.js";
import {
  MAX_IMAGE_COUNT,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_MB,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_COUNT,
  MAX_VIDEO_MB,
  POST_IMAGE_ASPECT_RATIO,
  getCropTransformStyle,
  uploadPostImage,
  uploadPostVideo,
} from "../../../api/media.js";
import ImageCropper from "../../../Components/ImageCropper.jsx";
import MarkdownContent from "../../../Components/MarkdownContent.jsx";
import MarkdownToolbar from "../../../Components/MarkdownToolbar.jsx";
import SmartLoader from "../../../Components/SmartLoader.jsx";
import UploadProgressOverlay from "../../../Components/UploadProgressOverlay.jsx";
import ModalShell from "./ModalShell.jsx";

const MarkdownSourceEditor = lazy(() =>
  import("../../../Components/MarkdownSourceEditor.jsx")
);

export default function EditPostModal({ postId, token, onClose, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [contentTab, setContentTab] = useState("write");
  const [markdownEditorReady, setMarkdownEditorReady] = useState(false);
  const [status, setStatus] = useState("draft");
  const [existingImages, setExistingImages] = useState([]);
  const [newImages, setNewImages] = useState([]);
  const [existingVideos, setExistingVideos] = useState([]);
  const [newVideos, setNewVideos] = useState([]);
  const [editingImageId, setEditingImageId] = useState(null);
  const [imagesDirty, setImagesDirty] = useState(false);
  const [videosDirty, setVideosDirty] = useState(false);
  const [uploads, setUploads] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const fileRef = useRef(null);
  const videoFileRef = useRef(null);
  const markdownEditorRef = useRef(null);
  const previewUrlsRef = useRef(new Set());
  const imageIdRef = useRef(0);
  const videoIdRef = useRef(0);
  const editingImage = newImages.find((image) => image.id === editingImageId);
  const uploadKey = (kind, id) => `${kind}-${id}`;
  const uploadKeys = [
    ...(imagesDirty
      ? newImages.map((image) => uploadKey("image", image.id))
      : []),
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
        setStatus(p.status ?? "draft");
        setExistingImages(
          (p.media ?? [])
            .filter((image) => image?.type === "photo" && image?.url)
            .map((image) => ({ id: image.id, url: image.url }))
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
      if (e.key === "Escape" && !editingImageId) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, editingImageId]);

  const handleFiles = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    if (existingImages.length + newImages.length + files.length > MAX_IMAGE_COUNT) {
      setError(`A post can have at most ${MAX_IMAGE_COUNT} images.`);
      return;
    }

    const invalidFile = files.find(
      (file) => !file.type.startsWith("image/") || file.size > MAX_IMAGE_BYTES
    );
    if (invalidFile) {
      setError(
        !invalidFile.type.startsWith("image/")
          ? "Please choose image files only."
          : `Each image must be ${MAX_IMAGE_MB} MB or smaller.`
      );
      return;
    }

    setError("");
    setImagesDirty(true);
    const selectedImages = files.map((file) => {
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
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleVideos = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    if (existingVideos.length + newVideos.length + files.length > MAX_VIDEO_COUNT) {
      setError(`A post can have at most ${MAX_VIDEO_COUNT} videos.`);
      return;
    }

    const invalidFile = files.find(
      (file) => !file.type.startsWith("video/") || file.size > MAX_VIDEO_BYTES
    );
    if (invalidFile) {
      setError(
        !invalidFile.type.startsWith("video/")
          ? "Please choose video files only."
          : `Each video must be ${MAX_VIDEO_MB} MB or smaller.`
      );
      return;
    }

    setError("");
    setVideosDirty(true);
    const selectedVideos = files.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.add(previewUrl);
      videoIdRef.current += 1;
      return { id: videoIdRef.current, file, previewUrl };
    });
    setNewVideos((current) => [...current, ...selectedVideos]);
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
    if (videoFileRef.current) videoFileRef.current.value = "";
  };

  const uploadItem = async (kind, item, startUpload) => {
    const key = uploadKey(kind, item.id);
    const setProgress = (progress) =>
      setUploads((current) => ({
        ...current,
        [key]: { ...current[key], progress },
      }));

    setUploads((current) => ({
      ...current,
      [key]: { progress: 0, done: false },
    }));

    try {
      const url = await startUpload(setProgress);
      setUploads((current) => ({
        ...current,
        [key]: { progress: 1, done: true },
      }));
      return url;
    } catch (error) {
      setUploads((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      throw error;
    }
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
        status,
      };

      const [uploadedImages, uploadedVideos] = await Promise.all([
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

      if (imagesDirty) {
        payload.imageUrls = [
          ...existingImages.map((image) => image.url),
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
          <button type="button" className="modal-close" onClick={onClose}>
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
      <ModalShell onClose={onClose} size="">
        <div className="modal-head">
          <h3>Edit post</h3>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            disabled={saving}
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
              <div className="edit-markdown-preview-panel">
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

          <div className="profile-field">
            <label>Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>

          <div className="profile-field">
            <label>Images</label>

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = "";
              }}
            />

            <div className="edit-image-grid">
              {existingImages.map((image, index) => (
                <div className="edit-image-preview" key={image.id}>
                  <img src={image.url} alt={`Post image ${index + 1}`} />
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
              ))}
              {newImages.map((image, index) => {
                const upload = uploads[uploadKey("image", image.id)];

                return (
                  <div className="edit-image-preview" key={`new-${image.id}`}>
                    <img
                      src={image.previewUrl}
                      alt={`New image ${index + 1}`}
                      style={{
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
                      onClick={() => setEditingImageId(image.id)}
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
              {existingImages.length + newImages.length < MAX_IMAGE_COUNT && (
                <button
                  type="button"
                  className="edit-image-add"
                  onClick={() => fileRef.current?.click()}
                  disabled={saving}
                >
                  + Add images
                </button>
              )}
            </div>
          </div>

          <div className="profile-field">
            <label>Videos</label>

            <input
              ref={videoFileRef}
              type="file"
              accept="video/*"
              multiple
              hidden
              onChange={(e) => {
                handleVideos(e.target.files);
                e.target.value = "";
              }}
            />

            <div className="edit-video-grid">
              {existingVideos.map((video, index) => (
                <div className="edit-video-preview" key={video.id}>
                  <video
                    src={video.url}
                    controls
                    preload="metadata"
                    aria-label={`Post video ${index + 1}`}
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
                  <div className="edit-video-preview" key={`new-${video.id}`}>
                    <video
                      src={video.previewUrl}
                      controls
                      preload="metadata"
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
              {existingVideos.length + newVideos.length < MAX_VIDEO_COUNT && (
                <button
                  type="button"
                  className="edit-video-add"
                  onClick={() => videoFileRef.current?.click()}
                  disabled={saving}
                >
                  + Add videos
                  <span>
                    Up to {MAX_VIDEO_COUNT} videos · {MAX_VIDEO_MB} MB each
                  </span>
                </button>
              )}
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
              key={editingImage.id}
              src={editingImage.previewUrl}
              title={`Crop image ${
                newImages.findIndex((image) => image.id === editingImage.id) + 1
              }`}
              aspectRatio={POST_IMAGE_ASPECT_RATIO}
              initialPosition={editingImage.cropPosition || { x: 50, y: 50 }}
              onSave={(cropPosition) => {
                setNewImages((current) =>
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
          </div>,
          document.body
        )}
    </>
  );
}