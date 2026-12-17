import { useEffect, useId, useMemo, useState } from "react";
import { Check, Search, UserPlus, X } from "lucide-react";
import { userApi } from "../api/users.js";
import "./PeopleTagInput.css";

const MAX_PEOPLE = 10;
const EMPTY_PEOPLE = [];

const avatarFor = (person) =>
  person?.avatarUrl ||
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    person?.displayName || person?.username || "user"
  )}&background=af6a51&color=fff`;

const extractUsers = (response) => {
  const data = response?.data ?? response;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.users)) return data.users;
  return [];
};

export default function PeopleTagInput({
  id,
  account,
  token,
  selected = [],
  onChange,
  disabled = false
}) {
  const fallbackId = useId();
  const inputId = id || fallbackId;
  const viewerId = account?.id ?? "";
  const viewerUsername = account?.username ?? "";
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const listKey =
    viewerUsername && token
      ? `${viewerId}:${viewerUsername}:${token}:${reloadKey}`
      : "";
  const [peopleState, setPeopleState] = useState({
    key: "",
    people: [],
    error: ""
  });
  const loading = Boolean(listKey) && peopleState.key !== listKey;
  const people = peopleState.key === listKey ? peopleState.people : EMPTY_PEOPLE;
  const loadError = loading ? "" : peopleState.error;

  useEffect(() => {
    if (!viewerUsername || !token) return undefined;

    let active = true;
    const requestKey = `${viewerId}:${viewerUsername}:${token}:${reloadKey}`;

    Promise.all([
      userApi.getFollowing(viewerUsername, token),
      userApi.getFollowers(viewerUsername, token)
    ])
      .then(([followingRes, followersRes]) => {
        if (!active) return;

        const merged = new Map();
        const selfId = String(viewerId);
        const selfUsername = viewerUsername.trim().toLowerCase();

        const addPerson = (person) => {
          const personId = String(person?.id ?? "");
          const personUsername = String(person?.username ?? "").trim().toLowerCase();
          if (!personId && !personUsername) return;
          if (personId && personId === selfId) return;
          if (personUsername && personUsername === selfUsername) return;

          const key = personId || personUsername;
          if (!merged.has(key)) merged.set(key, person);
        };

        extractUsers(followingRes).forEach(addPerson);
        extractUsers(followersRes).forEach(addPerson);

        setPeopleState({
          key: requestKey,
          people: [...merged.values()],
          error: ""
        });
      })
      .catch((error) => {
        if (!active) return;
        setPeopleState({
          key: requestKey,
          people: [],
          error:
            error?.message ||
            "Couldn't load your followers and following. Try again."
        });
      });

    return () => {
      active = false;
    };
  }, [viewerId, viewerUsername, token, reloadKey]);

  const selectedIds = useMemo(
    () => new Set(selected.map((person) => String(person?.id ?? ""))),
    [selected]
  );

  const filteredPeople = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return people;

    return people.filter((person) => {
      const name = String(person?.displayName ?? "").toLowerCase();
      const username = String(person?.username ?? "").toLowerCase();
      return name.includes(q) || username.includes(q);
    });
  }, [people, query]);

  const togglePerson = (person) => {
    if (disabled) return;

    const personId = String(person?.id ?? "");
    if (!personId) return;

    if (selectedIds.has(personId)) {
      onChange(
        selected.filter((item) => String(item?.id ?? "") !== personId)
      );
      setNotice("");
      return;
    }

    if (selected.length >= MAX_PEOPLE) {
      setNotice(`You can tag up to ${MAX_PEOPLE} people per post.`);
      return;
    }

    onChange([...selected, person]);
    setNotice("");
  };

  return (
    <div className={`people-tag-input ${disabled ? "is-disabled" : ""}`}>
      {selected.length > 0 && (
        <div className="people-tag-selected" aria-label="Tagged people">
          {selected.map((person) => {
            const personId = String(person?.id ?? person?.username ?? "");
            const label = person?.displayName || person?.username || "Writer";

            return (
              <span className="people-tag-chip" key={personId}>
                <img
                  src={avatarFor(person)}
                  alt=""
                  className="people-tag-chip-avatar"
                />
                <span className="people-tag-chip-name">{label}</span>
                <button
                  type="button"
                  className="people-tag-chip-remove"
                  onClick={() => togglePerson(person)}
                  disabled={disabled}
                  aria-label={`Remove ${label}`}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="people-tag-search">
        <Search size={15} aria-hidden="true" className="people-tag-search-icon" />
        <input
          id={inputId}
          type="search"
          className="people-tag-search-field"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search your followers and following…"
          disabled={disabled || loading}
          autoComplete="off"
          aria-label="Search people to tag"
        />
      </div>

      {notice && (
        <p className="people-tag-notice" role="status">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="people-tag-state">
          Loading your followers and following…
        </p>
      ) : loadError ? (
        <div className="people-tag-error" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="link-btn"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            Try again
          </button>
        </div>
      ) : people.length === 0 ? (
        <p className="people-tag-state">
          Follow writers or gain followers to tag people here.
        </p>
      ) : filteredPeople.length === 0 ? (
        <p className="people-tag-state">
          No one matches &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        <ul className="people-tag-list" aria-label="People you can tag">
          {filteredPeople.map((person) => {
            const personId = String(person?.id ?? "");
            const label = person?.displayName || person?.username || "Writer";
            const isSelected = selectedIds.has(personId);

            return (
              <li key={personId}>
                <button
                  type="button"
                  className={`people-tag-option ${
                    isSelected ? "is-selected" : ""
                  }`}
                  onClick={() => togglePerson(person)}
                  disabled={disabled}
                  aria-pressed={isSelected}
                  title={isSelected ? `Remove ${label}` : `Tag ${label}`}
                >
                  <img
                    src={avatarFor(person)}
                    alt=""
                    className="people-tag-option-avatar"
                    loading="lazy"
                  />
                  <span className="people-tag-option-info">
                    <span className="people-tag-option-name">{label}</span>
                    <span className="people-tag-option-handle">
                      @{person?.username}
                    </span>
                  </span>
                  <span className="people-tag-option-mark" aria-hidden="true">
                    {isSelected ? (
                      <Check size={15} />
                    ) : (
                      <UserPlus size={15} />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="people-tag-meta">
        <span>Choose from people you follow and your followers.</span>
        <span className="people-tag-count" aria-live="polite">
          {selected.length}/{MAX_PEOPLE}
        </span>
      </div>
    </div>
  );
}
