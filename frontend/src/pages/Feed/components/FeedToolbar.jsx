import {
  Dices,
  Droplet,
  HelpCircle,
  LayoutGrid,
  List,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { SORT_TABS } from "../constants.js";

export default function FeedToolbar({
  sortBy,
  onSortChange,
  loading,
  onRefresh,
  view,
  onViewChange,
  onSurprise,
  onFindBlood,
  showAdvanced,
  onToggleAdvanced,
  onShowShortcuts,
}) {
  return (
    <div className="feed-toolbar">
      <div className="feed-sort" role="group" aria-label="Sort stories">
        {SORT_TABS.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            className={`feed-tab ${sortBy === value ? "active" : ""}`}
            onClick={() => onSortChange(value)}
            aria-pressed={sortBy === value}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>

      <div className="feed-tools">
        <button
          type="button"
          className="find-blood-btn"
          onClick={onFindBlood}
          aria-label="Find blood among your followers and following"
          title="Find blood among your followers and following"
        >
          <Droplet aria-hidden="true" />
          <span>Find blood</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onRefresh}
          aria-label="Refresh feed"
          title="Refresh feed"
          disabled={loading}
        >
          <RefreshCw className={loading ? "spin" : ""} />
        </button>

        <div className="view-toggle" role="group" aria-label="Layout">
          <button
            type="button"
            className={`icon-btn ${view === "card" ? "active" : ""}`}
            onClick={() => onViewChange("card")}
            aria-label="Card view"
            aria-pressed={view === "card"}
            title="Card view"
          >
            <LayoutGrid />
          </button>

          <button
            type="button"
            className={`icon-btn ${
              view === "compact" ? "active" : ""
            }`}
            onClick={() => onViewChange("compact")}
            aria-label="Compact view"
            aria-pressed={view === "compact"}
            title="Compact view"
          >
            <List />
          </button>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onSurprise}
          aria-label="Surprise me"
          title="Surprise me"
        >
          <Dices />
        </button>

        <button
          type="button"
          className={`icon-btn ${showAdvanced ? "active" : ""}`}
          onClick={onToggleAdvanced}
          aria-label="Advanced filters"
          aria-pressed={showAdvanced}
          title="Advanced filters"
        >
          <SlidersHorizontal />
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onShowShortcuts}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          <HelpCircle />
        </button>
      </div>
    </div>
  );
}