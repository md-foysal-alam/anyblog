import { Paperclip, Send, SmilePlus } from "lucide-react";
import AttachmentPreview from "./AttachmentPreview.jsx";
import { ComposerEmojiPicker } from "./EmojiPicker.jsx";
import MessengerMicIcon from "./MessengerMicIcon.jsx";
import RecordingBar from "./RecordingBar.jsx";
import ReplyPreview from "./ReplyPreview.jsx";

export default function MessageComposer({
  chatName,
  accountId,
  resolveName,
  draft,
  onDraftChange,
  onSend,
  textareaRef,
  attachment,
  onAttachClick,
  attachInputRef,
  onAttachmentSelect,
  onRemoveAttachment,
  onRetryAttachment,
  emojiOpen,
  onToggleEmoji,
  onInsertEmoji,
  recording,
  recordingSeconds,
  onStartRecording,
  onStopRecording,
  onCancelRecording,
  replyTarget,
  onCancelReply,
}) {
  const isUploading = attachment?.status === "uploading";
  const isError = attachment?.status === "error";
  const isReady = attachment?.status === "ready";
  const hasDraft = Boolean(draft.trim());
  const sendDisabled = isUploading || isError || (!hasDraft && !isReady);
  // Messenger-style primary action: microphone while empty, send once there is
  // text or an attachment ready.
  const showMicAction = !hasDraft && !attachment;

  return (
    <form className="discuss-composer" onSubmit={onSend}>
      <AttachmentPreview
        attachment={attachment}
        onRemove={onRemoveAttachment}
        onRetry={onRetryAttachment}
      />

      <ReplyPreview
        replyTarget={replyTarget}
        accountId={accountId}
        resolveName={resolveName}
        onCancel={onCancelReply}
      />

      <div className="discuss-composer-row">
        {recording ? (
          <RecordingBar
            seconds={recordingSeconds}
            onCancel={onCancelRecording}
            onStop={onStopRecording}
          />
        ) : (
          <>
            <input
              ref={attachInputRef}
              type="file"
              accept="image/*,video/*,audio/*"
              hidden
              onChange={onAttachmentSelect}
            />

            <div className="discuss-composer-field">
              <span className="discuss-emoji-wrap">
                <button
                  type="button"
                  className="discuss-composer-icon-btn"
                  onClick={onToggleEmoji}
                  aria-label="Insert emoji"
                  title="Emoji"
                  aria-expanded={emojiOpen}
                >
                  <SmilePlus size={19} aria-hidden="true" />
                </button>
                {emojiOpen && <ComposerEmojiPicker onPick={onInsertEmoji} />}
              </span>

              <button
                type="button"
                className="discuss-composer-icon-btn"
                onClick={onAttachClick}
                aria-label="Attach photo, video or audio"
                title="Photo, video or audio"
              >
                <Paperclip size={19} aria-hidden="true" />
              </button>

              <textarea
                ref={textareaRef}
                value={draft}
                onChange={onDraftChange}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent?.isComposing
                  ) {
                    event.preventDefault();
                    onSend(event);
                  }
                }}
                placeholder={`Message ${chatName}…`}
                rows={1}
                maxLength={4000}
                enterKeyHint="send"
                autoComplete="off"
                aria-label="Message"
              />
            </div>

            {showMicAction ? (
              <button
                type="button"
                className="btn btn-primary discuss-send discuss-mic-btn"
                onClick={onStartRecording}
                onMouseDown={(event) => event.preventDefault()}
                aria-label="Record voice message"
                title="Voice message"
              >
                <MessengerMicIcon size={20} />
              </button>
            ) : (
              <button
                type="submit"
                className="btn btn-primary discuss-send"
                disabled={sendDisabled}
                onMouseDown={(event) => event.preventDefault()}
                aria-label="Send message"
                title="Send"
              >
                <Send size={16} aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </div>
    </form>
  );
}
