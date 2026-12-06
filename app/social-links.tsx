"use client";
import { ArrowUpRight } from "lucide-react";
import type { Settings } from "@/lib/content";
import { getSocialLinks, type SocialKey } from "@/lib/social";

function SocialPlatformIcon({ platform }: { platform: SocialKey }) {
  const common = {
    width: 15,
    height: 15,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.85,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    focusable: false as const,
    className: "social-platform-icon",
  };

  switch (platform) {
    case "githubUrl":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05A9.36 9.36 0 0 1 12 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z" />
        </svg>
      );
    case "youtubeUrl":
      return (
        <svg {...common}>
          <rect x="2.5" y="5.5" width="19" height="13" rx="3.5" />
          <path d="M10.25 9.5 15 12l-4.75 2.5v-5Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "instagramUrl":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "whatsappUrl":
      return (
        <svg {...common}>
          <path d="M20.5 11.7a8.5 8.5 0 0 1-12.5 7.5L3.5 20.5l1.3-4.3a8.5 8.5 0 1 1 15.7-4.5Z" />
          <path d="M9.4 9.2c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.5-.1.7l-.5.6c.5.9 1.3 1.7 2.2 2.2l.6-.5c.2-.2.5-.2.7-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3 0 .5-.4.7-.6.3-1.8.4-3.3-.3a8.3 8.3 0 0 1-3.7-3.7c-.7-1.5-.6-2.7-.3-3.3Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "facebookUrl":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M13.5 21v-7.7h2.6l.4-3h-3V8.4c0-.9.3-1.5 1.5-1.5h1.6V4.2c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.1H7.6v3h2.6V21h3.3Z" />
        </svg>
      );
    case "tiktokUrl":
      return (
        <svg {...common}>
          <path d="M14 4v10.2a3.3 3.3 0 1 1-2.3-3.15" />
          <path d="M14 6.5c1.1 1.6 2.8 2.6 5 2.7" />
        </svg>
      );
    case "linkedinUrl":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="3.5" />
          <path d="M8 10.5v6" />
          <circle cx="8" cy="7.5" r="0.9" fill="currentColor" stroke="none" />
          <path d="M11.5 16.5v-6m0 2.2a2.4 2.4 0 0 1 4.5 1.1v2.7" />
        </svg>
      );
    case "xUrl":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M17.9 3.5h2.9l-6.3 7.2L22 20.5h-5.8l-4.5-6-5.2 6H3.6l6.7-7.7L3.1 3.5H9l4.1 5.5 4.8-5.5Zm-1 15.3h1.6L8.2 5.1H6.5l10.4 13.7Z" />
        </svg>
      );
    case "discordUrl":
      return (
        <svg {...common}>
          <path d="M8.5 7.5a12.5 12.5 0 0 1 7 0l.8-1.5c1.9.6 3.3 1.7 4.2 3.3.7 2.2.9 4.7.5 7.4a10.2 10.2 0 0 1-3.8 1.9l-.9-1.5m-8.6 0-.9 1.5A10.2 10.2 0 0 1 3 16.7c-.4-2.7-.2-5.2.5-7.4.9-1.6 2.3-2.7 4.2-3.3l.8 1.5" />
          <circle cx="9.5" cy="13" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="13" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

export function SocialLinks({
  settings,
  variant,
}: {
  settings: Settings;
  variant: "footer" | "contact";
}) {
  const links = getSocialLinks(settings);
  if (links.length === 0) return null;

  const brand = settings.name?.trim() || "Aur Labs";
  const headingId = variant === "footer" ? "footer-follow-heading" : "contact-follow-heading";
  const listClass = variant === "footer" ? "footer-social" : "contact-socials";

  return (
    <section
      className={`social-block social-block-${variant}`}
      aria-labelledby={headingId}
    >
      <h3 id={headingId} className="social-heading">
        Follow {brand}
      </h3>
      <p className="social-copy">
        Follow {brand} for product demos, release notes, and new tools.
      </p>
      <ul className={listClass}>
        {links.map((item) => (
          <li key={item.key}>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Follow ${brand} on ${item.label} (opens in a new tab)`}
            >
              <SocialPlatformIcon platform={item.key} />
              <span>{item.label}</span>
              <ArrowUpRight size={variant === "footer" ? 12 : 13} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
