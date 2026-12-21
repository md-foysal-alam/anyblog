// Background themes an author can attach to a post. The IDs here must match
// POST_THEME_IDS on the backend.
export const DEFAULT_POST_THEME = "default";

export const POST_THEMES = [
  { id: "default", label: "Default" },
  { id: "rose", label: "Rose", signature: true },
  { id: "technical", label: "Technical", signature: true },
  { id: "cool", label: "Cool", signature: true },
  { id: "fire", label: "Fire", signature: true },
  { id: "romantic", label: "Romantic", signature: true },
  { id: "sunset", label: "Sunset" },
  { id: "ocean", label: "Ocean" },
  { id: "forest", label: "Forest" },
  { id: "lavender", label: "Lavender" },
  { id: "midnight", label: "Midnight" },
  { id: "sand", label: "Sand" },
  { id: "mint", label: "Mint" },
  { id: "berry", label: "Berry" },
  { id: "slate", label: "Slate" },
  { id: "sunrise", label: "Sunrise" },
  { id: "crimson", label: "Crimson" },
  { id: "aurora", label: "Aurora" },
  { id: "galaxy", label: "Galaxy" },
  { id: "neon", label: "Neon" },
  { id: "cherry", label: "Cherry Blossom" },
  { id: "golden", label: "Golden" },
  { id: "peach", label: "Peach" },
  { id: "sky", label: "Sky" },
  { id: "ember", label: "Ember" },
  { id: "matcha", label: "Matcha" },
  { id: "cocoa", label: "Cocoa" },
  { id: "orchid", label: "Orchid" },
  { id: "arctic", label: "Arctic" },
];

const THEME_IDS = new Set(POST_THEMES.map((theme) => theme.id));

export function normalizePostTheme(value) {
  return typeof value === "string" && THEME_IDS.has(value)
    ? value
    : DEFAULT_POST_THEME;
}

export function hasCustomPostTheme(value) {
  return normalizePostTheme(value) !== DEFAULT_POST_THEME;
}

export function getPostThemeClass(value) {
  return `post-theme--${normalizePostTheme(value)}`;
}

export function getPostThemeLabel(value) {
  const id = normalizePostTheme(value);
  return POST_THEMES.find((theme) => theme.id === id)?.label ?? "Default";
}
