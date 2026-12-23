import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getPostUrl } from "../../../api/postUrl.js";

export default function useCanonicalRedirect({ post, disabled = false }) {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (disabled || post?.isGroupPost) return;
    if (!post?.slug || !post?.author?.username) return;
    const correctPath = getPostUrl(post);
    if (correctPath && location.pathname !== correctPath) {
      navigate(`${correctPath}${location.search}${location.hash}`, {
        replace: true, state: location.state,
      });
    }
  }, [post, location.pathname, location.search, location.hash, location.state, navigate, disabled]);
}