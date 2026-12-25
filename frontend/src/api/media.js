import { request } from "./base.js";

export const POST_IMAGE_ASPECT_RATIO = 16 / 9;
export const POST_IMAGE_MAX_DIMENSION = 1920;
export const AVATAR_IMAGE_MAX_DIMENSION = 512;
export const COVER_IMAGE_ASPECT_RATIO = 16 / 5;
export const COVER_IMAGE_MAX_DIMENSION = 1920;
export const MAX_POST_IMAGES = 20;
export const MAX_POST_VIDEOS = 10;

// A crop is active once any crop control differs from its default.
export function hasCropAdjustment(cropPosition) {
  return Boolean(
    cropPosition &&
      (cropPosition.hasCrop === true ||
        cropPosition.x !== 50 ||
        cropPosition.y !== 50 ||
        (cropPosition.zoom ?? 1) > 1 ||
        (cropPosition.rotation ?? 0) !== 0)
  );
}

export function getCropTransformStyle({
  zoom = 1,
  rotation = 0,
  aspectRatio,
  origin = "center",
}) {
  const radians = (rotation * Math.PI) / 180;
  const cosine = Math.abs(Math.cos(radians));
  const sine = Math.abs(Math.sin(radians));
  const ratio =
    Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1;
  const rotationScale = Math.max(
    cosine + sine / ratio,
    cosine + sine * ratio
  );

  return {
    transform: `scale(${Math.max(zoom, rotationScale)}) rotate(${rotation}deg)`,
    transformOrigin: origin,
  };
}

const createResizedFile = async (file, canvas) => {
  const outputType =
    file.type.toLowerCase() === "image/jpeg" ? "image/jpeg" : "image/webp";
  const blob = await new Promise((resolve) => {
    canvas.toBlob(resolve, outputType, 0.88);
  });

  if (!blob) {
    throw new Error("Could not resize this image.");
  }

  const extension = blob.type === "image/jpeg" ? "jpg" : "webp";
  const name = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${name}.${extension}`, {
    type: blob.type,
    lastModified: file.lastModified,
  });
};

const decodeImageFile = async (file) => {
  if (typeof createImageBitmap !== "function") {
    throw new Error("Image editing is not supported in this browser.");
  }

  try {
    return await createImageBitmap(file);
  } catch {
    throw new Error("Could not read this image for editing.");
  }
};

export async function resizeImageFile(file, maxDimension) {
  if (
    !file?.type?.startsWith("image/") ||
    !Number.isFinite(maxDimension) ||
    maxDimension <= 0
  ) {
    throw new Error("A valid image and maximum dimension are required.");
  }

  const fileType = file.type.toLowerCase();
  if (fileType === "image/gif" || fileType === "image/svg+xml") {
    return file;
  }

  const bitmap = await decodeImageFile(file);
  try {
    const scale = Math.min(
      1,
      maxDimension / Math.max(bitmap.width, bitmap.height)
    );
    if (scale === 1) return file;

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Could not prepare the image for resizing.");
    }

    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await createResizedFile(file, canvas);
  } finally {
    bitmap.close();
  }
}

export async function cropImageFile(
  file,
  {
    aspectRatio,
    position = { x: 50, y: 50 },
    zoom = position.zoom ?? 1,
    rotation = position.rotation ?? 0,
    maxDimension,
  }
) {
  if (
    !file?.type?.startsWith("image/") ||
    !Number.isFinite(aspectRatio) ||
    aspectRatio <= 0 ||
    !Number.isFinite(position?.x) ||
    !Number.isFinite(position?.y) ||
    !Number.isFinite(zoom) ||
    zoom < 1 ||
    zoom > 3 ||
    !Number.isFinite(rotation) ||
    rotation < -180 ||
    rotation > 180 ||
    !Number.isFinite(maxDimension) ||
    maxDimension <= 0
  ) {
    throw new Error("A valid image crop configuration is required.");
  }

  const fileType = file.type.toLowerCase();
  if (fileType === "image/gif" || fileType === "image/svg+xml") {
    throw new Error("Animated GIF and SVG images cannot be cropped.");
  }

  const bitmap = await decodeImageFile(file);
  try {
    let baseCropWidth = bitmap.width;
    let baseCropHeight = bitmap.height;

    if (bitmap.width / bitmap.height > aspectRatio) {
      baseCropWidth = bitmap.height * aspectRatio;
    } else {
      baseCropHeight = bitmap.width / aspectRatio;
    }

    const cropWidth = baseCropWidth / zoom;
    const cropHeight = baseCropHeight / zoom;
    const positionX = Math.max(0, Math.min(position.x, 100)) / 100;
    const positionY = Math.max(0, Math.min(position.y, 100)) / 100;
    const sourceX = (bitmap.width - cropWidth) * positionX;
    const sourceY = (bitmap.height - cropHeight) * positionY;
    const scale = Math.min(
      1,
      maxDimension / Math.max(cropWidth, cropHeight)
    );

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(cropWidth * scale));
    canvas.height = Math.max(1, Math.round(cropHeight * scale));

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Could not prepare the image crop.");
    }

    const radians = (rotation * Math.PI) / 180;
    const cosine = Math.abs(Math.cos(radians));
    const sine = Math.abs(Math.sin(radians));
    const rotationScale = Math.max(
      cosine + sine / aspectRatio,
      cosine + sine * aspectRatio
    );
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(radians);
    context.scale(rotationScale, rotationScale);
    context.drawImage(
      bitmap,
      sourceX,
      sourceY,
      cropWidth,
      cropHeight,
      -canvas.width / 2,
      -canvas.height / 2,
      canvas.width,
      canvas.height
    );

    return await createResizedFile(file, canvas);
  } finally {
    bitmap.close();
  }
}

async function getUploadSignature(token, resourceType) {
  const res = await request("/upload/signature", {
    method: "POST",
    token,
    body: { resourceType },
  });
  const data = res?.data;

  if (!data?.signature || !data?.cloudName || !data?.apiKey) {
    throw new Error("Could not prepare the upload. Try again.");
  }

  return data;
}

const parseUploadResponse = (text) => {
  try {
    return JSON.parse(text || "{}");
  } catch {
    return {};
  }
};

// Browser -> Cloudinary directly, so big videos never pass through our API.
function uploadDirect(file, token, { onProgress, resourceType = "image" } = {}) {
  return getUploadSignature(token, resourceType).then(
    (signature) =>
      new Promise((resolve, reject) => {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("api_key", signature.apiKey);
        formData.append("timestamp", String(signature.timestamp));
        formData.append("signature", signature.signature);
        formData.append("folder", signature.folder);
        if (signature.eager) {
          formData.append("eager", signature.eager);
          formData.append("eager_async", String(signature.eager_async));
        }

        const xhr = new XMLHttpRequest();
        xhr.open(
          "POST",
          `https://api.cloudinary.com/v1_1/${signature.cloudName}/auto/upload`
        );

        xhr.upload.onprogress = (event) => {
          if (!event.lengthComputable) return;
          onProgress?.(event.loaded / event.total);
        };

        xhr.onload = () => {
          const payload = parseUploadResponse(xhr.responseText);

          if (xhr.status >= 200 && xhr.status < 300 && payload.secure_url) {
            onProgress?.(1);
            resolve(payload.secure_url);
            return;
          }

          reject(
            new Error(payload?.error?.message || "Upload failed. Try again.")
          );
        };

        xhr.onerror = () => {
          reject(new Error("Upload failed. Check your connection."));
        };

        xhr.onabort = () => {
          reject(new Error("Upload was cancelled. Try again."));
        };

        xhr.ontimeout = () => {
          reject(new Error("Upload timed out. Check your connection and try again."));
        };

        // Large videos on slow connections can legitimately take a while.
        xhr.timeout = 30 * 60 * 1000;

        xhr.send(formData);
      })
  );
}

