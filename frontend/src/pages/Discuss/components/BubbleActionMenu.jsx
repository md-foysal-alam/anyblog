import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  Copy,
  Forward,
  Pencil,
  Reply,
  SmilePlus,
  Trash2,
} from "lucide-react";
import { REACTION_EMOJIS } from "../constants.js";

const VIEWPORT_EDGE = 10;
const MENU_GAP = 8;

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* Fall back to the legacy selection-based copy below. */
    }
  }

  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "-1000px";
  area.style.left = "-1000px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = Boolean(document.execCommand("copy"));
  } catch {
    /* The menu simply closes without feedback if the legacy copy fails. */
  } finally {
    area.remove();
  }
  return copied;
}

/**
 * Single subtle trigger + portal-rendered action menu for a message bubble.
 * The menu is controlled by one activeMenuId at the conversation level and is
 * positioned in viewport coordinates so it never clips inside the scroll area.
 */
export default function BubbleActionMenu({
  open = false,
  pickerOpen = false,
  mine = false,
  canModerate = false,
  copyText = "",
  onToggle,
  onClose,
  onReply,
  onForward,
  onTogglePicker,
  onPickReaction,
  onEdit,
  onDelete,
}) {
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const copyTimerRef = useRef(null);
  const placementRef = useRef(null);
  const [position, setPosition] = useState(null);
  const [copied, setCopied] = useState(false);
  const menuId = useId();
  const hasCopyText = Boolean(copyText?.trim());
  const showCopied = copied && open;

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    []
  );

  const updatePosition = useCallback(() => {
    const root = rootRef.current;
    const menu = menuRef.current;
    if (!root || !menu) return;

    const bubble = root
      .closest(".discuss-bubble-wrap")
      ?.querySelector(".discuss-bubble");
    const anchor = bubble ?? triggerRef.current ?? root;
    const rect = anchor.getBoundingClientRect();
    // Layout metrics ignore any transient transform (e.g. animations) and give
    // the real box the menu occupies.
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Incoming messages align their menu to the left edge; outgoing messages
    // align to the right edge. Always clamp inside the viewport.
    let left = mine ? rect.right - width : rect.left;
    const maxLeft = Math.max(
      VIEWPORT_EDGE,
      viewportWidth - width - VIEWPORT_EDGE
    );
    left = Math.min(Math.max(left, VIEWPORT_EDGE), maxLeft);

    // Prefer opening below the bubble, but flip above when the bottom edge is
    // close and there is more room above. The side is decided once per open so
    // expanding the reaction picker cannot make the menu jump sides.
    const spaceBelow = viewportHeight - rect.bottom - MENU_GAP - VIEWPORT_EDGE;
    const spaceAbove = rect.top - MENU_GAP - VIEWPORT_EDGE;
    if (placementRef.current === null) {
      placementRef.current =
        height > spaceBelow && spaceAbove > spaceBelow ? "above" : "below";
    }
    let top =
      placementRef.current === "above"
        ? rect.top - MENU_GAP - height
        : rect.bottom + MENU_GAP;
    top = Math.min(
      Math.max(top, VIEWPORT_EDGE),
      Math.max(VIEWPORT_EDGE, viewportHeight - height - VIEWPORT_EDGE)
    );

    setPosition((previous) =>
      previous && previous.top === top && previous.left === left
        ? previous
        : { top, left }
    );
  }, [mine]);

  useLayoutEffect(() => {
    if (!open) {
      // Forget the previous side so the next open decides from scratch.
      placementRef.current = null;
      return;
    }
    updatePosition();
  }, [open, pickerOpen, updatePosition]);

  // The menu grows or shrinks when the reaction picker toggles or the "Copied"
  // label swaps in; re-measure whenever its box changes.
  useEffect(() => {
    if (!open) return undefined;
    const menu = menuRef.current;
    if (!menu || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => updatePosition());
    observer.observe(menu);
    return () => observer.disconnect();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      const root = rootRef.current;
      const menu = menuRef.current;
      if (root?.contains(event.target) || menu?.contains(event.target)) return;
      // Clicks on the message bubble itself are handled by the bubble's
      // toggle handler, so let that decide open/close instead of closing here
      // on pointerdown and immediately reopening on click.
      const ownWrap = root?.closest(".discuss-bubble-wrap");
      if (ownWrap?.contains(event.target)) {
        if (
          event.target.closest?.(
            "a, button, input, textarea, select, label, video, audio"
          )
        ) {
          onClose?.();
        }
        return;
      }
      onClose?.();
    };

    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose?.();
      triggerRef.current?.focus({ preventScroll: true });
    };

    const handleViewportChange = () => onClose?.();
    const handleScroll = (event) => {
      // Scrolling inside the menu itself should not dismiss it.
      if (menuRef.current?.contains(event.target)) return;
      onClose?.();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleScroll, true);
    window.visualViewport?.addEventListener("resize", handleViewportChange);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleScroll, true);
      window.visualViewport?.removeEventListener(
        "resize",
        handleViewportChange
      );
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => {
      const menu = menuRef.current;
      if (!menu || menu.contains(document.activeElement)) return;
      const firstItem = menu.querySelector(
        '[role="menuitem"]:not(:disabled)'
      );
      firstItem?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const handleMenuKeyDown = (event) => {
    if (event.key === "Tab") {
      onClose?.();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      return;
    }
    const menu = menuRef.current;
    if (!menu) return;
    const items = Array.from(
      menu.querySelectorAll('[role="menuitem"]:not(:disabled)')
    ).filter((element) => element.offsetParent !== null);
    if (items.length === 0) return;

    event.preventDefault();
    const currentIndex = items.indexOf(document.activeElement);
    let nextIndex = 0;
    if (event.key === "End") {
      nextIndex = items.length - 1;
    } else if (event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % items.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
    }
    items[nextIndex]?.focus({ preventScroll: true });
  };

  const runAction = (action) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClose?.();
    action?.();
  };

  const handleCopy = async () => {
    if (showCopied) return;
    const copiedSuccessfully = hasCopyText
      ? await copyTextToClipboard(copyText)
      : false;
    if (!copiedSuccessfully) {
      onClose?.();
      return;
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
      onClose?.();
    }, 550);
  };

  return (
    <span
      ref={rootRef}
      className="discuss-bubble-actions"
      data-open={open ? "true" : "false"}
    >
      <button
        ref={triggerRef}
        type="button"
        className="discuss-bubble-menu-trigger"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!open) setCopied(false);
          onToggle?.();
        }}
        aria-label="Message actions"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title="Message actions"
      >
        <ChevronDown size={15} aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            className="discuss-bubble-menu"
            role="menu"
            aria-label="Message actions"
            onKeyDown={handleMenuKeyDown}
            style={{
              top: position?.top ?? 0,
              left: position?.left ?? 0,
              visibility: position ? "visible" : "hidden",
            }}
          >
            {pickerOpen && (
              <div
                className="discuss-bubble-reactions"
                role="group"
                aria-label="Choose a reaction"
              >
                {REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    role="menuitem"
                    className="discuss-bubble-reaction-btn"
                    aria-label={`React with ${emoji}`}
                    onClick={() => {
                      onPickReaction?.(emoji);
                      onClose?.();
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              role="menuitem"
              className="discuss-bubble-menu-item"
              onClick={runAction(onReply)}
            >
              <Reply size={15} aria-hidden="true" />
              <span>Reply</span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="discuss-bubble-menu-item"
              aria-expanded={pickerOpen}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onTogglePicker?.();
              }}
            >
              <SmilePlus size={15} aria-hidden="true" />
              <span>React</span>
            </button>

            {onForward && (
              <button
                type="button"
                role="menuitem"
                className="discuss-bubble-menu-item"
                onClick={runAction(onForward)}
              >
                <Forward size={15} aria-hidden="true" />
                <span>Forward</span>
              </button>
            )}

            {hasCopyText && (
              <button
                type="button"
                role="menuitem"
                className={`discuss-bubble-menu-item${
                  showCopied ? " copied" : ""
                }`}
                onClick={handleCopy}
              >
                {showCopied ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                <span>{showCopied ? "Copied" : "Copy"}</span>
              </button>
            )}

            {(mine || canModerate) && (onEdit || onDelete) && (
              <div
                className="discuss-bubble-menu-divider"
                role="separator"
              />
            )}

            {mine && onEdit && (
              <button
                type="button"
                role="menuitem"
                className="discuss-bubble-menu-item"
                onClick={runAction(onEdit)}
              >
                <Pencil size={15} aria-hidden="true" />
                <span>Edit</span>
              </button>
            )}

            {(mine || canModerate) && onDelete && (
              <button
                type="button"
                role="menuitem"
                className="discuss-bubble-menu-item danger"
                onClick={runAction(onDelete)}
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>{mine ? "Delete" : "Delete for everyone"}</span>
              </button>
            )}
          </div>,
          document.body
        )}
    </span>
  );
}
