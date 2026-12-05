const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000/anyblog"
).replace(/\/+$/, "");

export const MAX_IMAGE_COUNT = 10;
export const MAX_IMAGE_MB = 5;
export const MAX_IMAGE_BYTES = MAX_IMAGE_MB * 1024 * 1024;
export const POST_IMAGE_MAX_DIMENSION = 1920;
export const AVATAR_IMAGE_MAX_DIMENSION = 512;

export async function resizeImageFile(file, maxDimension) {
  if (
    !file?.type?.startsWith("image/") ||
    !Number.isFinite(maxDimension) ||
    maxDimension <= 0
  ) {
    throw new Error("A valid image and maximum dimension are required.");
  }

  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    return file;
  }

  if (typeof createImageBitmap !== "function") {
    throw new Error("Image resizing is not supported in this browser.");
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Could not read this image for resizing.");
  }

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

    const outputType =
      file.type.toLowerCase() === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, outputType, 0.88);
    });

    if (!blob) {
      throw new Error("Could not resize this image.");
    }

    const extension =
      blob.type === "image/jpeg"
        ? "jpg"
        : blob.type === "image/png"
          ? "png"
          : "webp";
    const name = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${name}.${extension}`, {
      type: blob.type,
      lastModified: file.lastModified,
    });
  } finally {
    bitmap.close();
  }
}

export async function uploadPostImage(file, token) {
  const resizedFile = await resizeImageFile(file, POST_IMAGE_MAX_DIMENSION);
  const formData = new FormData();
  formData.append("image", resizedFile);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
  } catch {
    throw new Error("Network error. Could not upload image.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.message || "Image upload failed.");
  }

  const imageUrl = data?.data?.url;
  if (typeof imageUrl !== "string" || !imageUrl) {
    throw new Error("Image uploaded, but the server did not return its URL.");
  }

  return imageUrl;
}
