import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Ban, Ellipsis, Link2, Share2, UserX } from "lucide-react";
import { authorName, getAbsolutePostUrl } from "../utils.js";

const MENU_WIDTH = 220;
const MENU_EST_HEIGHT = 200;
const GAP = 4;
const EDGE = 8;

export default function MoreMenu({
  post,
  canMute,
  canBlock = false,
  onCopy,
  onMute,
  onBlock,
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const positionMenu = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    let left = rect.right - MENU_WIDTH;
    if (left < EDGE) left = EDGE;
    if (left + MENU_WIDTH > viewportW - EDGE) {
      left = viewportW - MENU_WIDTH - EDGE;
    }

    let top = rect.bottom + GAP;
    if (top + MENU_EST_HEIGHT > viewportH - EDGE) {
      top = Math.max(EDGE, rect.top - MENU_EST_HEIGHT - GAP);
    }

    setCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;

    positionMenu();

    const onMove = () => positionMenu();
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);

    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, positionMenu]);

  useEffect(() => {
    if (!open) return undefined;

    const onDown = (event) => {
      const t = event.target;
      if (triggerRef.current?.contains(t)) return;
      if (menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  let shareUrl = "";
  try {
    const url = getAbsolutePostUrl(post);
    if (url) shareUrl = url;
  } catch {
    /* no valid URL yet */
  }
  const canShare = Boolean(shareUrl);

  const shareTitle =
    post.title ||
    (post.group?.name ? `Post in ${post.group.name}` : "anyBlog story");
  const tweet = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareTitle
  )}&url=${encodeURIComponent(shareUrl)}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="post-action"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More options"
        title="More options"
      >
        <Ellipsis />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="more-menu"
            role="menu"
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              minWidth: `${MENU_WIDTH}px`,
            }}
          >
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                onCopy();
                setOpen(false);
              }}
            >
              <Link2 />
              Copy link
            </button>

            {canShare && (
              <a
                role="menuitem"
                className="menu-item"
                href={tweet}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
              >
                <Share2 />
                Share on X
              </a>
            )}

            {canMute && (
              <button
                type="button"
                role="menuitem"
                className="menu-item danger"
                onClick={() => {
                  onMute();
                  setOpen(false);
                }}
              >
                <UserX />
                Hide all from {authorName(post)}
              </button>
            )}

            {canBlock && (
              <button
                type="button"
                role="menuitem"
                className="menu-item danger"
                onClick={() => {
                  onBlock?.();
                  setOpen(false);
                }}
              >
                <Ban />
                Block {authorName(post)}
              </button>
            )}
          </div>,
          document.body
        )}
    </>
  );
}