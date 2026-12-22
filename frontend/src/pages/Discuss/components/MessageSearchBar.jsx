import { Search } from "lucide-react";

export default function MessageSearchBar({
  value,
  onChange,
  chatName,
  resultCount,
  hasQuery,
  loading = false,
}) {
  return (
    <div className="discuss-chat-search">
      <Search size={15} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={`Search in ${chatName}`}
        aria-label="Search messages in this chat"
        autoFocus
      />
      {hasQuery && (
        <span className="discuss-chat-search-count" role="status">
          {loading ? "Searching…" : `${resultCount} found`}
        </span>
      )}
    </div>
  );
}
