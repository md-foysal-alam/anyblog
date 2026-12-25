import { lazy } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { loadDiscussModule } from "./discussLoader.js";

// Route-level code splitting. The Feed stays eager because it is the landing
// page; every other page loads on demand.
export const Signup = lazy(() => import("../pages/Auth/Signup.jsx"));
export const Signin = lazy(() => import("../pages/Auth/Signin.jsx"));
export const ForgotPassword = lazy(
  () => import("../pages/Auth/ForgotPassword.jsx")
);
export const VerifyEmail = lazy(() => import("../pages/Auth/VerifyEmail.jsx"));
export const Dashboard = lazy(
  () => import("../pages/Dashboard/Dashboard.jsx")
);
export const WritePost = lazy(
  () => import("../pages/WritePost/WritePost.jsx")
);
export const PostDetail = lazy(
  () => import("../pages/PostDetail/PostDetail.jsx")
);
export const Profile = lazy(() => import("../pages/Profile/Profile.jsx"));
export const Notifications = lazy(
  () => import("../pages/Notifications/Notifications.jsx")
);
export const SearchResults = lazy(
  () => import("../pages/Search/SearchResults.jsx")
);
export const FindBlood = lazy(() => import("../pages/FindBlood/FindBlood.jsx"));
export const SettingsPage = lazy(
  () => import("../pages/Settings/SettingsPage.jsx")
);
export const Moderation = lazy(
  () => import("../pages/Moderation/ModerationPage.jsx")
);

// Discuss stays mounted once loaded so returning to it never reloads the
// chunk, refetches lists, or reconnects the socket.
export const Discuss = lazy(loadDiscussModule);

export function DiscussRoute() {
  const { token } = useAuth();
  // Signed-in users are served by the persistent keep-alive host in App.
  if (token) return null;
  return <Discuss />;
}

export const Groups = lazy(() => import("../pages/Groups/Groups.jsx"));
export const GroupDetail = lazy(() => import("../pages/Groups/GroupDetail.jsx"));
const PaidGroupLanding = lazy(() => import("../pages/Groups/PaidGroupLanding.jsx"));
export function GroupLandingRoute() {
  return <PaidGroupLanding fallback={() => <GroupDetail />} />;
}
export const Reels = lazy(() => import("../pages/Reels/Reels.jsx"));

// Remount only when the route identity changes (for example moving between
// two profiles or two stories), preserving the old page state reset behavior.
export function DashboardRoute() {
  const { username } = useParams();
  return <Dashboard key={username ?? ""} />;
}

export function PostDetailRoute() {
  const { username, slug } = useParams();
  return <PostDetail key={`${username ?? ""}/${slug ?? ""}`} />;
}

export function GroupPostDetailRoute() {
  const { slug, postId } = useParams();
  return (
    <PostDetail
      key={`group/${slug ?? ""}/${postId ?? ""}`}
      groupSlug={slug ?? ""}
      groupPostId={postId ?? ""}
    />
  );
}

export function GroupDetailRoute() {
  const { slug } = useParams();
  return <GroupDetail key={slug ?? ""} />;
}
