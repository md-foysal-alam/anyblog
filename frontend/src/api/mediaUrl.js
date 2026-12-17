// Cloudinary delivery helpers. Any non-Cloudinary URL passes through untouched.
const CLOUDINARY_UPLOAD_PATTERN =
  /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/(image|video)\/upload\/)(.+)$/;

const IMAGE_WIDTHS = [400, 800, 1200, 1600];
const LIGHTBOX_WIDTHS = [800, 1200, 1600, 2000];

const clampWidth = (width) => Math.max(1, Math.round(Number(width) || 0));

export function isCloudinaryUrl(url) {
  return CLOUDINARY_UPLOAD_PATTERN.test(String(url ?? ""));
}

function withTransform(url, transform) {
  const match = CLOUDINARY_UPLOAD_PATTERN.exec(String(url ?? ""));
  if (!match) return String(url ?? "");
  return `${match[1]}${transform}/${match[3]}`;
}

export function getOptimizedImageUrl(url, width) {
  const transform = width
    ? `f_auto,q_auto,c_limit,w_${clampWidth(width)}`
    : "f_auto,q_auto";
  return withTransform(url, transform);
}

export function getImageSrcSet(url, widths = IMAGE_WIDTHS) {
  if (!isCloudinaryUrl(url)) return undefined;
  return widths
    .map((width) => `${getOptimizedImageUrl(url, width)} ${width}w`)
    .join(", ");
}

export function getLightboxSrcSet(url) {
  return getImageSrcSet(url, LIGHTBOX_WIDTHS);
}

// First frame of the video as a small JPEG poster.
export function getVideoPosterUrl(url, width = 800) {
  const match = CLOUDINARY_UPLOAD_PATTERN.exec(String(url ?? ""));
  if (!match || match[2] !== "video") return "";

  const path = match[3]
    .split(/[?#]/)[0]
    .replace(/(\.[^./]+)?$/, ".jpg");

  return `${match[1]}so_0,w_${clampWidth(width)},q_auto/${path}`;
}

export function getPlayableVideoUrl(url, width = 1280) {
  const match = CLOUDINARY_UPLOAD_PATTERN.exec(String(url ?? ""));
  if (!match || match[2] !== "video") return String(url ?? "");

  const path = match[3].replace(/(\.[^./?#]+)?([?#].*)?$/, ".mp4$2");
  return `${match[1]}c_limit,w_${clampWidth(width)},q_auto,f_mp4,vc_h264/${path}`;
}

export function getAdaptiveVideoUrl(url, maxResolution = 720) {
  const match = CLOUDINARY_UPLOAD_PATTERN.exec(String(url ?? ""));
  if (!match || match[2] !== "video") return "";

  const resolution = [360, 720, 1080].includes(maxResolution)
    ? maxResolution
    : 720;
  const path = match[3].replace(/(\.[^./?#]+)?([?#].*)?$/, ".m3u8$2");
  return `${match[1]}sp_auto:maxres_${resolution}p/${path}`;
}
