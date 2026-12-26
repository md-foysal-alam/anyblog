import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

export default function BackToTop({ threshold = 700, onRefresh }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > threshold);

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);

  const handleClick = () => {
    window.scrollTo({ top: 0, behavior: "auto" });
    if (typeof onRefresh === "function") onRefresh();
  };

  if (!show) return null;

  return (
    <button
      type="button"
      className="to-top"
      onClick={handleClick}
      aria-label="Back to top and refresh feed"
      title="Back to top & refresh"
    >
      <ArrowUp />
    </button>
  );
}