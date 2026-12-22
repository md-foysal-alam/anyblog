import { Component } from "react";
import { logger } from "../utils/logger.js";

/**
 * Last-resort boundary around the whole application. Catches errors thrown by
 * providers or the router shell that the route-level boundary cannot see.
 */
export default class AppErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    logger.error("Application failed to render:", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <main className="center" role="alert">
        <div className="card center-text">
          <h1 className="app-state-title">Something went wrong</h1>
          <p className="muted">
            An unexpected error interrupted anyBlog. Reload the page to try
            again.
          </p>
          <div className="app-route-error-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              Reload page
            </button>
            <a href="/" className="btn btn-ghost">
              Go to Home
            </a>
          </div>
        </div>
      </main>
    );
  }
}
