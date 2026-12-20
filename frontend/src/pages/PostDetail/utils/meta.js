export const setMetaContent = (attribute, name, content) => {
  let meta = document.head.querySelector(`meta[${attribute}="${name}"]`);
  if (!content) { meta?.remove(); return; }
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attribute, name);
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", content);
};

export const setCanonicalUrl = (url) => {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  link.href = url;
};

export const removeCanonicalUrl = () =>
  document.head.querySelector('link[rel="canonical"]')?.remove();