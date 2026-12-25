import { Suspense, useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";

import BottomNavigation from "./Components/BottomNavigation.jsx";
import Feed from "./pages/Feed/Feed.jsx";
import RouteScrollManager from "./routes/RouteScrollManager.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import {
  DashboardRoute,
  Discuss,
  DiscussRoute,
  FindBlood,
  ForgotPassword,
  Moderation,
  GroupLandingRoute,
  GroupPostDetailRoute,
  Groups,
  Notifications,
  PostDetailRoute,
  Profile,
  Reels,
  SearchResults,
  SettingsPage,
  Signin,
  Signup,
  VerifyEmail,
  WritePost,
} from "./routes/routeWrappers.jsx";
import { preloadDiscuss } from "./routes/discussLoader.js";
import { GuestRoute, MyProfileRedirect, ProtectedRoute } from "./routes/guards.jsx";
import {
  NotFound,
  RouteErrorBoundary,
  RouteLoading,
} from "./routes/screens.jsx";
import "./App.css";

const protect = (element) => <ProtectedRoute>{element}</ProtectedRoute>;
const guestOnly = (element) => <GuestRoute>{element}</GuestRoute>;
const DISCUSS_IDLE_MOUNT_MS = 1200;

export default function App() {
  const location = useLocation();
  const { token } = useAuth();
  const isDiscussRoute =
    location.pathname === "/discuss" ||
    location.pathname.startsWith("/discuss/");
  const [discussMounted, setDiscussMounted] = useState(false);

  // Latch the keep-alive state immediately when the user enters /discuss.
  if (token && isDiscussRoute && !discussMounted) {
    setDiscussMounted(true);
  }

  // The Discuss workspace is mounted once per signed-in session and then kept
  // alive (hidden) across route changes, like Telegram Web / WhatsApp Web.
  // Preload its chunk immediately and mount the hidden workspace shortly after
  // load so the first visit is already warm.
  useEffect(() => {
    if (!token) return undefined;

    preloadDiscuss();

    if (isDiscussRoute || discussMounted) return undefined;

    const timer = setTimeout(() => setDiscussMounted(true), DISCUSS_IDLE_MOUNT_MS);
    return () => clearTimeout(timer);
  }, [token, isDiscussRoute, discussMounted]);

  const showPersistentDiscuss = Boolean(token) && (isDiscussRoute || discussMounted);
  const discussing = showPersistentDiscuss && isDiscussRoute;

  return (
    <div className={`app-shell${isDiscussRoute ? " is-discuss-route" : ""}`}>
      <RouteScrollManager />
      <div
        className={`app-route-content${
          discussing ? " app-route-content--blank" : ""
        }`}
      >
        <RouteErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<RouteLoading />}>
            <Routes>
              {/* PUBLIC */}
              <Route path="/" element={<Feed />} />
              <Route path="/search" element={<SearchResults />} />
              <Route path="/findblood" element={<FindBlood />} />
              <Route path="/groups" element={<Groups />} />
              <Route path="/groups/:slug" element={<GroupLandingRoute />} />
              <Route
                path="/groups/:slug/posts/:postId"
                element={<GroupPostDetailRoute />}
              />
              <Route path="/discuss/:conversationId?" element={<DiscussRoute />} />
              <Route path="/reels/:reelId?" element={<Reels />} />

              <Route path="/user/:username" element={<DashboardRoute />} />
              <Route path="/u/:username" element={<DashboardRoute />} />
              <Route path="/dashboard/:username" element={<DashboardRoute />} />

              {/* POST DETAIL: /rohan/post/the-post-slug */}
              <Route path="/:username/post/:slug" element={<PostDetailRoute />} />

              {/* NOTIFICATIONS */}
              <Route path="/notifications" element={protect(<Notifications />)} />

              {/* GUEST-ONLY AUTH */}
              <Route path="/signup" element={guestOnly(<Signup />)} />
              <Route path="/signin" element={guestOnly(<Signin />)} />
              <Route
                path="/forgot-password"
                element={guestOnly(<ForgotPassword />)}
              />

              {/* EMAIL VERIFICATION */}
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/verify-email/:token" element={<VerifyEmail />} />
              <Route path="/verify/:token" element={<VerifyEmail />} />

              {/* PROTECTED */}
              <Route path="/dashboard" element={protect(<MyProfileRedirect />)} />
              <Route path="/profile" element={protect(<Profile />)} />
              <Route path="/settings" element={protect(<SettingsPage />)} />
              <Route path="/moderation" element={protect(<Moderation />)} />
              <Route path="/write" element={protect(<WritePost />)} />

              {/* 404 */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </div>

      {showPersistentDiscuss && (
        <div
          className={`app-route-content discuss-keepalive${
            isDiscussRoute ? "" : " discuss-keepalive-hidden"
          }`}
          aria-hidden={isDiscussRoute ? undefined : "true"}
          inert={isDiscussRoute ? undefined : true}
        >
          <RouteErrorBoundary resetKey="discuss">
            <Suspense fallback={<RouteLoading />}>
              <Discuss active={isDiscussRoute} />
            </Suspense>
          </RouteErrorBoundary>
        </div>
      )}

      <BottomNavigation />
    </div>
  );
}
