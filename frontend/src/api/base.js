// src/api/base.js
export const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000/anyblog"
).replace(/\/+$/, "");

// Requests should never leave the UI on an endless loader if the network or
// backend stalls. Uploads use their own XHR progress flow and aren't affected.
export const DEFAULT_TIMEOUT_MS = 20000;

const TIMEOUT_MESSAGE =
  "The server took too long to respond. Check your connection and try again.";

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const createAbortError = () => {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
};

export async function request(
  path,
  {
    method = "GET",
    body,
    token,
    headers = {},
    signal,
    timeout = DEFAULT_TIMEOUT_MS
  } = {}
) {
  if (signal?.aborted) throw createAbortError();

  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;

  const isFormData = body instanceof FormData;
  if (body !== undefined && !isFormData) h["Content-Type"] = "application/json";

  const controller = new AbortController();
  let timedOut = false;
  let timeoutId = null;

  const abortFromCaller = () => controller.abort();
  if (signal) signal.addEventListener("abort", abortFromCaller, { once: true });
  if (timeout > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeout);
  }

  const cleanup = () => {
    if (timeoutId) clearTimeout(timeoutId);
    if (signal) signal.removeEventListener("abort", abortFromCaller);
  };

  try {
    let res;
    try {
      res = await fetch(
        `${BASE_URL}${path.startsWith("/") ? path : `/${path}`}`,
        {
          method,
          headers: h,
          body:
            body === undefined
              ? undefined
              : isFormData
                ? body
                : JSON.stringify(body),
          signal: controller.signal
        }
      );
    } catch {
      if (signal?.aborted) throw createAbortError();
      // status 0 = network failure (AuthContext must not treat it as signed out)
      if (timedOut) throw new ApiError(TIMEOUT_MESSAGE, 0);
      throw new ApiError("Network error. Please check your connection.", 0);
    }

    if (res.status === 204) return null;

    const data = await res.json().catch(() => ({}));

    if (signal?.aborted) throw createAbortError();
    if (timedOut) throw new ApiError(TIMEOUT_MESSAGE, 0);

    if (!res.ok) {
      throw new ApiError(
        data?.message || `Request failed (${res.status})`,
        res.status
      );
    }
    return data;
  } finally {
    cleanup();
  }
}
