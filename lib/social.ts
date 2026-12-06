import type { Settings } from "./content";

export const SOCIAL_KEYS = [
  "githubUrl",
  "youtubeUrl",
  "instagramUrl",
  "whatsappUrl",
  "facebookUrl",
  "tiktokUrl",
  "linkedinUrl",
  "xUrl",
  "discordUrl",
] as const;

export type SocialKey = (typeof SOCIAL_KEYS)[number];

export type SocialPlatformMeta = {
  key: SocialKey;
  label: string;
  adminLabel: string;
  placeholder: string;
  hint: string;
  hosts: readonly string[];
};

export const SOCIAL_PLATFORMS: readonly SocialPlatformMeta[] = [
  {
    key: "githubUrl",
    label: "GitHub",
    adminLabel: "GitHub URL (optional)",
    placeholder: "https://github.com/B-max12/aurlabs-complete-site",
    hint: "Public GitHub organization or repository HTTPS URL on github.com.",
    hosts: ["github.com", "www.github.com"],
  },
  {
    key: "youtubeUrl",
    label: "YouTube",
    adminLabel: "YouTube channel URL (optional)",
    placeholder: "https://www.youtube.com/@aurlabs",
    hint: "Public YouTube channel URL (/@handle, /channel/..., /c/..., or /user/...). Do not use Studio or video links.",
    hosts: ["youtube.com", "www.youtube.com", "m.youtube.com"],
  },
  {
    key: "instagramUrl",
    label: "Instagram",
    adminLabel: "Instagram URL (optional)",
    placeholder: "https://www.instagram.com/aur_labs/",
    hint: "Public Instagram profile URL on instagram.com. Do not use post or reel URLs.",
    hosts: ["instagram.com", "www.instagram.com"],
  },
  {
    key: "whatsappUrl",
    label: "WhatsApp Channel",
    adminLabel: "WhatsApp Channel URL (optional)",
    placeholder: "https://whatsapp.com/channel/...",
    hint: "Public WhatsApp Channel URL (https://whatsapp.com/channel/...). Group invites and chat links are rejected.",
    hosts: ["whatsapp.com", "www.whatsapp.com"],
  },
  {
    key: "facebookUrl",
    label: "Facebook",
    adminLabel: "Facebook Page URL (optional)",
    placeholder: "https://www.facebook.com/people/Aur-Labs/...",
    hint: "Public Facebook Page URL on facebook.com or fb.com. Do not use Business Suite, admin, or post links.",
    hosts: ["facebook.com", "www.facebook.com", "m.facebook.com", "fb.com", "www.fb.com"],
  },
  {
    key: "tiktokUrl",
    label: "TikTok",
    adminLabel: "TikTok URL (optional)",
    placeholder: "https://www.tiktok.com/@open.dot1",
    hint: "Confirmed public TikTok profile URL starting with /@. Do not use individual video links.",
    hosts: ["tiktok.com", "www.tiktok.com", "m.tiktok.com"],
  },
  {
    key: "linkedinUrl",
    label: "LinkedIn",
    adminLabel: "LinkedIn Company Page URL (optional)",
    placeholder: "https://www.linkedin.com/company/...",
    hint: "Confirmed public LinkedIn Company Page URL (/company/...). Leave blank if unavailable; do not use admin or personal links.",
    hosts: ["linkedin.com", "www.linkedin.com"],
  },
  {
    key: "xUrl",
    label: "X",
    adminLabel: "X / Twitter URL (optional)",
    placeholder: "https://x.com/handle",
    hint: "Public X / Twitter profile URL on x.com or twitter.com.",
    hosts: ["x.com", "www.x.com", "twitter.com", "www.twitter.com"],
  },
  {
    key: "discordUrl",
    label: "Discord",
    adminLabel: "Discord community URL (optional)",
    placeholder: "https://discord.gg/...",
    hint: "Public Discord invite URL on discord.gg or discord.com/invite/...",
    hosts: ["discord.gg", "discord.com", "www.discord.com"],
  },
] as const;

export const SOCIAL_PLATFORM_MAP: Record<SocialKey, SocialPlatformMeta> = Object.fromEntries(
  SOCIAL_PLATFORMS.map((p) => [p.key, p])
) as Record<SocialKey, SocialPlatformMeta>;

/**
 * Verified official Aur Labs public destinations.
 * LinkedIn remains intentionally blank until a public Aur Labs Company Page URL exists.
 */
export const VERIFIED_SOCIAL_DEFAULTS: Record<SocialKey, string> = {
  githubUrl: "https://github.com/B-max12/aurlabs-complete-site",
  youtubeUrl: "https://www.youtube.com/@aurlabs",
  instagramUrl: "https://www.instagram.com/aur_labs/",
  whatsappUrl: "https://whatsapp.com/channel/0029Vb9SqTH5Ui2cFCzFxU3y",
  facebookUrl: "https://www.facebook.com/people/Aur-Labs/61596970122791/",
  tiktokUrl: "https://www.tiktok.com/@open.dot1",
  linkedinUrl: "",
  xUrl: "",
  discordUrl: "",
};

