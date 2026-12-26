import AuthBrand from "./AuthBrand.jsx";
import AuthHelp from "./AuthHelp.jsx";

/**
 * Shared auth screen layout: brand + sentence on the left, the auth form in a
 * white card on the right. The left column is hidden on small screens.
 */
export default function AuthLayout({ tagline, children }) {
  return (
    <main className="auth-page auth-login-page">
      <div className="auth-login-layout">
        <section className="auth-login-intro">
          <AuthBrand />
          <p>{tagline}</p>
        </section>
        <div className="auth-side">
          <AuthHelp />
          {children}
        </div>
      </div>
    </main>
  );
}
