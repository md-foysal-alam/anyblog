import { Link } from "react-router-dom";

export default function AuthBrand({ className = "" }) {
  return (
    <Link className={`auth-brand ${className}`.trim()} to="/" aria-label="anyBlog home">
      any<span>Blog</span>
    </Link>
  );
}
