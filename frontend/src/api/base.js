// src/api/base.js
export const BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000/anyblog"
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function request(
  path,
  { method = "GET", body, token, headers = {}, signal } = {}
) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;

  const isFormData = body instanceof FormData;
  if (body !== undefined && !isFormData) h["Content-Type"] = "application/json";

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
        signal,
      }
    );
  } catch {
    // status 0 = network failure (AuthContext must not treat it as signed out)
    throw new ApiError("Network error. Please check your connection.", 0);
  }

  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(
      data?.message || `Request failed (${res.status})`,
      res.status
    );
  }
  return data;
}
