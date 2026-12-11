import Link from "next/link";
import { Mark } from "./visuals";
import "./public-theme.css";

export default function NotFound() {
  return (
    <div className="public-site status-shell">
      <header className="site-header">
        <div className="header-inner">
          <Link href="/" className="brand" aria-label="Aur Labs home">
            <Mark />
            <span>Aur Labs</span>
          </Link>
          <nav aria-label="Main navigation">
            <Link href="/products">Products</Link>
            <Link href="/discovery">Discovery</Link>
            <Link href="/journal">Journal</Link>
            <Link href="/research">Research</Link>
            <Link href="/columns">Columns</Link>
            <Link href="/contact">Contact</Link>
          </nav>
          <Link className="button light small-button status-header-cta" href="/products">
            Explore tools ↗
          </Link>
        </div>
      </header>
      <main className="not-found">
        <span className="eyebrow">404 / A LITTLE OFF THE PATH</span>
        <h1>
          This corner of
          <br />
          the lab is empty.
        </h1>
        <p>The page may have moved, or the link may need a second look.</p>
        <div className="status-actions">
          <Link className="button orange" href="/">
            Back to the lab ↗
          </Link>
          <Link href="/products" className="button light">
            Explore our tools
          </Link>
          <Link href="/journal" className="text-link">
            Read the Journal →
          </Link>
        </div>
      </main>
      <footer className="site-footer status-footer">
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Aur Labs. Built with care. Made for everyone.</span>
          <div>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/contact">Contact</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
