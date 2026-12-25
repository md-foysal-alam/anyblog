import { useCallback, useEffect, useRef, useState } from "react";

const REVEAL_AT_TOP_Y = 8;
const HIDE_AFTER_Y = 56;
const DIRECTION_THRESHOLD = 10;

/**
 * Auto-hides a sticky/fixed bar while the page scrolls down and reveals it as
 * soon as the user scrolls up (LinkedIn / X style).
 *
 * Safety notes:
 * - Only listens to window (document) scroll, so inner scrollers are ignored.
 * - Scroll work is throttled to one requestAnimationFrame per frame.
 * - Small jitter and scrolls near the top never hide the bar.
 * - The bar is reset to visible when the route, `enabled` or `hold` changes.
 * - Pass `hold` (e.g. while a popover is open) or call `reveal()` to force it
 *   back into view.
 */
export default function useScrollAutoHide({
  enabled = true,
  hold = false,
  resetKey,
} = {}) {
  const [hidden, setHidden] = useState(false);
  const [stateKey, setStateKey] = useState({ resetKey, enabled, hold });
  const previousYRef = useRef(0);
  const distanceRef = useRef(0);
  const frameRef = useRef(0);

  // Reset to visible on route / enable / hold changes during render so the
  // stale hidden state is never committed to the DOM.
  if (
    stateKey.resetKey !== resetKey ||
    stateKey.enabled !== enabled ||
    stateKey.hold !== hold
  ) {
    setStateKey({ resetKey, enabled, hold });
    if (hidden) setHidden(false);
  }

  const reveal = useCallback(() => {
    distanceRef.current = 0;
    previousYRef.current =
      typeof window === "undefined" ? 0 : Math.max(0, window.scrollY);
    setHidden(false);
  }, []);

  useEffect(() => {
    if (!enabled || hold) {
      distanceRef.current = 0;
      return undefined;
    }

    previousYRef.current = Math.max(0, window.scrollY);
    distanceRef.current = 0;

    const evaluate = () => {
      frameRef.current = 0;
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - previousYRef.current;
      previousYRef.current = currentY;

      if (currentY <= REVEAL_AT_TOP_Y) {
        distanceRef.current = 0;
        setHidden(false);
        return;
      }

      if (delta === 0) return;

      if (
        distanceRef.current === 0 ||
        Math.sign(delta) !== Math.sign(distanceRef.current)
      ) {
        distanceRef.current = delta;
      } else {
        distanceRef.current += delta;
      }

      if (
        distanceRef.current >= DIRECTION_THRESHOLD &&
        currentY > HIDE_AFTER_Y
      ) {
        distanceRef.current = 0;
        setHidden(true);
      } else if (distanceRef.current <= -DIRECTION_THRESHOLD) {
        distanceRef.current = 0;
        setHidden(false);
      }
    };

    const handleScroll = () => {
      if (frameRef.current) return;
      frameRef.current = window.requestAnimationFrame(evaluate);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (frameRef.current) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = 0;
      }
    };
  }, [enabled, hold, resetKey]);

  return { isHidden: enabled && !hold && hidden, reveal };
}
