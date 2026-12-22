import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * Restores scroll position on history navigation and resets scroll on new page
 * navigations. Hash targets are scrolled instantly to avoid long animations.
 */
export default function RouteScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef(new Map());
  const currentKey = useRef(location.key);
  const previousLocation = useRef(location);

  useLayoutEffect(() => {
    const savePosition = () => {
      positions.current.set(currentKey.current, window.scrollY);
    };

    window.addEventListener("scroll", savePosition, { passive: true });
    return () => window.removeEventListener("scroll", savePosition);
  }, []);

  useLayoutEffect(() => {
    const previous = previousLocation.current;
    if (location.key === previous.key) return;

    currentKey.current = location.key;
    if (positions.current.size > 50) {
      const oldestKey = positions.current.keys().next().value;
      positions.current.delete(oldestKey);
    }

    if (location.hash) {
      const target = document.getElementById(
        decodeURIComponent(location.hash.slice(1))
      );
      if (target) {
        target.scrollIntoView({ behavior: "auto", block: "start" });
      }
    } else if (
      location.pathname !== previous.pathname ||
      navigationType === "POP"
    ) {
      const savedPosition =
        navigationType === "POP"
          ? positions.current.get(location.key)
          : undefined;
      window.scrollTo({ top: savedPosition ?? 0, left: 0, behavior: "instant" });
    }

    previousLocation.current = location;
  }, [location, navigationType]);

  return null;
}