const GITHUB_DISALLOWED_FIRST = new Set([
  "login",
  "signup",
  "join",
  "settings",
  "search",
  "explore",
  "marketplace",
  "notifications",
  "sessions",
  "account",
  "admin",
]);

const INSTAGRAM_DISALLOWED_FIRST = new Set([
  "p",
  "reel",
  "reels",
  "stories",
  "explore",
  "accounts",
  "direct",
  "about",
  "developer",
  "legal",
  "tv",
  "sharer",
]);

const FACEBOOK_DISALLOWED_FIRST = new Set([
  "sharer",
  "sharer.php",
  "share",
  "login",
  "login.php",
  "settings",
  "business",
  "ads",
  "watch",
  "reel",
  "reels",
  "groups",
  "events",
  "marketplace",
  "dialog",
  "help",
  "policies",
  "privacy",
  "bookmarks",
  "messages",
  "notifications",
]);

const FACEBOOK_DISALLOWED_SEGMENTS = new Set([
  "posts",
  "videos",
  "photos",
  "admin",
  "manage",
  "permalink",
  "settings",
  "insights",
]);

const X_DISALLOWED_FIRST = new Set([
  "home",
  "explore",
  "search",
  "notifications",
  "messages",
  "i",
  "intent",
  "share",
  "settings",
  "login",
  "signup",
  "compose",
]);

export type SocialValidationResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

