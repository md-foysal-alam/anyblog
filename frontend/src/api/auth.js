import { request, ApiError } from "./base.js";

export { ApiError };

// Change PATHS only if your backend routes differ
const PATHS = {
  signup:          "/signup",
  signin:          "/signin",
  verifySigninOtp: "/signin/verify-otp",
  forgotPassword:  "/forgot-password",
  resetPassword:   "/reset-password",
  verifyEmail:     "/verify-email",
  me:              "/me",
  logout:          "/logout",
  sessions:        "/sessions",
};

export const api = {
  signup:               (payload) => request(PATHS.signup,          { method: "POST", body: payload }),
  signin:               (payload) => request(PATHS.signin,          { method: "POST", body: payload }),
  verifySigninOtp:      (payload) => request(PATHS.verifySigninOtp, { method: "POST", body: payload }),
  requestPasswordReset: (email)   => request(PATHS.forgotPassword,  { method: "POST", body: { email } }),
  resetPassword:        (payload) => request(PATHS.resetPassword,   { method: "POST", body: payload }),
  verifyEmail:          (token)   => request(PATHS.verifyEmail,      { method: "POST", body: { token } }),
  me:                   (token)   => request(PATHS.me,              { token }),
  logout:               (token)   => request(PATHS.logout,          { method: "POST", token }),
  getSessions:          (token)   => request(PATHS.sessions,        { token }),
  revokeSession:        (id, token) =>
    request(`${PATHS.sessions}/${encodeURIComponent(String(id ?? ""))}`, {
      method: "DELETE",
      token,
    }),
  revokeSessions:       (token, keepCurrent = true) =>
    request(`${PATHS.sessions}?keepCurrent=${keepCurrent ? "true" : "false"}`, {
      method: "DELETE",
      token,
    }),
  deleteAccount:        (password, token) =>
    request(PATHS.me, {
      method: "DELETE",
      token,
      body: { password },
    }),
};

export const authApi = api;
