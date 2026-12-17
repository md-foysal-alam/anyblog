import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";

import { postApi } from "../../api/posts.js";
import ImageCropper from "../../Components/ImageCropper.jsx";
import MarkdownContent from "../../Components/MarkdownContent.jsx";
import MarkdownToolbar from "../../Components/MarkdownToolbar.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import UploadProgressOverlay from "../../Components/UploadProgressOverlay.jsx";
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGE_COUNT,
  MAX_IMAGE_MB,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_COUNT,
  MAX_VIDEO_MB,
  POST_IMAGE_ASPECT_RATIO,
  getCropTransformStyle,
  uploadPostImage,
  uploadPostVideo,
} from "../../api/media.js";
import { getPostUrl } from "../../api/postUrl.js";

import { useAuth } from "../../context/AuthContext.jsx";
import Header from "../../Components/Header.jsx";

import "./WritePost.css";

const MarkdownSourceEditor = lazy(() =>
  import("../../Components/MarkdownSourceEditor.jsx")
);

/* =============== Write Post =================== */

export default function WritePost() {
  const nav = useNavigate();

  const { account, token, refreshAccount } = useAuth();

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const [status, setStatus] = useState("published");

  const [images, setImages] = useState([]);
  const [videos, setVideos] = useState([]);
  const [editingImageId, setEditingImageId] = useState(null);
  const [uploads, setUploads] = useState({});

  const [tab, setTab] = useState("write");
  const [markdownEditorReady, setMarkdownEditorReady] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fileInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const contentTextareaRef = useRef(null);
  const markdownEditorRef = useRef(null);
  const formRef = useRef(null);
  const previewUrlsRef = useRef(new Set());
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

  /* =============== Image selection ================ */

  const onImagesPick = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    if (images.length + files.length > MAX_IMAGE_COUNT) {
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
    const newImages = files.map((file) => {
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
  };

  const onVideosPick = (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    if (videos.length + files.length > MAX_VIDEO_COUNT) {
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
    const newVideos = files.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.add(previewUrl);
      videoIdRef.current += 1;
      return { id: videoIdRef.current, file, previewUrl };
    });
    setVideos((current) => [...current, ...newVideos]);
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

  const submit = async (event) => {
    event?.preventDefault();

    if (!canSubmit) return;

    if (!token) {
      nav("/signin");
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

      // 2. Create post.
      // Backend generates the unique SEO slug.
      const response = await postApi.createPost(
        {
          title: title.trim(),
          content: content.trim(),
          status,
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

      // 3. Refresh account information.
      try {
        await refreshAccount();
      } catch (refreshError) {
        console.error(
          "Account refresh failed:",
          refreshError
        );
      }

      // 4. Published posts open directly using their slug.
      if (status === "published") {
        if (!createdPost.slug) {
          console.error(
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
      console.error("Post creation failed:", err);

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
  }, [title, content, images.length, videos.length]);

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

          {/* ==================================================
              COVER IMAGE
          ================================================== */}

          {/* Keep the input mounted so more images can be added later. */}
          <input
            id="cover-upload"
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(event) => {
              onImagesPick(event.target.files);
              event.target.value = "";
            }}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            multiple
            hidden
            onChange={(event) => {
              onVideosPick(event.target.files);
              event.target.value = "";
            }}
          />

          {images.length > 0 ? (
            <div className="editor-image-grid">
              {images.map((image, index) => {
                const upload = uploads[uploadKey("image", image.id)];

                return (
                  <div className="editor-image-preview" key={image.id}>
                    <img
                      src={image.previewUrl}
                      alt={`Selected image ${index + 1}`}
                      style={{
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
                      ✕ Remove
                    </button>
                  </div>
                );
              })}
              {images.length < MAX_IMAGE_COUNT && (
                <button
                  type="button"
                  className="editor-image-add"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                >
                  + Add images
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="editor-cover-drop"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
            >
              <span className="editor-cover-icon">
                🖼️
              </span>

              <span className="editor-cover-label">
                Add images
              </span>

              <span className="editor-cover-hint">
                Optional · up to {MAX_IMAGE_COUNT} images · {MAX_IMAGE_MB} MB each · large images resize on upload
              </span>
            </button>

          )}

          <div className="editor-video-section">
            {videos.length > 0 && (
              <div className="editor-video-grid">
                {videos.map((video, index) => {
                  const upload = uploads[uploadKey("video", video.id)];

                  return (
                    <div className="editor-video-preview" key={video.id}>
                      <video
                        src={video.previewUrl}
                        controls
                        preload="metadata"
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
              </div>
            )}
            {videos.length < MAX_VIDEO_COUNT && (
              <button
                type="button"
                className="editor-video-add"
                onClick={() => videoInputRef.current?.click()}
                disabled={loading}
              >
                + Add videos
                <span>
                  Up to {MAX_VIDEO_COUNT} videos · {MAX_VIDEO_MB} MB each
                </span>
              </button>
            )}
          </div>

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
              className="editor-content-input"
              ref={contentTextareaRef}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder={
                "Tell your story…\n\nStart with an idea, a question, or a moment worth sharing.\n\n(Optional — you can publish a title-only post.)"
              }
              rows={16}
              disabled={loading}
            />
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
            <div className="editor-preview">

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
            </div>

            {/* Controls */}
            <div className="editor-controls">

              {/* Status toggle */}
              <div
                className="editor-status-toggle"
                role="group"
                aria-label="Publish status"
              >

                <button
                  type="button"
                  className={`editor-status-btn ${
                    status === "draft" ? "active" : ""
                  }`}
                  onClick={() => setStatus("draft")}
                  aria-pressed={status === "draft"}
                  disabled={loading}
                >
                  Save Draft
                </button>

                <button
                  type="button"
                  className={`editor-status-btn ${
                    status === "published" ? "active" : ""
                  }`}
                  onClick={() => setStatus("published")}
                  aria-pressed={status === "published"}
                  disabled={loading}
                >
                  Publish
                </button>

              </div>

              {/* Submit */}
              <button
                type="submit"
                className="btn btn-primary editor-submit"
                disabled={!canSubmit}
              >
                {loading
                  ? uploadingCount > 0
                    ? `Uploading ${uploadPercent}%`
                    : "Saving…"
                  : status === "published"
                    ? "Publish Post"
                    : "Save Draft"}
              </button>

            </div>
          </div>

        </form>
      </main>
      {editingImage && (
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
      )}
    </>
  );
}