import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import Header from "../../Components/Header.jsx";
import PageLoader from "../../Components/PageLoader.jsx";
import { groupsApi } from "../../api/groups.js";
import { useAuth } from "../../context/AuthContext.jsx";
import usePageMeta from "../../hooks/usePageMeta.js";
import "./PaidGroupLanding.css";

const hasAccess = (status) => status === "active" || status === "owner";

export default function PaidGroupLanding({ fallback: Fallback }) {
  const { slug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [group, setGroup] = useState(null);
  const [isPaidGroup, setIsPaidGroup] = useState(false);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [course, setCourse] = useState(null);
  const [activeVideo, setActiveVideo] = useState(null);
  const [streamError, setStreamError] = useState("");
  const [wallet, setWallet] = useState(null);
  const [nextPrice, setNextPrice] = useState("");

  useEffect(() => {
    let current = true;
    setLoading(true);

    groupsApi
      .paidPreview(slug, token)
      .then((result) => {
        if (!current) return;
        const preview = result?.data;
        if (preview?.currentPriceBdt) {
          setGroup(preview);
          setIsPaidGroup(true);
        } else {
          setGroup(null);
          setIsPaidGroup(false);
        }
      })
      .catch(() => {
        if (current) {
          setGroup(null);
          setIsPaidGroup(false);
        }
      })
      .finally(() => {
        if (current) setLoading(false);
      });

    return () => {
      current = false;
    };
  }, [slug, token]);

  useEffect(() => {
    if (!token || !group?.id || !hasAccess(group.membershipStatus)) return undefined;
    let current = true;

    groupsApi
      .paidContent(group.id, token)
      .then((result) => {
        if (current) setCourse(result?.data || null);
      })
      .catch(() => {
        if (current) setCourse(null);
      });

    return () => {
      current = false;
    };
  }, [group?.id, group?.membershipStatus, token]);

  useEffect(() => {
    if (!token || group?.membershipStatus !== "owner") return undefined;
    let current = true;

    groupsApi
      .paidWallet(token)
      .then((result) => {
        if (current) setWallet(result?.data || null);
      })
      .catch(() => {
        if (current) setWallet(null);
      });

    return () => {
      current = false;
    };
  }, [group?.membershipStatus, token]);

  usePageMeta({
    title: group?.name || "Paid group",
    description:
      group?.tagline || group?.description || "Join this paid group on anyBlog.",
    path: `/groups/${encodeURIComponent(slug || "")}`,
    image: group?.coverUrl || undefined,
    enabled: isPaidGroup,
  });

  if (loading) return <PageLoader />;
  if (!isPaidGroup || !group) return <Fallback />;

  const join = async () => {
    if (!token) {
      navigate("/signin", {
        state: { from: `${location.pathname}?checkout=1` },
      });
      return;
    }
    if (hasAccess(group.membershipStatus)) {
      setNotice("You already have access to this group.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await groupsApi.paidCheckout(group.id, phone, token);
      if (!result?.data?.providerReady) {
        setError(
          "Checkout is not available yet because the bKash merchant is not configured. Your price snapshot was saved; please try again after payment setup.",
        );
      } else {
        setNotice("Checkout is ready. Complete payment in the bKash flow to receive access.");
      }
    } catch (requestError) {
      setError(requestError.message || "Could not start checkout.");
    } finally {
      setBusy(false);
    }
  };

  const play = async (video) => {
    setStreamError("");
    try {
      const result = await groupsApi.paidVideoStream(group.id, video.id, token);
      setActiveVideo({ ...video, ...result?.data });
    } catch (requestError) {
      setStreamError(requestError.message || "Could not open this video.");
    }
  };

  const updatePrice = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const priceBdt = Number(nextPrice);
      const result = await groupsApi.updatePaidPrice(group.id, priceBdt, token);
      setGroup((current) => ({
        ...current,
        currentPriceBdt: result?.data?.priceBdt ?? priceBdt,
      }));
      setNextPrice("");
      setNotice("Your price for future members has been updated.");
    } catch (requestError) {
      setError(requestError.message || "Could not update price.");
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard?.writeText(window.location.href);
      setNotice("Group link copied.");
    } catch {
      setError("Could not copy the group link.");
    }
  };

  return (
    <>
      <Header />
      <main className="paid-group-page page-container">
        <header className="paid-group-hero">
          {group.coverUrl ? (
            <img className="paid-group-cover" src={group.coverUrl} alt="" />
          ) : (
            <div className="paid-group-cover paid-group-cover-placeholder" aria-hidden="true" />
          )}
          <div className="paid-group-hero-copy">
            <p className="paid-group-eyebrow">
              Paid community <span aria-hidden="true">·</span> by{" "}
              {group.creatorName || group.creatorUsername}
            </p>
            <h1>{group.name}</h1>
            {group.tagline && <p className="paid-group-tagline">{group.tagline}</p>}
            <div className="paid-group-stats" aria-label="Group details">
              <strong>৳{group.currentPriceBdt}</strong>
              <span>one-time</span>
              <span>{group.videoCount} videos</span>
              <span>{group.memberCount} members</span>
            </div>
          </div>
        </header>

        <div className="paid-group-layout">
          <section className="paid-group-main card">
            <h2>About this group</h2>
            <p>{group.description || "Explore the lessons and community included with membership."}</p>

            <section className="paid-group-section" aria-labelledby="paid-outline-title">
              <h2 id="paid-outline-title">Course outline</h2>
              {group.playlists?.length ? (
                <ul className="paid-group-playlists">
                  {group.playlists.map((playlist) => (
                    <li key={playlist.id}>
                      <span>{playlist.title}</span>
                      <span className="muted">{playlist.videoCount} videos</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Playlist details coming soon.</p>
              )}
            </section>

            {group.previewVideos?.length > 0 && (
              <section className="paid-group-section" aria-labelledby="paid-preview-title">
                <h2 id="paid-preview-title">Free previews</h2>
                <ul className="paid-group-preview-list">
                  {group.previewVideos.map((video) => (
                    <li key={video.id}>{video.title}</li>
                  ))}
                </ul>
              </section>
            )}

            {hasAccess(group.membershipStatus) && (
              <section className="paid-group-section" aria-labelledby="paid-content-title">
                <h2 id="paid-content-title">Your member content</h2>
                {group.roomId && (
                  <Link className="btn btn-secondary" to={`/discuss/${encodeURIComponent(group.roomId)}`}>
                    Open member Discuss room
                  </Link>
                )}
                <div className="paid-group-player-layout">
                  <div className="paid-group-player-wrap">
                    {activeVideo ? (
                      <>
                        <video className="paid-group-player" controls autoPlay src={activeVideo.url} />
                        <span className="paid-group-watermark">{course?.watermark}</span>
                      </>
                    ) : (
                      <div className="paid-group-player-empty">Choose a lesson to start watching.</div>
                    )}
                  </div>
                  <aside className="paid-group-course-list" aria-label="Your playlists">
                    {course?.playlists?.map((playlist) => (
                      <section key={playlist.id}>
                        <h3>{playlist.title}</h3>
                        {playlist.videos.map((video) => (
                          <button
                            key={video.id}
                            type="button"
                            className="paid-group-video-button"
                            onClick={() => play(video)}
                          >
                            {video.title}
                          </button>
                        ))}
                      </section>
                    ))}
                  </aside>
                </div>
                {streamError && <p className="alert alert-error" role="alert">{streamError}</p>}
              </section>
            )}
          </section>

          <aside className="paid-group-sidebar">
            {group.membershipStatus === "owner" && (
              <section className="card paid-group-owner-card">
                <h2>Creator settings</h2>
                <form className="paid-group-price-form" onSubmit={updatePrice}>
                  <label htmlFor="paid-group-price">Price for future members (BDT)</label>
                  <input
                    id="paid-group-price"
                    type="number"
                    min="1"
                    step="1"
                    value={nextPrice}
                    onChange={(event) => setNextPrice(event.target.value)}
                    required
                  />
                  <button className="btn btn-secondary" disabled={!nextPrice}>Update price</button>
                </form>
                <p>Pending: ৳{wallet?.pendingBalanceBdt ?? 0}</p>
                <p>Available: ৳{wallet?.availableBalanceBdt ?? 0}</p>
                {wallet?.entries?.length > 0 && (
                  <ul className="paid-group-ledger">
                    {wallet.entries.slice(0, 5).map((entry) => (
                      <li key={entry.id}>{entry.kind}: ৳{entry.amountBdt}</li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {!hasAccess(group.membershipStatus) && (
              <section className="card paid-group-join-card">
                <h2>Get lifetime access</h2>
                <p>Join once to unlock the full course and member community.</p>
                {token ? (
                  <label htmlFor="paid-group-phone">
                    Phone number for bKash
                    <input
                      id="paid-group-phone"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="01XXXXXXXXX"
                      inputMode="tel"
                    />
                  </label>
                ) : (
                  <p>
                    <Link to="/signup" state={{ from: `${location.pathname}?checkout=1` }}>
                      Create an account
                    </Link>{" "}
                    or sign in to continue.
                  </p>
                )}
                <button
                  type="button"
                  className="btn btn-primary paid-group-join-button"
                  disabled={busy || (Boolean(token) && !phone.trim())}
                  onClick={join}
                >
                  {busy ? "Preparing checkout…" : `Join group · ৳${group.currentPriceBdt}`}
                </button>
              </section>
            )}

            {hasAccess(group.membershipStatus) && (
              <p className="alert alert-success">You have lifetime access to this group.</p>
            )}
            {error && <p className="alert alert-error" role="alert">{error}</p>}
            {notice && <p className="alert alert-success" role="status">{notice}</p>}
            <button type="button" className="btn btn-ghost paid-group-copy-button" onClick={copyLink}>
              Copy group link
            </button>
          </aside>
        </div>
      </main>
    </>
  );
}
