import {
  Component,
  lazy,
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Routes,
  Route,
  Navigate,
  Link,
  useLocation,
  useNavigationType,
  useParams,
} from "react-router-dom";

import { useAuth } from "./context/AuthContext.jsx";
import BottomNavigation from "./Components/BottomNavigation.jsx";
import Header from "./Components/Header.jsx";
import PageLoader from "./Components/PageLoader.jsx";
import "./App.css";

// Auth pages
const Signup = lazy(() => import("./pages/Auth/Signup.jsx"));
const Signin = lazy(() => import("./pages/Auth/Signin.jsx"));
const ForgotPassword = lazy(() => import("./pages/Auth/ForgotPassword.jsx"));
const VerifyEmail = lazy(() => import("./pages/Auth/VerifyEmail.jsx"));

// Main pages
const Dashboard = lazy(() => import("./pages/Dashboard/Dashboard.jsx"));
import Feed from "./pages/Feed/Feed.jsx";
const WritePost = lazy(() => import("./pages/WritePost/WritePost.jsx"));
const PostDetail = lazy(() => import("./pages/PostDetail/PostDetail.jsx"));
const Profile = lazy(() => import("./pages/Profile/Profile.jsx"));
const Notifications = lazy(() => import("./pages/Notifications/Notifications.jsx"));
const SearchResults = lazy(() => import("./pages/Search/SearchResults.jsx"));
const FindBlood = lazy(() => import("./pages/FindBlood/FindBlood.jsx"));
const SettingsPage = lazy(() => import("./pages/Settings/SettingsPage.jsx"));
const Food = lazy(() => import("./pages/Food/Food.jsx"));
const Riding = lazy(() => import("./pages/Riding/Riding.jsx"));
const Discuss = lazy(() => import("./pages/Discuss/Discuss.jsx"));

/* ============================================================
   Shared screens
   ============================================================ */

function Splash() {
  return (
    <>
      <Header />
      <main className="app-guard-loading">
        <PageLoader label="Loading your account…" />
      </main>
    </>
  );
}

function NotFound() {
  return (
    <>
      <Header />
      <main className="app-guard-error center">
        <div className="card center-text">
          <h2>Page not found</h2>
          <p className="muted">The page you're looking for doesn't exist.</p>
          <Link to="/" className="btn btn-primary block">Go to Home</Link>
        </div>
      </main>
    </>
  );
}

function AccountLoadError({ message, onRetry }) {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <>
      <Header />
      <main className="app-guard-error center">
        <div className="card center-text">
          <h2>Couldn't load your account</h2>
          <p className="muted">{message || "Please check your connection."}</p>
          <button
            type="button"
            className="btn btn-primary block"
            onClick={handleRetry}
            disabled={retrying}
          >
            {retrying ? "Retrying…" : "Retry"}
          </button>
        </div>
      </main>
    </>
  );
}

/* ============================================================
   Route guards
   ============================================================ */

function ProtectedRoute({ children }) {
  const { token, account, loading, loadError, refreshAccount } = useAuth();
  const location = useLocation();

  if (loading) return <Splash />;

  if (!token) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/signin" state={{ from }} replace />;
  }

  if (!account) {
    return <AccountLoadError message={loadError} onRetry={refreshAccount} />;
  }

  return children;
}

function GuestRoute({ children }) {
  const { token, account, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Splash />;

  if (token && account) {
    return <Navigate to={location.state?.from || "/dashboard"} replace />;
  }

  return children;
}

function MyProfileRedirect() {
  const { account } = useAuth();

  if (!account?.username) return <Navigate to="/" replace />;

  return (
    <Navigate to={`/user/${encodeURIComponent(account.username)}`} replace />
  );
}

/* ============================================================
   Route helpers
   ============================================================ */

const protect = (element) => <ProtectedRoute>{element}</ProtectedRoute>;
const guestOnly = (element) => <GuestRoute>{element}</GuestRoute>;

function RouteLoading() {
  return (
    <>
      <Header />
      <main className="app-route-loading">
        <PageLoader label="Loading page…" />
      </main>
    </>
  );
}

class RouteErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Page failed to load:", error, info);
  }

  componentDidUpdate(previousProps) {
    if (
      previousProps.resetKey !== this.props.resetKey &&
      this.state.error
    ) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <>
        <Header />
        <main className="app-guard-error center">
          <div className="card center-text">
            <h2>This page couldn't load</h2>
            <p className="muted">
              Check your connection and reload the page to try again.
            </p>
            <div className="app-route-error-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                Reload page
              </button>
              <Link
                to="/"
                className="btn btn-ghost"
                onClick={() => this.setState({ error: null })}
              >
                Go to Home
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }
}

// Remount only when the route identity changes (for example moving between
// two profiles or two stories), preserving the old page state reset behavior.
function DashboardRoute() {
  const { username } = useParams();
  return <Dashboard key={username ?? ""} />;
}

function PostDetailRoute() {
  const { username, slug } = useParams();
  return <PostDetail key={`${username ?? ""}/${slug ?? ""}`} />;
}

function RouteScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef(new Map());
  const currentKey = useRef(location.key);
  const previousLocation = useRef(location);

  useLayoutEffect(() => {
    const savePosition = () => {
      positions.current.set(currentKey.current, window.scrollY);
    };

    window.addEventListener("scroll", savePosition, { passive: true });
    return () => window.removeEventListener("scroll", savePosition);
  }, []);

  useLayoutEffect(() => {
    const previous = previousLocation.current;
    if (location.key === previous.key) return;

    currentKey.current = location.key;
    if (positions.current.size > 50) {
      const oldestKey = positions.current.keys().next().value;
      positions.current.delete(oldestKey);
    }

    if (location.hash) {
      const target = document.getElementById(
        decodeURIComponent(location.hash.slice(1))
      );
      if (target) {
        const reducedMotion =
          document.documentElement.dataset.reduceMotion === "true" ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
          block: "start",
        });
      }
    } else if (
      location.pathname !== previous.pathname ||
      navigationType === "POP"
    ) {
      const savedPosition =
        navigationType === "POP"
          ? positions.current.get(location.key)
          : undefined;
      window.scrollTo({
        top: savedPosition ?? 0,
        left: 0,
        behavior: "instant",
      });
    }

    previousLocation.current = location;
  }, [location, navigationType]);

  return null;
}

/* ============================================================
   App routes
   ============================================================ */

export default function App() {
  const location = useLocation();
  const routeContentRef = useRef(null);
  const previousPathnameRef = useRef(location.pathname);

  // Replay the page-enter animation without remounting the route tree, which
  // used to flash full-page loaders and discard page state on every navigation.
  useLayoutEffect(() => {
    if (previousPathnameRef.current === location.pathname) return;
    previousPathnameRef.current = location.pathname;

    const node = routeContentRef.current;
    if (!node) return;
    node.classList.remove("app-route-enter");
    void node.offsetWidth;
    node.classList.add("app-route-enter");
  }, [location.pathname]);

  return (
    <>
      <RouteScrollManager />
      <div
        ref={routeContentRef}
        className="app-route-content app-route-enter"
      >
        <RouteErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<RouteLoading />}>
            <Routes>
            {/* PUBLIC */}
            <Route path="/" element={<Feed />} />
            <Route path="/search" element={<SearchResults />} />
            <Route path="/findblood" element={<FindBlood />} />
            <Route path="/food" element={<Food />} />
            <Route path="/riding" element={<Riding />} />
            <Route path="/discuss/:conversationId?" element={<Discuss />} />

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