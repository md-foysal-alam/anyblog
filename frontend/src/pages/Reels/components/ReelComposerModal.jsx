import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Film,
  Globe,
  LoaderCircle,
  Lock,
  Upload,
  Users,
  X,
} from "lucide-react";
import { reelsApi } from "../../../api/reels.js";
import { uploadPostVideo } from "../../../api/media.js";
import {
  getPlayableVideoUrl,
  getVideoPosterUrl,
} from "../../../api/mediaUrl.js";

const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

const VISIBILITY_OPTIONS = [
  { value: "public", label: "Public", Icon: Globe },
  { value: "followers", label: "Followers", Icon: Users },
  { value: "private", label: "Only me", Icon: Lock },
];

export default function ReelComposerModal({
  open,
  token,
  onClose,
  onCreated,
}) {
  const [tab, setTab] = useState("library");
  const [library, setLibrary] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState("");
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [audioName, setAudioName] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);
  const captureInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setTab("library");
    setSelectedVideo(null);
    setFile(null);
    setPreviewUrl("");
    setCaption("");
    setAudioName("");
    setVisibility("public");
    setUploading(false);
    setProgress(0);
    setError("");
    setLibraryError("");
  }, [open]);

  useEffect(() => {
    if (!open || !token) return undefined;
    let cancelled = false;
    setLibraryLoading(true);
    setLibraryError("");
    reelsApi
      .videoLibrary(token)
      .then((res) => {
        if (cancelled) return;
        const videos = res?.data?.videos ?? res?.videos ?? [];
        setLibrary(Array.isArray(videos) ? videos : []);
      })
      .catch((err) => {
        if (!cancelled) {
          setLibraryError(err?.message || "Couldn't load your videos.");
        }
      })
      .finally(() => {
        if (!cancelled) setLibraryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, token]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl]
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape" && !uploading) onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, uploading, onClose]);

  if (!open) return null;

  const pickFile = (nextFile) => {
    if (!nextFile) return;
    const isVideo =
      nextFile.type?.startsWith("video/") ||
      /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(nextFile.name || "");
    if (!isVideo) {
      setError("Please choose a video file.");
      return;
    }
    if (nextFile.size > MAX_VIDEO_BYTES) {
      setError("Video must be under 500 MB.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setError("");
    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
  };

  const chooseLibraryVideo = (video) => {
    setError("");
    setSelectedVideo((current) =>
      current?.id === video.id ? null : video
    );
  };

  const submit = async (event) => {
    event?.preventDefault();
    if (uploading) return;
    if (!token) {
      setError("You need to sign in to create a reel.");
      return;
    }
    if (tab === "library" && !selectedVideo) {
      setError("Choose one of your site videos or upload a new video.");
      return;
    }
    if (tab === "upload" && !file) {
      setError("Choose or record a video first.");
      return;
    }

    setUploading(true);
    setError("");
    setProgress(0);

    try {
      let videoUrl = selectedVideo?.videoUrl || "";
      if (tab === "upload") {
        videoUrl = await uploadPostVideo(file, token, {
          onProgress: (value) =>
            setProgress(Math.max(0, Math.min(100, Math.round(value * 100)))),
        });
      }

      const res = await reelsApi.create(
        {
          caption: caption.trim(),
          videoUrl,
          audioName: audioName.trim() || null,
          reuseVideo: tab === "library",
          visibility,
        },
        token
      );
      const created = res?.data?.reel ?? res?.reel;
      if (!created?.id) throw new Error("The reel was created without data.");
      onCreated?.(created);
    } catch (err) {
      setError(err?.message || "Couldn't publish your reel. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const previewVideoUrl =
    tab === "upload" ? previewUrl : selectedVideo?.videoUrl || "";
  const previewPoster =
    tab === "library" && previewVideoUrl
      ? getVideoPosterUrl(previewVideoUrl, 600)
      : "";

  return (
    <div
      className="reel-modal-backdrop"
      onClick={() => {
        if (!uploading) onClose?.();
      }}
    >
      <div
        className="reel-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Create reel"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="reel-modal-head">
          <div>
            <h2>Create reel</h2>
            <p>Use a video from your site or upload a new one.</p>
          </div>
          <button
            type="button"
            className="reel-icon-btn dark"
            onClick={onClose}
            disabled={uploading}
            aria-label="Close create reel"
          >
            <X size={20} />
          </button>
        </header>

        <form className="reel-modal-body" onSubmit={submit}>
          <div className="reel-source-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "library"}
              className={tab === "library" ? "active" : ""}
              onClick={() => {
                setTab("library");
                setError("");
              }}
              disabled={uploading}
            >
              <Film size={16} />
              My site videos
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "upload"}
              className={tab === "upload" ? "active" : ""}
              onClick={() => {
                setTab("upload");
                setError("");
              }}
              disabled={uploading}
            >
              <Upload size={16} />
              Upload new
            </button>
          </div>

          {error && (
            <p className="reel-modal-error" role="alert">
              {error}
            </p>
          )}

          <div className="reel-modal-grid">
            <div className="reel-modal-preview">
              {previewVideoUrl ? (
                <video
                  key={previewVideoUrl}
                  src={
                    tab === "upload"
                      ? previewVideoUrl
                      : getPlayableVideoUrl(previewVideoUrl, 720)
                  }
                  poster={previewPoster || undefined}
                  controls
                  playsInline
                  muted
                />
              ) : (
                <div className="reel-preview-empty">
                  <Film size={34} />
                  <p>Video preview</p>
                </div>
              )}
            </div>

            <div className="reel-modal-fields">
              {tab === "library" ? (
                <div className="reel-library">
                  {libraryLoading && (
                    <div className="reel-library-state">
                      <LoaderCircle className="spin" size={20} />
                      Loading your videos…
                    </div>
                  )}
                  {!libraryLoading && libraryError && (
                    <p className="reel-modal-error">{libraryError}</p>
                  )}
                  {!libraryLoading && !libraryError && !library.length && (
                    <div className="reel-library-empty">
                      <p>You don't have any videos on your posts yet.</p>
                      <button
                        type="button"
                        className="reel-small-btn primary"
                        onClick={() => setTab("upload")}
                      >
                        Upload a video
                      </button>
                    </div>
                  )}
                  {!libraryLoading && library.length > 0 && (
                    <div className="reel-library-grid">
                      {library.map((video) => {
                        const selected = selectedVideo?.id === video.id;
                        return (
                          <button
                            key={video.id}
                            type="button"
                            className={`reel-library-item${
                              selected ? " is-selected" : ""
                            }`}
                            onClick={() => chooseLibraryVideo(video)}
                            disabled={uploading}
                          >
                            <div className="reel-library-thumb">
                              <video
                                src={getPlayableVideoUrl(video.videoUrl, 360)}
                                poster={
                                  getVideoPosterUrl(video.videoUrl, 360) ||
                                  undefined
                                }
                                muted
                                playsInline
                                preload="metadata"
                              />
                              {selected && (
                                <span className="reel-library-check">
                                  <Check size={14} />
                                </span>
                              )}
                            </div>
                            <span className="reel-library-title">
                              {video.title}
                            </span>
                            <span className="reel-library-source">
                              {video.source === "group"
                                ? "Group video"
                                : "Site video"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="reel-upload-box">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/*"
                    hidden
                    onChange={(event) => {
                      pickFile(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                  <input
                    ref={captureInputRef}
                    type="file"
                    accept="video/*"
                    capture="user"
                    hidden
                    onChange={(event) => {
                      pickFile(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                  <div className="reel-upload-actions">
                    <button
                      type="button"
                      className="reel-small-btn primary"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                    >
                      <Upload size={15} />
                      Choose video
                    </button>
                    <button
                      type="button"
                      className="reel-small-btn"
                      onClick={() => captureInputRef.current?.click()}
                      disabled={uploading}
                    >
                      <Camera size={15} />
                      Record video
                    </button>
                  </div>
                  {file && (
                    <p className="reel-file-name">
                      {file.name} · {(file.size / (1024 * 1024)).toFixed(1)} MB
                    </p>
                  )}
                  <p className="reel-upload-hint">
                    MP4, MOV or WebM. Up to 500 MB. Uploads go to your site
                    media library.
                  </p>
                </div>
              )}

              <label className="reel-field">
                <span>Caption</span>
                <textarea
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  placeholder="Write a caption… use #hashtags"
                  maxLength={2200}
                  rows={3}
                  disabled={uploading}
                />
                <small>{caption.length}/2200</small>
              </label>

              <label className="reel-field">
                <span>Audio name (optional)</span>
                <input
                  type="text"
                  value={audioName}
                  onChange={(event) => setAudioName(event.target.value)}
                  placeholder="Original audio"
                  maxLength={120}
                  disabled={uploading}
                />
              </label>

              <div className="reel-field">
                <span>Who can see this reel?</span>
                <div className="reel-visibility-options">
                  {VISIBILITY_OPTIONS.map(({ value, label, Icon }) => (
                    <button
                      key={value}
                      type="button"
                      className={visibility === value ? "active" : ""}
                      onClick={() => setVisibility(value)}
                      disabled={uploading}
                    >
                      <Icon size={14} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {uploading && (
                <div className="reel-upload-progress" role="status">
                  <div className="reel-upload-progress-label">
                    <span>
                      {progress >= 100 ? "Publishing reel…" : "Uploading video…"}
                    </span>
                    <strong>{progress}%</strong>
                  </div>
                  <div className="reel-upload-progress-bar">
                    <span style={{ width: `${progress}%` }} />
                  </div>
                </div>
              )}
            </div>
          </div>

          <footer className="reel-modal-foot">
            <button
              type="button"
              className="reel-small-btn"
              onClick={onClose}
              disabled={uploading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="reel-small-btn primary"
              disabled={uploading}
            >
              {uploading ? (
                <LoaderCircle className="spin" size={16} />
              ) : (
                <Film size={16} />
              )}
              {uploading ? "Publishing…" : "Publish reel"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
