import { useEffect } from "react";

/**
 * Shared modal surface for Discuss dialogs: backdrop click, Escape to close
 * and body scroll locking. `as` lets a form own the dialog element.
 */
export default function ModalShell({
  as: Tag = "section",
  label,
  className = "",
  onClose,
  onSubmit,
  children,
}) {
  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <div
      className="discuss-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <Tag
        className={`discuss-modal ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onSubmit={onSubmit}
      >
        {children}
      </Tag>
    </div>
  );
}
