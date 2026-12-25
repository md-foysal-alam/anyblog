import { Link } from "react-router-dom";
import { Droplet, Phone, Search } from "lucide-react";
import Header from "../../Components/Header.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { BLOOD_GROUPS } from "../../api/users.js";
import { buildProfilePath } from "../../api/postUrl.js";
import usePageMeta from "../../hooks/usePageMeta.js";
import { getAvatarUrl as avatarFor } from "../../utils/avatar.js";
import useFindBlood from "./hooks/useFindBlood.js";
import "./FindBlood.css";

const TABS = [
  { value: "all", label: "Everyone" },
  { value: "following", label: "Following" },
  { value: "followers", label: "Followers" },
];

export default function FindBlood() {
  usePageMeta({
    title: "Find Blood",
    description:
      "Find the blood groups of people you follow and people who follow you on anyBlog — private to your connections.",
    path: "/findblood",
  });

  const { account, token, loading: authLoading } = useAuth();
  const signedIn = Boolean(account && token);

  const findBlood = useFindBlood({
    open: signedIn,
    token,
  });

  const {
    people,
    total,
    counts,
    loading,
    error,
    tab,
    setTab,
    group,
    setGroup,
    query,
    setQuery,
    reload,
  } = findBlood;

  return (
    <>
      <Header />
      <main className="container find-blood-page">
        <section className="find-blood-head">
          <div className="find-blood-head-copy">
            <span className="find-blood-kicker">
              <Droplet size={15} aria-hidden="true" />
              Emergency contacts
            </span>
            <h1>Find blood</h1>
            <p className="muted">
              Blood groups of people you follow and people who follow you —
              nobody else.
            </p>
          </div>
          <Link to="/" className="btn btn-ghost btn-sm">
            Back to feed
          </Link>
        </section>

        {authLoading ? (
          <PageLoader label="Checking your account…" />
        ) : !signedIn ? (
          <section className="card find-blood-guest">
            <span className="find-blood-guest-icon">
              <Droplet size={26} aria-hidden="true" />
            </span>
            <h2>Sign in to find blood</h2>
            <p className="muted">
              For privacy, blood groups are only shown for your followers and
              the people you follow.
            </p>
            <Link
              to="/signin"
              state={{ from: "/findblood" }}
              className="btn btn-primary"
            >
              Sign in
            </Link>
          </section>
        ) : (
          <section
            className="find-blood-panel"
            aria-label="Blood groups of your followers and following"
          >
            <div className="find-blood-controls">
              <label className="find-blood-search">
                <Search aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name or @username"
                  aria-label="Search your followers and following"
                />
              </label>

              <div
                className="find-blood-tabs"
                role="tablist"
                aria-label="Connection type"
              >
                {TABS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.value}
                    className={`find-blood-tab ${
                      tab === item.value ? "active" : ""
                    }`}
                    onClick={() => setTab(item.value)}
                  >
                    {item.label}
                    <em>{counts?.[item.value] ?? 0}</em>
                  </button>
                ))}
              </div>

              <div
                className="find-blood-groups"
                role="group"
                aria-label="Filter by blood group"
              >
                <button
                  type="button"
                  className={`find-blood-chip ${group === "" ? "active" : ""}`}
                  onClick={() => setGroup("")}
                  aria-pressed={group === ""}
                >
                  All groups
                </button>
                {BLOOD_GROUPS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`find-blood-chip ${
                      group === item ? "active" : ""
                    }`}
                    onClick={() => setGroup(group === item ? "" : item)}
                    aria-pressed={group === item}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="find-blood-state">
                <PageLoader label="Loading your followers and following…" />
              </div>
            ) : error ? (
              <div className="find-blood-state find-blood-error">
                <p>{error}</p>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={reload}
                >
                  Try again
                </button>
              </div>
            ) : total === 0 ? (
              <div className="find-blood-state">
                <p className="muted">
                  Follow writers or gain followers to see their blood groups
                  here.
                </p>
              </div>
            ) : (
              <>
                <p className="find-blood-count">
                  Showing {people.length} of {total}{" "}
                  {total === 1 ? "connection" : "connections"} ·{" "}
                  {counts.withBloodGroup} with a blood group set
                </p>

                {people.length === 0 ? (
                  <div className="find-blood-state">
                    <p className="muted">
                      {group
                        ? `Nobody in your followers or following has blood group ${group}.`
                        : "No connections match your search."}
                    </p>
                  </div>
                ) : (
                  <ul className="find-blood-grid">
                    {people.map((person) => (
                      <li key={person.id}>
                        <Link
                          className="find-blood-card"
                          to={buildProfilePath(person.username) || "/"}
                        >
                          <img
                            className="find-blood-avatar"
                            src={avatarFor(person)}
                            alt=""
                            loading="lazy"
                          />

                          <span className="find-blood-person">
                            <strong className="find-blood-name">
                              {person.displayName || person.username}
                            </strong>
                            <small className="find-blood-handle">
                              @{person.username}
                            </small>
                            <span className="find-blood-relation">
                              {person.isFollowing && (
                                <span className="find-blood-rel">
                                  Following
                                </span>
                              )}
                              {person.isFollower && (
                                <span className="find-blood-rel">
                                  Follower
                                </span>
                              )}
                              {person.phoneNumber && (
                                <span className="find-blood-phone">
                                  <Phone size={11} aria-hidden="true" />
                                  {person.phoneNumber}
                                </span>
                              )}
                            </span>
                          </span>

                          <span
                            className={`find-blood-group ${
                              person.bloodGroup ? "" : "unset"
                            }`}
                            title={
                              person.bloodGroup
                                ? `Blood group ${person.bloodGroup}`
                                : "Blood group not set"
                            }
                          >
                            {person.bloodGroup ? (
                              <>
                                <Droplet aria-hidden="true" />
                                {person.bloodGroup}
                              </>
                            ) : (
                              "Not set"
                            )}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        )}
      </main>
    </>
  );
}
