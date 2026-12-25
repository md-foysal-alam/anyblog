import { CheckCheck, EyeOff, Users } from "lucide-react";
import { RANGES } from "../constants.js";

export default function FilterBar({
  filters,
  filter,
  onFilterChange,
  canMarkRead = false,
  onMarkAllRead,
  showRange,
  range,
  onRangeChange,
  showTagChips,
  popularTags,
  activeTag,
  onTagChange,
}) {
  return (
    <>
      <div className="feed-filters">
        <div
          className="chip-row"
          role="group"
          aria-label="Filter stories"
        >
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`chip ${
                filter === item.value ? "active" : ""
              }`}
              onClick={() => onFilterChange(item.value)}
              aria-pressed={filter === item.value}
            >
              {item.value === "following" && <Users />}
              {item.value === "hidden" && <EyeOff />}
              {item.label}
            </button>
          ))}
        </div>

        <div className="feed-filter-actions">
          {canMarkRead && onMarkAllRead && (
            <button
              type="button"
              className="link-btn feed-mark-read-btn"
              onClick={onMarkAllRead}
            >
              <CheckCheck size={14} aria-hidden="true" />
              Mark all read
            </button>
          )}

          {showRange && (
            <select
              className="range-select"
              value={range}
              onChange={(event) => onRangeChange(event.target.value)}
              aria-label="Time range"
            >
              {RANGES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {showTagChips && popularTags.length > 0 && (
        <div
          className="chip-row tag-chips"
          role="group"
          aria-label="Filter by tag"
        >
          {popularTags.map(([tag]) => (
            <button
              key={tag}
              type="button"
              className={`chip ${
                activeTag === tag ? "active" : ""
              }`}
              onClick={() => onTagChange(activeTag === tag ? "" : tag)}
              aria-pressed={activeTag === tag}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}
    </>
  );
}