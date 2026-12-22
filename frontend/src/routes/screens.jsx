import { Component, useState } from "react";
import { Link } from "react-router-dom";
import Header from "../Components/Header.jsx";
import PageLoader from "../Components/PageLoader.jsx";
import usePageMeta from "../hooks/usePageMeta.js";
import { logger } from "../utils/logger.js";

export function Splash() {
  return (
    <>
      <Header />
      <main className="app-guard-loading">
        <PageLoader label="Loading your account…" />
      </main>
    </>
  );
}

export function NotFound() {
  usePageMeta({
    title: "Page not found",
    description: "The page you are looking for does not exist on anyBlog.",
    noindex: true,
    path: "/404",
  });

  return (
    <>
      <Header />
      <main className="app-guard-error center">
        <div className="card center-text">
          <h1 className="app-state-title">Page not found</h1>
          <p className="muted">The page you're looking for doesn't exist.</p>
          <Link to="/" className="btn btn-primary block">
            Go to Home
          </Link>
        </div>
      </main>
    </>
  );
}

export function AccountLoadError({ message, onRetry }) {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <>
      <Header />
      <main className="app-guard-error center">
        <div className="card center-text">
          <h1 className="app-state-title">Couldn't load your account</h1>
          <p className="muted">{message || "Please check your connection."}</p>
          <button
            type="button"
            className="btn btn-primary block"
            onClick={handleRetry}
            disabled={retrying}
          >
            {retrying ? "Retrying…" : "Retry"}
          </button>
        </div>
      </main>
    </>
  );
}

export function RouteLoading() {
  return (
    <>
      <Header />
      <main className="app-route-loading">
        <PageLoader label="Loading page…" />
      </main>
    </>
  );
}

export class RouteErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    logger.error("Page failed to load:", error, info);
  }

  componentDidUpdate(previousProps) {
    if (
      previousProps.resetKey !== this.props.resetKey &&
      this.state.error
    ) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <>
        <Header />
        <main className="app-guard-error center">
          <div className="card center-text">
            <h1 className="app-state-title">This page couldn't load</h1>
            <p className="muted">
              Check your connection and reload the page to try again.
            </p>
            <div className="app-route-error-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                Reload page
              </button>
              <Link
                to="/"
                className="btn btn-ghost"
                onClick={() => this.setState({ error: null })}
              >
                Go to Home
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }
}
