import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Search, SquarePen, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { buildProfilePath } from "../api/postUrl.js";
import { getAvatarUrl } from "../utils/avatar.js";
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
  const [isHidden, setIsHidden] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const profileHref = account
    ? buildProfilePath(account.username) || "/dashboard"
    : "/signin";

  useEffect(() => {
    if (!hideOnScroll) return undefined;

    let previousY = window.scrollY;
    let directionDistance = 0;

    const handleScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - previousY;
      previousY = currentY;

      if (currentY <= 8) {
        directionDistance = 0;
        setIsHidden(false);
        return;
      }

      if (delta === 0) return;
      if (Math.sign(delta) !== Math.sign(directionDistance)) {
        directionDistance = delta;
      } else {
        directionDistance += delta;
      }

      if (directionDistance >= 8) {
        setIsHidden(true);
        directionDistance = 0;
      } else if (directionDistance <= -8) {
        setIsHidden(false);
        directionDistance = 0;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [hideOnScroll]);

  return (
    <header
      className={`topbar topbar-no-search ${
        children ? "topbar-has-context" : ""
      } ${hideOnScroll ? "topbar-auto-hide" : ""} ${
        hideOnScroll && isHidden ? "is-hidden" : ""
      }`}
      onFocusCapture={() => setIsHidden(false)}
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