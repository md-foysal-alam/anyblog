import { useEffect } from "react";
import { createPortal } from "react-dom";

// Count open modals so the page scroll is only unlocked when the last one closes.
let openModals = 0;
let saved = { overflow: "", paddingRight: "" };

function lockScroll() {
  const { body, documentElement } = document;
  if (openModals === 0) {
    saved = {
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    };
    const scrollbar = window.innerWidth - documentElement.clientWidth;
    body.style.overflow = "hidden";
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  }
  openModals += 1;
}

function unlockScroll() {
  openModals = Math.max(0, openModals - 1);
  if (openModals === 0) {
    document.body.style.overflow = saved.overflow;
    document.body.style.paddingRight = saved.paddingRight;
  }
}

export default function ModalShell({ onClose, size = "modal-sm", children }) {
  useEffect(() => {
    lockScroll();
    return unlockScroll;
  }, []);

  // Rendered into <body> so a transformed / animated page wrapper can never
  // trap the fixed overlay and push it out of view.
  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        className={`modal ${size}`}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}