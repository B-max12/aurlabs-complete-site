"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Download, Globe2, Mail, MapPin, Megaphone, ShieldCheck, X } from "lucide-react";
import {
  COMMON_COUNTRIES,
  HEARD_FROM_OPTIONS,
  downloadLeadSchema,
  type HeardFromOption,
} from "@/lib/download-lead";
import { getVisitor } from "../visitor-session";

export type DownloadGateRequest = {
  productSlug: string;
  productName: string;
  version: string;
  platform: string;
  fileName?: string;
  downloadUrl: string;
};

type SavedDownloaderProfile = {
  country: string;
  city: string;
  email: string;
  heardFrom: HeardFromOption | "";
  heardFromOther: string;
};

const EVENT_NAME = "aur-download-gate";
const PROFILE_STORAGE_KEY = "aur-downloader-profile-v1";

function loadSavedProfile(): SavedDownloaderProfile {
  const visitor = getVisitor();
  const base: SavedDownloaderProfile = {
    country: "",
    city: "",
    email: visitor?.email || "",
    heardFrom: "",
    heardFromOther: "",
  };
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SavedDownloaderProfile>;
    return {
      country: typeof parsed.country === "string" ? parsed.country : "",
      city: typeof parsed.city === "string" ? parsed.city : "",
      email: (typeof parsed.email === "string" && parsed.email) || base.email,
      heardFrom:
        typeof parsed.heardFrom === "string" &&
        (HEARD_FROM_OPTIONS as readonly string[]).includes(parsed.heardFrom)
          ? (parsed.heardFrom as HeardFromOption)
          : "",
      heardFromOther: typeof parsed.heardFromOther === "string" ? parsed.heardFromOther : "",
    };
  } catch {
    return base;
  }
}

function saveProfile(profile: SavedDownloaderProfile) {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    /* ignore storage limits */
  }
}

function triggerFileDownload(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener noreferrer";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function openDownloadGate(request: DownloadGateRequest) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<DownloadGateRequest>(EVENT_NAME, { detail: request }));
}

export function interceptDownloadClick(
  e: MouseEvent<HTMLAnchorElement>,
  request: DownloadGateRequest
) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  openDownloadGate(request);
}

