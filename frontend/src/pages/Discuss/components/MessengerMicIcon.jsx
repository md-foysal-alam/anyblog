/**
 * Messenger-style voice message microphone: a solid rounded capsule inside a
 * curved cradle with a short stem and base. Inherits `currentColor`.
 */
export default function MessengerMicIcon({ size = 20, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="8.4" y="2.4" width="7.2" height="12.2" rx="3.6" fill="currentColor" />
      <path
        d="M5.4 11.2a6.6 6.6 0 0 0 13.2 0"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M12 17.8v2.7M8.6 20.5h6.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
