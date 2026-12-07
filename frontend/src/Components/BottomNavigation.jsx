import { useLocation, useNavigate } from "react-router-dom";
import { NAV_ITEMS } from "../pages/Feed/constants.js";
import "./BottomNavigation.css";

export default function BottomNavigation() {
  const location = useLocation();
  const navigate = useNavigate();
  const sort = new URLSearchParams(location.search).get("sort");
  const isFeed = location.pathname === "/";

  return (
    <nav className="bottom-navigation" aria-label="Main navigation">
      {NAV_ITEMS.map(({ to, path, sortBy, label, Icon }) => {
        const isPageDestination = Boolean(to || path);
        const active = path
          ? location.pathname === path
          : to
            ? isFeed && !sort
            : isFeed && sort === sortBy;
        const className = `bottom-navigation-item${active ? " active" : ""}`;

        return (
          <button
            key={label}
            type="button"
            className={className}
            onClick={() =>
              navigate(
                path ||
                  to ||
                  `/?sort=${encodeURIComponent(sortBy)}`
              )
            }
            aria-current={
              isPageDestination && active ? "page" : undefined
            }
            aria-pressed={!isPageDestination ? active : undefined}
            aria-label={label}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
