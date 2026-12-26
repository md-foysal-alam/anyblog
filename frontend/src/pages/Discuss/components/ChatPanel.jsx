import { useCallback, useEffect, useMemo, useRef } from "react";
import ChatEmpty from "./ChatEmpty.jsx";
import ChatHeader from "./ChatHeader.jsx";
import MessageComposer from "./MessageComposer.jsx";
import MessageList from "./MessageList.jsx";
import MessageSearchBar from "./MessageSearchBar.jsx";
import MeetingBanner from "./MeetingBanner.jsx";
import NewMessagesPill from "./NewMessagesPill.jsx";
import { displayNameOf } from "../utils.js";

export default function ChatPanel({
  chat,
  composer,
  chatInfo,
  accountId,
  wsStatus,
  contacts,
  onStartConversation,
  onBack,
  onSend,
  onReply,
  onForward,
  onOpenImage,
  onOpenGroup,
  onDeleteConversation,
  onStartMeeting,
  meetingBusy = false,
  activeMeeting = null,
  onJoinMeeting,
  onDismissMeeting,
  otherOnline = false,
}) {
  const { activeConversation } = chat;
  const {
    isGroupConversation,
    chatName,
    chatIconUrl,
    chatMemberCount,
    canModerateGroup,
    otherUser,
    memberMap,
  } = chatInfo;

  // Keep the newest callbacks in refs so the message-list handler bundle and
  // message rows stay referentially stable while typing or editing.
  const chatRef = useRef(chat);
  const onOpenImageRef = useRef(onOpenImage);
  const onReplyRef = useRef(onReply);
  const onForwardRef = useRef(onForward);

  useEffect(() => {
    chatRef.current = chat;
    onOpenImageRef.current = onOpenImage;
    onReplyRef.current = onReply;
    onForwardRef.current = onForward;
  }, [chat, onOpenImage, onReply, onForward]);

  const chatQuery = chat.chatSearch.trim().toLowerCase();
  const visibleMessages = useMemo(() => {
    if (!chatQuery) return chat.messages;
    return chat.chatSearchResults || [];
  }, [chat.messages, chat.chatSearchResults, chatQuery]);

  const resolveSender = useCallback(
    (senderId, sender) => {
      if (sender) return sender;
      const member = memberMap.get(senderId);
      if (member) return member;
      return activeConversation?.otherUser ?? null;
    },
    [memberMap, activeConversation?.otherUser]
  );

  const resolveName = useCallback(
    (senderId, sender) => {
      if (senderId === accountId) return "You";
      const user = resolveSender(senderId, sender);
      return user ? displayNameOf(user) : "Member";
    },
    [accountId, resolveSender]
  );

  const handlers = useMemo(
    () => ({
      onJumpToMessage: (messageId) =>
        chatRef.current.jumpToMessage(messageId),
      onEditDraftChange: (value) => chatRef.current.setEditDraft(value),
      onSaveEdit: (message) => chatRef.current.saveEdit(message),
      onCancelEdit: () => chatRef.current.cancelEdit(),
      onRetry: (message) => chatRef.current.retryMessage(message),
      onOpenImage: (url) => onOpenImageRef.current?.(url),
      onReply: (message) => onReplyRef.current?.(message),
      onForward: (message) => onForwardRef.current?.(message),
      onToggleReactionPicker: (messageId) =>
        chatRef.current.toggleReactionPicker(messageId),
      onToggleMenu: (messageId) =>
        chatRef.current.toggleMessageMenu(messageId),
      onOpenMenu: (messageId) =>
        chatRef.current.openMessageMenu(messageId),
      onCloseMenu: () => chatRef.current.closeMessageMenu(),
      onToggleReaction: (message, emoji) =>
        chatRef.current.toggleReaction(message, emoji),
      onStartEdit: (message) => chatRef.current.startEdit(message),
      onRequestDelete: (message) => {
        chatRef.current.setConfirmDeleteId(message.id);
        chatRef.current.closeMessageMenu();
      },
      onConfirmDelete: (message) => chatRef.current.deleteMessage(message),
      onCancelDelete: () => chatRef.current.setConfirmDeleteId(null),
    }),
    []
  );

  const toggleSearch = useCallback(() => {
    const current = chatRef.current;
    if (current.chatSearchOpen) current.setChatSearch("");
    current.setChatSearchOpen(!current.chatSearchOpen);
  }, []);

  if (!activeConversation) {
    return (
      <section className="discuss-chat" aria-label="Conversation">
        <ChatEmpty
          contacts={contacts}
          onStartConversation={onStartConversation}
        />
      </section>
    );
  }

  const typingLabel = chat.typingUserId
    ? `${resolveName(chat.typingUserId, null)} is typing…`
    : null;

  return (
    <section
      className="discuss-chat has-active-chat"
      aria-label={`Conversation with ${chatName}`}
    >
      <ChatHeader
        chatName={chatName}
        chatIconUrl={chatIconUrl}
        isGroupConversation={isGroupConversation}
        otherUser={otherUser}
        memberCount={chatMemberCount}
        wsStatus={wsStatus}
        otherOnline={otherOnline}
        searchOpen={chat.chatSearchOpen}
        onToggleSearch={toggleSearch}
        onOpenGroup={onOpenGroup}
        onBack={onBack}
        onDeleteConversation={onDeleteConversation}
        onStartMeeting={onStartMeeting}
        meetingBusy={meetingBusy}
      />

      {chat.chatSearchOpen && (
        <MessageSearchBar
          value={chat.chatSearch}
          onChange={chat.setChatSearch}
          chatName={chatName}
          resultCount={visibleMessages.length}
          hasQuery={Boolean(chatQuery)}
          loading={chat.chatSearchLoading}
        />
      )}

      {activeMeeting && (
        <MeetingBanner
          meeting={activeMeeting}
          onJoin={onJoinMeeting}
          onDismiss={onDismissMeeting}
        />
      )}

      <div className="discuss-messages-shell">
        <MessageList
          messages={chat.messages}
          visibleMessages={visibleMessages}
          loadingMessages={chat.loadingMessages}
          hasMore={chat.hasMore}
          loadingMore={chat.loadingMore}
          chatQuery={chatQuery}
          searchLoading={chat.chatSearchLoading}
          chatSearch={chat.chatSearch}
          isGroup={isGroupConversation}
          chatName={chatName}
          typingLabel={typingLabel}
          canModerate={canModerateGroup}
          accountId={accountId}
          resolveName={resolveName}
          resolveSender={resolveSender}
          highlightId={chat.highlightId}
          editingId={chat.editingId}
          editDraft={chat.editDraft}
          editSaving={chat.editSaving}
          activeMenuId={chat.activeMenuId}
          reactionPickerId={chat.reactionPickerId}
          confirmDeleteId={chat.confirmDeleteId}
          messagesRef={chat.messagesRef}
          messagesEndRef={chat.messagesEndRef}
          onScroll={chat.handleMessagesScroll}
          onLoadOlder={chat.loadOlder}
          handlers={handlers}
        />
        {(chat.isScrolledUp || chat.newMessagesCount > 0) && (
          <NewMessagesPill
            count={chat.newMessagesCount}
            onClick={chat.scrollToLatest}
          />
        )}
      </div>

      {chat.chatError && (
        <p className="alert alert-error discuss-chat-error" role="alert">
          {chat.chatError}
        </p>
      )}

      <MessageComposer
        chatName={chatName}
        accountId={accountId}
        resolveName={resolveName}
        draft={composer.draft}
        onDraftChange={composer.handleDraftChange}
        onSend={onSend}
        textareaRef={composer.textareaRef}
        attachment={composer.attachment}
        onAttachClick={() => composer.attachInputRef.current?.click()}
        attachInputRef={composer.attachInputRef}
        onAttachmentSelect={composer.handleAttachmentSelect}
        onRemoveAttachment={composer.removeAttachment}
        onRetryAttachment={composer.retryAttachment}
        emojiOpen={composer.composerEmojiOpen}
        onToggleEmoji={() =>
          composer.setComposerEmojiOpen((open) => !open)
        }
        onInsertEmoji={composer.insertEmoji}
        recording={composer.recording}
        recordingSeconds={composer.recordingSeconds}
        onStartRecording={composer.startRecording}
        onStopRecording={composer.stopRecording}
        onCancelRecording={composer.cancelRecording}
        replyTarget={chat.replyTarget}
        onCancelReply={() => {
          chat.setReplyTarget(null);
          composer.textareaRef.current?.focus();
        }}
      />
    </section>
  );
}