export function DownloadGateModal() {
  const [request, setRequest] = useState<DownloadGateRequest | null>(null);
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [email, setEmail] = useState("");
  const [heardFrom, setHeardFrom] = useState<HeardFromOption | "">("");
  const [heardFromOther, setHeardFromOther] = useState("");
  const [website, setWebsite] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [startedUrl, setStartedUrl] = useState("");
  const [hasPrefill, setHasPrefill] = useState(false);

  const idempotencyRef = useRef("");
  const panelRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setRequest(null);
    setSubmitting(false);
    setFormError("");
    setFieldErrors({});
    setStartedUrl("");
  }, []);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<DownloadGateRequest>).detail;
      if (!detail || !detail.downloadUrl) return;
      const saved = loadSavedProfile();
      setCountry(saved.country);
      setCity(saved.city);
      setEmail(saved.email);
      setHeardFrom(saved.heardFrom);
      setHeardFromOther(saved.heardFromOther);
      setHasPrefill(!!(saved.country && saved.city && saved.email && saved.heardFrom));
      setWebsite("");
      setFieldErrors({});
      setFormError("");
      setSubmitting(false);
      setStartedUrl("");
      idempotencyRef.current =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, "0")}`;
      setRequest(detail);
    };
    window.addEventListener(EVENT_NAME, onOpen);
    return () => window.removeEventListener(EVENT_NAME, onOpen);
  }, []);

  useEffect(() => {
    if (!request) return;
    const previous = document.activeElement as HTMLElement | null;
    window.setTimeout(() => {
      const target = panelRef.current?.querySelector<HTMLElement>(
        hasPrefill ? "button[type='submit']" : "input[name='country'], button"
      );
      target?.focus();
    }, 20);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab" && panelRef.current) {
        const items = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            "button:not([disabled]), input:not([type='hidden']):not([tabindex='-1']), select, a[href]"
          )
        );
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [request, close, hasPrefill]);

  if (!request) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError("");
    setFieldErrors({});

    const visitor = getVisitor();
    const payload = {
      productSlug: request.productSlug,
      productName: request.productName,
      version: request.version,
      platform: request.platform,
      fileName: request.fileName || "",
      downloadUrl: request.downloadUrl,
      country: country.trim(),
      city: city.trim(),
      email: email.trim(),
      heardFrom,
      heardFromOther: heardFrom === "Other" ? heardFromOther.trim() : "",
      visitorId: visitor?.id || "",
      website,
      idempotencyKey: idempotencyRef.current,
    };

    const validated = downloadLeadSchema.safeParse(payload);
    if (!validated.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of validated.error.issues) {
        const key = String(issue.path[0] || "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      setFormError(validated.error.issues[0]?.message || "Please complete the required fields.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated.data),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        downloadUrl?: string;
        error?: string;
        fields?: Record<string, string[]>;
      };
      if (!res.ok || !data.ok || !data.downloadUrl) {
        if (data.fields) {
          const mapped: Record<string, string> = {};
          for (const [k, msgs] of Object.entries(data.fields)) {
            if (msgs?.[0]) mapped[k] = msgs[0];
          }
          setFieldErrors(mapped);
        }
        setFormError(data.error || "Couldn’t start the download right now. Please try again.");
        setSubmitting(false);
        return;
      }

      saveProfile({
        country: validated.data.country,
        city: validated.data.city,
        email: validated.data.email,
        heardFrom: validated.data.heardFrom,
        heardFromOther: validated.data.heardFromOther,
      });

      setStartedUrl(data.downloadUrl);
      setSubmitting(false);
      triggerFileDownload(data.downloadUrl);
    } catch {
      setFormError("Connection issue — please check your internet and try again.");
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="visitor-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={panelRef}
        className="visitor-dialog dl-gate-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dl-gate-title"
      >
        <button type="button" className="visitor-close" onClick={close} aria-label="Close download dialog">
          <X size={18} />
        </button>

        <span className="visitor-kicker">
          <Download size={13} aria-hidden="true" />
          Free download · {request.productName} v{request.version.replace(/^v/i, "")}
        </span>

        {startedUrl ? (
          <div className="dl-gate-done" role="status">
            <div className="dl-gate-done-icon">
              <CheckCircle2 size={32} aria-hidden="true" />
            </div>
            <h2 id="dl-gate-title">Your download is starting!</h2>
            <p className="visitor-lead">
              Thank you for helping Aur Labs know where our tools are being used. We’ll only email{" "}
              <strong>{email.trim()}</strong> about future updates.
            </p>
            <div className="dl-gate-file-chip">
              <span>{request.platform}</span>
              <code>{request.fileName || `${request.productName} v${request.version}`}</code>
            </div>
            <a
              href={startedUrl}
              rel="noopener noreferrer"
              className="visitor-submit dl-gate-direct-link"
            >
              <Download size={16} aria-hidden="true" />
              Click here if download didn’t start
            </a>
            <div className="visitor-dialog-foot">
              <button type="button" className="visitor-guest-btn" onClick={close}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <h2 id="dl-gate-title">Quick details before you download</h2>
            <p className="visitor-lead">
              Tell us where you’re downloading from and your Gmail so we can share future releases of{" "}
              <strong>{request.productName}</strong>.
            </p>

            <div className="dl-gate-file-chip">
              <span>{request.platform}</span>
              <code>{request.fileName || `v${request.version.replace(/^v/i, "")}`}</code>
            </div>

            <form onSubmit={handleSubmit} noValidate>
              <div className="dl-gate-row">
                <div className="dl-gate-field">
                  <label htmlFor="dl-country">
                    <Globe2 size={13} aria-hidden="true" /> Country
                  </label>
                  <input
                    id="dl-country"
                    name="country"
                    type="text"
                    list="aur-country-list"
                    autoComplete="country-name"
                    placeholder="e.g. Pakistan"
                    value={country}
                    onChange={(e) => {
                      setCountry(e.target.value);
                      if (fieldErrors.country) setFieldErrors((p) => ({ ...p, country: "" }));
                    }}
                    aria-invalid={!!fieldErrors.country}
                  />
                  <datalist id="aur-country-list">
                    {COMMON_COUNTRIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  {fieldErrors.country && (
                    <span className="visitor-error" role="alert">
                      {fieldErrors.country}
                    </span>
                  )}
                </div>

                <div className="dl-gate-field">
                  <label htmlFor="dl-city">
                    <MapPin size={13} aria-hidden="true" /> City
                  </label>
                  <input
                    id="dl-city"
                    name="city"
                    type="text"
                    autoComplete="address-level2"
                    placeholder="e.g. Lahore"
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      if (fieldErrors.city) setFieldErrors((p) => ({ ...p, city: "" }));
                    }}
                    aria-invalid={!!fieldErrors.city}
                  />
                  {fieldErrors.city && (
                    <span className="visitor-error" role="alert">
                      {fieldErrors.city}
                    </span>
                  )}
                </div>
              </div>

              <div className="dl-gate-field">
                <label htmlFor="dl-email">
                  <Mail size={13} aria-hidden="true" /> Gmail / Email (for future updates)
                </label>
                <input
                  id="dl-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="yourname@gmail.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: "" }));
                  }}
                  aria-invalid={!!fieldErrors.email}
                />
                {fieldErrors.email && (
                  <span className="visitor-error" role="alert">
                    {fieldErrors.email}
                  </span>
                )}
              </div>

              <div className="dl-gate-field">
                <span className="dl-gate-label">
                  <Megaphone size={13} aria-hidden="true" /> Where did you hear about us?
                </span>
                <div className="dl-source-grid" role="radiogroup" aria-label="Where did you hear about Aur Labs?">
                  {HEARD_FROM_OPTIONS.map((opt) => {
                    const selected = heardFrom === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={selected ? "dl-source-chip selected" : "dl-source-chip"}
                        onClick={() => {
                          setHeardFrom(opt);
                          if (fieldErrors.heardFrom) setFieldErrors((p) => ({ ...p, heardFrom: "" }));
                        }}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {fieldErrors.heardFrom && (
                  <span className="visitor-error" role="alert">
                    {fieldErrors.heardFrom}
                  </span>
                )}
              </div>

              {heardFrom === "Other" && (
                <div className="dl-gate-field">
                  <label htmlFor="dl-heard-other">Where did you find us?</label>
                  <input
                    id="dl-heard-other"
                    name="heardFromOther"
                    type="text"
                    placeholder="Blog, newsletter, Discord server, etc."
                    value={heardFromOther}
                    onChange={(e) => {
                      setHeardFromOther(e.target.value);
                      if (fieldErrors.heardFromOther) {
                        setFieldErrors((p) => ({ ...p, heardFromOther: "" }));
                      }
                    }}
                    aria-invalid={!!fieldErrors.heardFromOther}
                  />
                  {fieldErrors.heardFromOther && (
                    <span className="visitor-error" role="alert">
                      {fieldErrors.heardFromOther}
                    </span>
                  )}
                </div>
              )}

              {/* Spam honeypot */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
              />

              {formError && !Object.values(fieldErrors).some(Boolean) && (
                <p className="visitor-error" role="alert">
                  {formError}
                </p>
              )}

              <button type="submit" className="visitor-submit dl-gate-submit" disabled={submitting}>
                <Download size={16} aria-hidden="true" />
                {submitting
                  ? "Starting download…"
                  : hasPrefill
                    ? `Confirm & Download ${request.productName}`
                    : `Continue & Download ${request.productName}`}
              </button>
            </form>

            <p className="visitor-fine">
              <ShieldCheck size={12} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} aria-hidden="true" />
              Used only to count real users and send update notes. Never sold.{" "}
              <a href="/privacy">Privacy Policy</a>.
            </p>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
