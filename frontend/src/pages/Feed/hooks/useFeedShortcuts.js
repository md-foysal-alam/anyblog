import { useEffect } from "react";
import { FEED_LINK_STATE } from "../constants.js";
import { authorKey, getPublicPostUrl, isTyping } from "../utils.js";

export default function useFeedShortcuts({
  shownPosts,
  activeId,
  setActiveId,
  filter,
  dialogsOpen,
  closeDialogs,
  toggleShortcuts,
  onRefresh,
  setSortBy,
  navigate,
  toggleSaved,
  hidePost,
  unhidePost,
  mutedSet,
  unmuteAuthor,
  markRead,
}) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "Escape") {
        closeDialogs();
        return;
      }

      if (dialogsOpen || isTyping(event.target)) return;

      if (event.key === "?") {
        toggleShortcuts();
        return;
      }

      if (event.key === "r") {
        onRefresh();
        return;
      }
      if (event.key === "n") {
        setSortBy("new");
        return;
      }
      if (event.key === "t") {
        setSortBy("top");
        return;
      }

      const ids = shownPosts.map((post) => String(post.id));
      if (!ids.length) return;

      const index = ids.indexOf(String(activeId));

      if (event.key === "j" || event.key === "k") {
        const nextIndex =
          event.key === "j"
            ? Math.min(ids.length - 1, index + 1)
            : Math.max(0, index <= 0 ? 0 : index - 1);

        const nextId = ids[nextIndex];

        setActiveId(nextId);
        document
          .getElementById(`post-${nextId}`)
          ?.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }

      if (index < 0) return;

      if (event.key === "o") {
        const selectedPost = shownPosts[index];
        const url = getPublicPostUrl(selectedPost);

        if (!url) return;

        markRead(selectedPost.id);
        navigate(url, { state: FEED_LINK_STATE });
      } else if (event.key === "s") {
        toggleSaved(ids[index]);
      } else if (event.key === "h") {
        if (filter === "hidden") {
          const post = shownPosts[index];
          const key = authorKey(post);

          if (key && mutedSet.has(key)) unmuteAuthor(key);
          else unhidePost(ids[index]);
        } else {
          hidePost(ids[index]);
        }
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    shownPosts,
    activeId,
    setActiveId,
    filter,
    dialogsOpen,
    closeDialogs,
    toggleShortcuts,
    onRefresh,
    setSortBy,
    navigate,
    toggleSaved,
    hidePost,
    unhidePost,
    mutedSet,
    unmuteAuthor,
    markRead,
  ]);
}