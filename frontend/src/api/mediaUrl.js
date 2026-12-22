// Cloudinary delivery helpers. Any non-Cloudinary URL passes through untouched.
// Delivery URLs may carry a version segment (v1234567890/) after /upload/.
const CLOUDINARY_UPLOAD_PATTERN =
  /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/(image|video)\/upload\/)(?:v(\d+)\/)?(.+)$/;

const IMAGE_WIDTHS = [400, 800, 1200, 1600];
const LIGHTBOX_WIDTHS = [800, 1200, 1600, 2000];

const clampWidth = (width) => Math.max(1, Math.round(Number(width) || 0));

const parseCloudinaryUrl = (url, resourceType) => {
  const match = CLOUDINARY_UPLOAD_PATTERN.exec(String(url ?? ""));
  if (!match) return null;
  const [, base, type, version, path] = match;
  if (resourceType && type !== resourceType) return null;
  return { base, type, version, path };
};

const buildCloudinaryUrl = ({ base, version, path }, transform) =>
  `${base}${transform}/${version ? `v${version}/` : ""}${path}`;

export function isCloudinaryUrl(url, resourceType) {
  return Boolean(parseCloudinaryUrl(url, resourceType));
}

export function getOptimizedImageUrl(url, width) {
  const parsed = parseCloudinaryUrl(url, "image");
  if (!parsed) return String(url ?? "");
  const transform = width
    ? `f_auto,q_auto,c_limit,w_${clampWidth(width)}`
    : "f_auto,q_auto";
  return buildCloudinaryUrl(parsed, transform);
}

export function getImageSrcSet(url, widths = IMAGE_WIDTHS) {
  if (!isCloudinaryUrl(url, "image")) return undefined;
  return widths
    .map((width) => `${getOptimizedImageUrl(url, width)} ${width}w`)
    .join(", ");
}

export function getLightboxSrcSet(url) {
  return getImageSrcSet(url, LIGHTBOX_WIDTHS);
}

// First frame of the video as a small JPEG poster.
export function getVideoPosterUrl(url, width = 800) {
  const parsed = parseCloudinaryUrl(url, "video");
  if (!parsed) return "";

  const path = parsed.path
    .split(/[?#]/)[0]
    .replace(/(\.[^./]+)?$/, ".jpg");

  return buildCloudinaryUrl(
    { ...parsed, path },
    `so_0,w_${clampWidth(width)},q_auto`
  );
}

// Audio uploaded through Cloudinary's video resource type (as Discuss voice
// notes are) can be requested as MP3 for browsers that lack WebM/Ogg support.
export function getPlayableAudioUrl(url) {
  const parsed = parseCloudinaryUrl(url, "video");
  if (!parsed) return String(url ?? "");
  if (/\.(mp3|m4a|aac)(?:[?#]|$)/i.test(parsed.path)) return String(url ?? "");
  const path = parsed.path.replace(/(\.[^./?#]+)?([?#].*)?$/, ".mp3$2");
  return buildCloudinaryUrl({ ...parsed, path }, "f_mp3,q_auto");
}

export function getPlayableVideoUrl(url, width = 1280) {
  const parsed = parseCloudinaryUrl(url, "video");
  if (!parsed) return String(url ?? "");

  const path = parsed.path.replace(/(\.[^./?#]+)?([?#].*)?$/, ".mp4$2");
  return buildCloudinaryUrl(
    { ...parsed, path },
    `c_limit,w_${clampWidth(width)},q_auto,f_mp4,vc_h264`
  );
}

export function getAdaptiveVideoUrl(url, maxResolution = 720) {
  const parsed = parseCloudinaryUrl(url, "video");
  if (!parsed) return "";

  const resolution = [360, 720, 1080].includes(maxResolution)
    ? maxResolution
    : 720;
  const path = parsed.path.replace(/(\.[^./?#]+)?([?#].*)?$/, ".m3u8$2");
  return buildCloudinaryUrl(
    { ...parsed, path },
    `sp_auto:maxres_${resolution}p`
  );
}
