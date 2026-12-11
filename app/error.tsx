"use client";
import Link from "next/link";
import { Mark } from "./visuals";
import "./public-theme.css";

export default function ErrorPage({ reset }: { reset: () => void }) {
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
          <Link className="button light small-button status-header-cta" href="/">
            Home ↗
          </Link>
        </div>
      </header>
      <main className="not-found">
        <span className="eyebrow">A SMALL HICCUP IN THE LAB</span>
        <h1>
          Let’s try that
          <br />
          one more time.
        </h1>
        <p>Something prevented this page from loading. Please retry, or return to the home page.</p>
        <div className="status-actions">
          <button type="button" className="button orange" onClick={reset}>
            Try again ↗
          </button>
          <Link className="button light" href="/">
            Back to the lab
          </Link>
          <Link className="text-link" href="/contact">
            Report an issue →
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
