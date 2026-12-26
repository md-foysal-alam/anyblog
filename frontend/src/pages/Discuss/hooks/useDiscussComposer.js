import { useCallback, useEffect, useRef, useState } from "react";
import { uploadChatMedia } from "../../../api/media.js";

/**
 * Owns the message composer: draft text, emoji insertion, attachment upload
 * with progress/retry, voice-note recording and typing notifications.
 */
export default function useDiscussComposer({
  token,
  activeConversation,
  sendSocket,
  setChatError,
}) {
  const [draft, setDraft] = useState("");
  const [composerEmojiOpen, setComposerEmojiOpen] = useState(false);
  const [attachment, setAttachment] = useState(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const typingTimeoutRef = useRef(null);
  const typingSentRef = useRef(false);
  const attachInputRef = useRef(null);
  const textareaRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const recordStreamRef = useRef(null);
  const recordTimerRef = useRef(null);
  const recordStartRef = useRef(0);
  const recordCancelRef = useRef(false);

  // Free the Blob URL whenever the attachment is replaced or removed.
  useEffect(() => {
    const previewUrl = attachment?.previewUrl;
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [attachment?.previewUrl]);

  // Auto-grow the textarea up to ~5 lines, then scroll. An empty draft stays a
  // single line so a long placeholder never inflates the composer on mobile.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const minHeight = 40;
    const maxHeight = 128;
    el.style.height = "auto";
    if (!draft) {
      el.style.height = `${minHeight}px`;
      el.style.overflowY = "hidden";
      return;
    }
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [draft, activeConversation?.id]);

  const stopRecordTracks = useCallback(() => {
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((track) => track.stop());
      recordStreamRef.current = null;
    }
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

      const recorder = mediaRecorderRef.current;
      if (recorder) {
        // Detach handlers before stopping so no state updates run after unmount.
        recorder.onstop = null;
        recorder.ondataavailable = null;
        recorder.onerror = null;
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            /* already stopped */
          }
        }
      }
      stopRecordTracks();
    };
  }, [stopRecordTracks]);

  const notifyTyping = useCallback(
    (value) => {
      if (!activeConversation) return;
      const conversationId = activeConversation.id;
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }

      if (value) {
        // Send a single "typing" frame per burst instead of one per keystroke.
        if (!typingSentRef.current) {
          if (
            !sendSocket({
              type: "typing",
              conversationId,
              isTyping: true,
            })
          ) {
            return;
          }
          typingSentRef.current = true;
        }
        typingTimeoutRef.current = setTimeout(() => {
          typingTimeoutRef.current = null;
          if (!typingSentRef.current) return;
          typingSentRef.current = false;
          sendSocket({
            type: "typing",
            conversationId,
            isTyping: false,
          });
        }, 1500);
        return;
      }

      if (typingSentRef.current) {
        typingSentRef.current = false;
        sendSocket({
          type: "typing",
          conversationId,
          isTyping: false,
        });
      }
    },
    [activeConversation, sendSocket]
  );

  const handleDraftChange = useCallback(
    (event) => {
      setDraft(event.target.value);
      notifyTyping(event.target.value.length > 0);
    },
    [notifyTyping]
  );

  const insertEmoji = useCallback(
    (emoji) => {
      const el = textareaRef.current;
      const start = el?.selectionStart ?? draft.length;
      const end = el?.selectionEnd ?? draft.length;
      const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
      setDraft(next);
      notifyTyping(next.length > 0);
      setComposerEmojiOpen(false);
      requestAnimationFrame(() => {
        if (!el) return;
        el.focus();
        const position = start + emoji.length;
        el.setSelectionRange(position, position);
      });
    },
    [draft, notifyTyping]
  );

  const uploadAttachment = useCallback(
    async (file, previewUrl, mediaType) => {
      if (!token) return;
      setAttachment({
        file,
        previewUrl,
        mediaType,
        url: "",
        status: "uploading",
        progress: 0,
        error: "",
      });

      try {
        const url = await uploadChatMedia(file, token, {
          mediaType,
          onProgress: (progress) => {
            setAttachment((current) =>
              current && current.previewUrl === previewUrl
                ? { ...current, progress }
                : current
            );
          },
        });
        setAttachment((current) =>
          current && current.previewUrl === previewUrl
            ? { ...current, url, status: "ready", progress: 1, error: "" }
            : current
        );
      } catch (err) {
        setAttachment((current) =>
          current && current.previewUrl === previewUrl
            ? {
                ...current,
                status: "error",
                error: err?.message || "Couldn't upload this file.",
              }
            : current
        );
      }
    },
    [token]
  );

  const handleAttachmentSelect = useCallback(
    (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file || !token) return;

      const isImage = file.type.startsWith("image/");
      const isVideo = file.type.startsWith("video/");
      const isAudio = file.type.startsWith("audio/");
      if (!isImage && !isVideo && !isAudio) {
        setChatError("Only images, videos and audio can be sent.");
        return;
      }

      const mediaType = isVideo ? "video" : isAudio ? "audio" : "image";
      const previewUrl = URL.createObjectURL(file);
      setChatError("");
      uploadAttachment(file, previewUrl, mediaType);
    },
    [token, uploadAttachment, setChatError]
  );

  const startRecording = useCallback(async () => {
    if (!token || recording || attachment) return;
    setChatError("");
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setChatError("Voice messages aren't supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      recordStreamRef.current = stream;
      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const mimeType = preferredTypes.find((type) =>
        MediaRecorder.isTypeSupported?.(type)
      );
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      recordCancelRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) recordedChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        stopRecordTracks();
        mediaRecorderRef.current = null;
        setRecording(false);
        setRecordingSeconds(0);
        setChatError("Couldn't record audio. Try again.");
      };
      recorder.onstop = () => {
        const chunks = recordedChunksRef.current;
        const type = recorder.mimeType || chunks[0]?.type || "audio/webm";
        const cancelled = recordCancelRef.current;
        stopRecordTracks();
        mediaRecorderRef.current = null;
        setRecording(false);
        setRecordingSeconds(0);
        recordedChunksRef.current = [];
        if (cancelled) return;

        const blob = new Blob(chunks, { type });
        if (!blob.size) {
          setChatError("Couldn't record audio. Try again.");
          return;
        }
        const extension = type.includes("mp4")
          ? "m4a"
          : type.includes("ogg")
            ? "ogg"
            : "webm";
        const file = new File(
          [blob],
          `voice-${Date.now()}.${extension}`,
          { type }
        );
        const previewUrl = URL.createObjectURL(blob);
        uploadAttachment(file, previewUrl, "audio");
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setRecordingSeconds(0);
      recordStartRef.current = Date.now();
      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds(
          Math.floor((Date.now() - recordStartRef.current) / 1000)
        );
      }, 250);
    } catch (err) {
      stopRecordTracks();
      mediaRecorderRef.current = null;
      setRecording(false);
      setRecordingSeconds(0);
      setChatError(
        err?.name === "NotAllowedError" ||
          err?.name === "SecurityError"
          ? "Microphone permission is required for voice messages."
          : err?.message || "Couldn't start recording."
      );
    }
  }, [
    token,
    recording,
    attachment,
    setChatError,
    stopRecordTracks,
    uploadAttachment,
  ]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recordCancelRef.current = false;
      recorder.stop();
    }
  }, []);

  const cancelRecording = useCallback(() => {
    recordCancelRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        stopRecordTracks();
        mediaRecorderRef.current = null;
        setRecording(false);
        setRecordingSeconds(0);
      }
    } else {
      stopRecordTracks();
      mediaRecorderRef.current = null;
      setRecording(false);
      setRecordingSeconds(0);
    }
  }, [stopRecordTracks]);

  const removeAttachment = useCallback(() => {
    setAttachment(null);
  }, []);

  const retryAttachment = useCallback(() => {
    if (!attachment?.file) return;
    uploadAttachment(attachment.file, attachment.previewUrl, attachment.mediaType);
  }, [attachment, uploadAttachment]);

  const resetForConversation = useCallback(() => {
    cancelRecording();
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    // Tell the previous chat the user stopped typing before switching away.
    if (typingSentRef.current && activeConversation?.id) {
      sendSocket({
        type: "typing",
        conversationId: activeConversation.id,
        isTyping: false,
      });
    }
    typingSentRef.current = false;
    setDraft("");
    setComposerEmojiOpen(false);
    setAttachment(null);
  }, [activeConversation?.id, cancelRecording, sendSocket]);

  return {
    draft,
    setDraft,
    composerEmojiOpen,
    setComposerEmojiOpen,
    attachment,
    setAttachment,
    recording,
    recordingSeconds,
    attachInputRef,
    textareaRef,
    notifyTyping,
    handleDraftChange,
    insertEmoji,
    handleAttachmentSelect,
    startRecording,
    stopRecording,
    cancelRecording,
    removeAttachment,
    retryAttachment,
    resetForConversation,
  };
}