export async function uploadPostImage(
  file,
  token,
  cropPosition,
  options = {}
) {
  const uploadSource = hasCropAdjustment(cropPosition)
    ? await cropImageFile(file, {
        aspectRatio: POST_IMAGE_ASPECT_RATIO,
        position: cropPosition,
        zoom: cropPosition.zoom ?? 1,
        rotation: cropPosition.rotation ?? 0,
        maxDimension: POST_IMAGE_MAX_DIMENSION,
      })
    : file;
  const resizedFile = await resizeImageFile(
    uploadSource,
    POST_IMAGE_MAX_DIMENSION
  );

  return uploadDirect(resizedFile, token, options);
}

export async function uploadPostCover(
  file,
  token,
  cropPosition,
  options = {}
) {
  return uploadPostImage(file, token, cropPosition, options);
}

export async function uploadGroupCover(file, token, options = {}) {
  let prepared = file;
  if (file?.type?.startsWith("image/")) {
    try {
      prepared = await resizeImageFile(file, 1600);
    } catch {
      prepared = file;
    }
  }
  return uploadDirect(prepared, token, { ...options, resourceType: "image" });
}

export async function uploadGroupPostImage(file, token, options = {}) {
  let prepared = file;
  if (file?.type?.startsWith("image/")) {
    try {
      prepared = await resizeImageFile(file, 1600);
    } catch {
      prepared = file;
    }
  }
  return uploadDirect(prepared, token, { ...options, resourceType: "image" });
}

export async function uploadPostVideo(file, token, options = {}) {
  return uploadDirect(file, token, { ...options, resourceType: "video" });
}

// Chat attachments: images are resized in the browser when possible, videos
// go straight to Cloudinary so large files never touch our API.
export async function uploadChatMedia(
  file,
  token,
  { onProgress, mediaType = "image" } = {}
) {
  if (mediaType === "video") {
    return uploadDirect(file, token, { onProgress, resourceType: "video" });
  }
  if (mediaType === "audio") {
    return uploadDirect(file, token, { onProgress, resourceType: "audio" });
  }

  let prepared = file;
  if (file?.type?.startsWith("image/")) {
    try {
      prepared = await resizeImageFile(file, POST_IMAGE_MAX_DIMENSION);
    } catch {
      prepared = file;
    }
  }
  return uploadDirect(prepared, token, { onProgress, resourceType: "image" });
}
