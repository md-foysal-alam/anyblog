import { useMemo } from "react";
import ChatEmpty from "./ChatEmpty.jsx";
import ChatHeader from "./ChatHeader.jsx";
import MessageComposer from "./MessageComposer.jsx";
import MessageList from "./MessageList.jsx";
import MessageSearchBar from "./MessageSearchBar.jsx";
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
  onOpenImage,
  onOpenGroup,
  onDeleteConversation,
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

  const chatQuery = chat.chatSearch.trim().toLowerCase();
  const visibleMessages = useMemo(() => {
    if (!chatQuery) return chat.messages;
    return chat.chatSearchResults || [];
  }, [chat.messages, chat.chatSearchResults, chatQuery]);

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

  const resolveSender = (senderId, sender) => {
    if (sender) return sender;
    const member = memberMap.get(senderId);
    if (member) return member;
    return activeConversation?.otherUser ?? null;
  };

  const resolveName = (senderId, sender) => {
    if (senderId === accountId) return "You";
    const user = resolveSender(senderId, sender);
    return user ? displayNameOf(user) : "Member";
  };

  const handlers = {
    onJumpToMessage: chat.jumpToMessage,
    onEditDraftChange: chat.setEditDraft,
    onSaveEdit: chat.saveEdit,
    onCancelEdit: chat.cancelEdit,
    onRetry: chat.retryMessage,
    onOpenImage,
    onReply,
    onToggleReactionPicker: (messageId) =>
      chat.setReactionPickerId((current) =>
        current === messageId ? null : messageId
      ),
    onToggleReaction: chat.toggleReaction,
    onStartEdit: chat.startEdit,
    onRequestDelete: (message) => {
      chat.setConfirmDeleteId(message.id);
      chat.setReactionPickerId(null);
    },
    onConfirmDelete: chat.deleteMessage,
    onCancelDelete: () => chat.setConfirmDeleteId(null),
  };

  const toggleSearch = () => {
    if (chat.chatSearchOpen) chat.setChatSearch("");
    chat.setChatSearchOpen(!chat.chatSearchOpen);
  };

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
        reactionPickerId={chat.reactionPickerId}
        confirmDeleteId={chat.confirmDeleteId}
        messagesRef={chat.messagesRef}
        messagesEndRef={chat.messagesEndRef}
        onScroll={chat.handleMessagesScroll}
        onLoadOlder={chat.loadOlder}
        handlers={handlers}
      />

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
        onCancelReply={() => chat.setReplyTarget(null)}
      />
    </section>
  );
}
