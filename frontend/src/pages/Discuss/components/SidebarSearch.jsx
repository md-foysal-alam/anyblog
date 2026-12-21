import { Search, X } from "lucide-react";

export default function SidebarSearch({
  value,
  onChange,
  placeholder = "Search people and chats",
  ariaLabel = "Search people and chats",
}) {
  return (
    <div className="discuss-search">
      <Search
        size={15}
        aria-hidden="true"
        className="discuss-search-icon"
      />
      <input
        type="search"
        className="discuss-search-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
      />
      {value && (
        <button
          type="button"
          className="discuss-search-clear"
          onClick={() => onChange("")}
          aria-label="Clear search"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
