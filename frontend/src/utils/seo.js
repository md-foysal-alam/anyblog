// Low-level DOM helpers for managing document head metadata.

export const setMetaContent = (attribute, name, content) => {
  let meta = document.head.querySelector(`meta[${attribute}="${name}"]`);
  if (!content) {
    meta?.remove();
    return;
  }
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attribute, name);
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", content);
};

export const setCanonicalUrl = (url) => {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!url) {
    link?.remove();
    return;
  }
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  link.href = url;
};

export const removeCanonicalUrl = () =>
  document.head.querySelector('link[rel="canonical"]')?.remove();

export const setRobots = (content) => setMetaContent("name", "robots", content);

export const setJsonLd = (id, content) => {
  let script = document.head.querySelector(`script#${id}`);
  if (!content) {
    script?.remove();
    return;
  }
  if (!script) {
    script = document.createElement("script");
    script.id = id;
    script.type = "application/ld+json";
    document.head.appendChild(script);
  }
  script.textContent = content;
};

export const removeJsonLd = (id) =>
  document.head.querySelector(`script#${id}`)?.remove();
