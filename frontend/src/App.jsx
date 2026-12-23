import { Suspense } from "react";
import { Route, Routes, useLocation } from "react-router-dom";

import BottomNavigation from "./Components/BottomNavigation.jsx";
import Feed from "./pages/Feed/Feed.jsx";
import RouteScrollManager from "./routes/RouteScrollManager.jsx";
import {
  DashboardRoute,
  Discuss,
  FindBlood,
  ForgotPassword,
  GroupDetailRoute,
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
import { GuestRoute, MyProfileRedirect, ProtectedRoute } from "./routes/guards.jsx";
import {
  NotFound,
  RouteErrorBoundary,
  RouteLoading,
} from "./routes/screens.jsx";
import "./App.css";

const protect = (element) => <ProtectedRoute>{element}</ProtectedRoute>;
const guestOnly = (element) => <GuestRoute>{element}</GuestRoute>;

export default function App() {
  const location = useLocation();

  return (
    <>
      <RouteScrollManager />
      <div className="app-route-content">
        <RouteErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<RouteLoading />}>
            <Routes>
              {/* PUBLIC */}
              <Route path="/" element={<Feed />} />
              <Route path="/search" element={<SearchResults />} />
              <Route path="/findblood" element={<FindBlood />} />
              <Route path="/groups" element={<Groups />} />
              <Route path="/groups/:slug" element={<GroupDetailRoute />} />
              <Route
                path="/groups/:slug/posts/:postId"
                element={<GroupPostDetailRoute />}
              />
              <Route path="/discuss/:conversationId?" element={<Discuss />} />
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
              <Route path="/write" element={protect(<WritePost />)} />

              {/* 404 */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </div>
      <BottomNavigation />
    </>
  );
}