export function validateSocialUrl(key: SocialKey, raw: unknown): SocialValidationResult {
  if (raw === undefined || raw === null) return { ok: true, value: "" };
  if (typeof raw !== "string") {
    return { ok: false, error: "Social URL must be text." };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: "" };
  if (trimmed.length > 2000) {
    return { ok: false, error: "URL is too long (maximum 2000 characters)." };
  }
  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, error: "URL must not contain spaces or control characters." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Enter a complete HTTPS URL." };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Use an HTTPS URL (starting with https://)." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Remove any username or password from the URL." };
  }

  // Guard against raw credentials syntax in authority even if URL parser normalizes empty userinfo
  const authority = trimmed.slice("https://".length).split(/[/?#]/, 1)[0] || "";
  if (authority.includes("@")) {
    return { ok: false, error: "Remove any credentials from the URL." };
  }

  if (parsed.port) {
    return { ok: false, error: "Do not include a custom port number in a social URL." };
  }

  const host = parsed.hostname.toLowerCase();
  const meta = SOCIAL_PLATFORM_MAP[key];
  if (!meta.hosts.includes(host)) {
    return {
      ok: false,
      error: `Use an official ${meta.label} URL on ${meta.hosts[0]}.`,
    };
  }

  const pathname = parsed.pathname;
  const segments = pathname.split("/").filter(Boolean);
  const firstLower = (segments[0] || "").toLowerCase();

  if (segments.length === 0) {
    return { ok: false, error: `Include the public ${meta.label} account path, not just the homepage.` };
  }

  switch (key) {
    case "githubUrl": {
      if (GITHUB_DISALLOWED_FIRST.has(firstLower)) {
        return { ok: false, error: "Use a public GitHub profile, organization, or repository URL." };
      }
      if (segments.some((s) => s.toLowerCase() === "settings" || s.toLowerCase() === "admin")) {
        return { ok: false, error: "Do not use a GitHub settings or admin URL." };
      }
      if (segments.length > 2) {
        return { ok: false, error: "Use a GitHub profile, organization, or repository root URL." };
      }
      return { ok: true, value: trimmed };
    }

    case "youtubeUrl": {
      const validChannel =
        /^\/@[A-Za-z0-9._-]{2,64}\/?$/.test(pathname) ||
        /^\/channel\/[A-Za-z0-9_-]{8,64}\/?$/.test(pathname) ||
        /^\/(?:c|user)\/[A-Za-z0-9._-]{2,64}\/?$/.test(pathname);
      if (!validChannel) {
        return {
          ok: false,
          error: "Use a public YouTube channel URL (/@handle, /channel/..., /c/..., or /user/...).",
        };
      }
      return { ok: true, value: trimmed };
    }

    case "instagramUrl": {
      if (
        segments.length !== 1 ||
        INSTAGRAM_DISALLOWED_FIRST.has(firstLower) ||
        !/^[A-Za-z0-9._]{1,30}$/.test(segments[0])
      ) {
        return { ok: false, error: "Use a public Instagram profile URL (https://www.instagram.com/handle/)." };
      }
      return { ok: true, value: trimmed };
    }

    case "whatsappUrl": {
      if (!/^\/channel\/[A-Za-z0-9_-]{8,128}\/?$/.test(pathname)) {
        return {
          ok: false,
          error: "Use a public WhatsApp Channel URL (https://whatsapp.com/channel/...).",
        };
      }
      return { ok: true, value: trimmed };
    }

    case "facebookUrl": {
      if (FACEBOOK_DISALLOWED_FIRST.has(firstLower)) {
        return { ok: false, error: "Use a public Facebook Page URL, not a login, group, post, or admin link." };
      }
      if (segments.some((s) => FACEBOOK_DISALLOWED_SEGMENTS.has(s.toLowerCase()))) {
        return { ok: false, error: "Use the public Facebook Page URL, not an individual post or admin link." };
      }
      if (firstLower === "profile.php") {
        const id = parsed.searchParams.get("id") || "";
        if (!/^\d{5,30}$/.test(id)) {
          return { ok: false, error: "Facebook profile.php URLs must include a numeric page id." };
        }
        return { ok: true, value: trimmed };
      }
      if (firstLower === "people") {
        if (segments.length !== 3 || !/^\d{5,30}$/.test(segments[2])) {
          return { ok: false, error: "Use a valid public Facebook Page URL." };
        }
        return { ok: true, value: trimmed };
      }
      if (firstLower === "pg") {
        if (segments.length !== 2) {
          return { ok: false, error: "Use the root public Facebook Page URL." };
        }
        return { ok: true, value: trimmed };
      }
      if (segments.length !== 1) {
        return { ok: false, error: "Use the public Facebook Page URL without sub-paths or individual posts." };
      }
      return { ok: true, value: trimmed };
    }

    case "tiktokUrl": {
      if (!/^\/@[A-Za-z0-9._]{1,32}\/?$/.test(pathname)) {
        return { ok: false, error: "Use a public TikTok profile URL (https://www.tiktok.com/@handle)." };
      }
      return { ok: true, value: trimmed };
    }

    case "linkedinUrl": {
      if (!/^\/(?:company|showcase|school)\/[A-Za-z0-9._-]{1,100}\/?$/.test(pathname)) {
        return {
          ok: false,
          error: "Use a public LinkedIn Company Page URL (https://www.linkedin.com/company/...).",
        };
      }
      return { ok: true, value: trimmed };
    }

    case "xUrl": {
      if (
        segments.length !== 1 ||
        X_DISALLOWED_FIRST.has(firstLower) ||
        !/^[A-Za-z0-9_]{1,30}$/.test(segments[0])
      ) {
        return { ok: false, error: "Use a public X / Twitter profile URL (https://x.com/handle)." };
      }
      return { ok: true, value: trimmed };
    }

    case "discordUrl": {
      if (host === "discord.gg") {
        if (!/^\/[A-Za-z0-9_-]{2,64}\/?$/.test(pathname)) {
          return { ok: false, error: "Use a valid Discord invite URL (https://discord.gg/...)." };
        }
        return { ok: true, value: trimmed };
      }
      if (!/^\/invite\/[A-Za-z0-9_-]{2,64}\/?$/.test(pathname)) {
        return { ok: false, error: "Use a valid Discord invite URL (https://discord.com/invite/...)." };
      }
      return { ok: true, value: trimmed };
    }
  }
}

export type SocialLinkItem = {
  key: SocialKey;
  label: string;
  url: string;
};

/**
 * Returns validated, non-empty configured social links in display order.
 * Blank or invalid entries are never returned.
 */
export function getSocialLinks(settings?: Partial<Settings> | null): SocialLinkItem[] {
  if (!settings) return [];
  const out: SocialLinkItem[] = [];
  for (const platform of SOCIAL_PLATFORMS) {
    const raw = settings[platform.key];
    const checked = validateSocialUrl(platform.key, raw);
    if (checked.ok && checked.value) {
      out.push({
        key: platform.key,
        label: platform.label,
        url: checked.value,
      });
    }
  }
  return out;
}

/**
 * Determines whether a validated social URL represents Aur Labs' organization identity
 * suitable for Schema.org Organization.sameAs.
 * Excludes single-repository GitHub URLs under a personal user namespace, Discord invites,
 * individual posts, admin pages, and invalid/blank URLs.
 */
export function isOrganizationSameAsUrl(key: SocialKey, raw: unknown): string | null {
  const checked = validateSocialUrl(key, raw);
  if (!checked.ok || !checked.value) return null;

  if (key === "discordUrl") return null;

  if (key === "githubUrl") {
    // Only include a single-segment GitHub organization/profile URL in Organization.sameAs,
    // not a repository URL like github.com/<user>/<repo>.
    const parsed = new URL(checked.value);
    const segments = parsed.pathname.split("/").filter(Boolean);
    return segments.length === 1 ? checked.value : null;
  }

  // youtubeUrl, instagramUrl, whatsappUrl, facebookUrl, tiktokUrl, linkedinUrl, xUrl
  // are already strictly validated to be public organization profiles/pages/channels.
  return checked.value;
}

/**
 * Returns unique, verified sameAs URLs for Organization JSON-LD based on current settings.
 */
export function getOrganizationSameAs(settings?: Partial<Settings> | null): string[] {
  if (!settings) return [];
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const platform of SOCIAL_PLATFORMS) {
    const candidate = isOrganizationSameAsUrl(platform.key, settings[platform.key]);
    if (candidate && !seen.has(candidate)) {
      seen.add(candidate);
      urls.push(candidate);
    }
  }
  return urls;
}
