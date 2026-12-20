// Copyright 2026 Foysal Alam Rohan
// Licensed under the Apache License, Version 2.0

export const SAVED_POSTS_KEY = "anyblog:saved-posts";

export const SITE_URL = (
  import.meta.env.VITE_SITE_URL || "https://anyblog.cardostation.site"
).replace(/\/+$/, "");

export const DEFAULT_TITLE = "anyBlog: write, publish, and share your stories";

export const DEFAULT_DESCRIPTION =
  "anyBlog is a simple place to write stories, publish them, and share your public profile with anyone.";

export const COMMENT_SORTS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "replies", label: "Most replies" },
];