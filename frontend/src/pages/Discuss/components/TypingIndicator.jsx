export default function TypingIndicator({ label }) {
  return (
    <div className="discuss-typing" aria-live="polite">
      <span className="discuss-typing-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>{label}</span>
    </div>
  );
}
