export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 30;

export function normalizeTag(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/^#+/, "")
    .replace(/[\s#]+/g, "-")
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizeTagList(list) {
  const values = Array.isArray(list) ? list : [];
  const tags = [];

  for (const item of values) {
    const raw =
      typeof item === "string" ? item : item?.name || item?.slug || "";
    const tag = normalizeTag(raw);
    if (!tag || tag.length > MAX_TAG_LENGTH || tags.includes(tag)) continue;
    if (tags.length >= MAX_TAGS) break;
    tags.push(tag);
  }

  return tags;
}
