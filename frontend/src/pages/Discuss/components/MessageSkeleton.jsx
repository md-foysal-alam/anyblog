export default function MessageSkeleton() {
  return (
    <div
      className="discuss-message-skeleton"
      aria-label="Loading messages"
      role="status"
    >
      <span className="discuss-msg-skeleton" />
      <span className="discuss-msg-skeleton right" />
      <span className="discuss-msg-skeleton short" />
      <span className="discuss-msg-skeleton right short" />
    </div>
  );
}
