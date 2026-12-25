import { lazy, Suspense, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Search, SquarePen, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { buildProfilePath } from "../api/postUrl.js";
import { getAvatarUrl } from "../utils/avatar.js";
import useScrollAutoHide from "../hooks/useScrollAutoHide.js";
import "./Header.css";

const GlobalSearch = lazy(() => import("./GlobalSearch.jsx"));

export default function Header({
  children,
  showWrite = true,
  showSearch = true,
  hideOnScroll = false,
}) {
  const { account } = useAuth();
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const profileHref = account
    ? buildProfilePath(account.username) || "/dashboard"
    : "/signin";
  const { isHidden, reveal } = useScrollAutoHide({
    enabled: hideOnScroll,
    hold: searchOpen,
    resetKey: location.pathname,
  });

  return (
    <header
      className={`topbar topbar-no-search ${
        children ? "topbar-has-context" : ""
      } ${hideOnScroll ? "topbar-auto-hide" : ""} ${
        isHidden ? "is-hidden" : ""
      }`}
      onFocusCapture={reveal}
    >
      <Link to="/" className="brand" aria-label="anyBlog home">
        anyBlog
      </Link>

      {children && <div className="topbar-context">{children}</div>}

      <div className="topbar-right">
        <div className="topbar-tools">
          {showSearch && (
            <>
              <button
                type="button"
                className="topbar-icon-btn"
                aria-label={searchOpen ? "Close search" : "Open search"}
                aria-expanded={searchOpen}
                aria-controls="header-global-search"
                title={searchOpen ? "Close search" : "Search"}
                onClick={() => setSearchOpen((open) => !open)}
              >
                <Search aria-hidden="true" />
              </button>
            </>
          )}

          {showWrite && (
            <Link
              to="/write"
              className="btn btn-primary btn-sm topbar-write"
              aria-label="Write a post"
              title="Write a post"
            >
              <SquarePen />
              <span className="topbar-write-label">Write a Post</span>
            </Link>
          )}

          <Link
            to={profileHref}
            state={
              account
                ? undefined
                : {
                    from: `${location.pathname}${location.search}${location.hash}`,
                  }
            }
            className="topbar-avatar"
            aria-label={
              account
                ? `Open ${
                    account.displayName || account.username || "your"
                  } profile`
                : "Sign in to your profile"
            }
            title={
              account?.displayName ||
              account?.username ||
              "Sign in to your profile"
            }
          >
            {account ? (
              <img
                src={getAvatarUrl(account)}
                alt={account.username || "Your profile"}
                className="topbar-avatar-image"
              />
            ) : (
              <UserRound className="topbar-profile-icon" aria-hidden="true" />
            )}
          </Link>
        </div>
      </div>

      {showSearch && (
        <div
          id="header-global-search"
          className="topbar-search-popover"
          hidden={!searchOpen}
        >
          {searchOpen && (
            <Suspense
              fallback={<div className="topbar-search-fallback">Loading search…</div>}
            >
              <GlobalSearch
                autoFocus
                onClose={() => setSearchOpen(false)}
                onOpen={() => setSearchOpen(true)}
              />
            </Suspense>
          )}
        </div>
      )}
    </header>
  );
}