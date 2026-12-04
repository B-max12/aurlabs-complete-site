"use client";
import { useEffect, useRef } from "react";
import { X, Eye } from "lucide-react";
import { ProductVisual, ArticleArt } from "./visuals";
import {
  categoryLabel,
  statusLabel,
  type Product,
  type Article,
  type TeamMember,
  type ContentKind,
} from "@/lib/content";
import { parseFaq } from "@/lib/seo";

export default function ContentPreview({
  kind,
  record,
  close,
}: {
  kind: ContentKind;
  record: Product | Article | TeamMember;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    return () => dialog.current?.close();
  }, []);

  const p = record as Product;
  const a = record as Article;
  const t = record as TeamMember;
  const faqs = kind === "products" ? parseFaq(p.faq) : [];

  return (
    <dialog
      ref={dialog}
      className="content-preview"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-labelledby="preview-title"
    >
      <div className="preview-bar">
        <span>
          <Eye size={15} /> UNSAVED PREVIEW · ONLY YOU CAN SEE THIS
        </span>
        <button
          autoFocus
          type="button"
          className="icon-button"
          aria-label="Close content preview"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>

      {kind === "products" ? (
        <>
          <div className="preview-product">
            <div>
              <span className="eyebrow">
                {categoryLabel(p.category)} · {statusLabel(p.status)}
              </span>
              <h1 id="preview-title">{p.name || "Your product name"}</h1>
              <p className="tiny muted" style={{ marginBottom: 8 }}>
                aurlabs.online/{p.slug || "product-slug"}
              </p>
              <p>{p.tagline}</p>
              <div className="platform-labels">
                {p.platforms.map((x) => (
                  <span key={x}>{x}</span>
                ))}
              </div>
            </div>
            <ProductVisual product={p} />
          </div>
          <div className="prose">
            {p.description.split("\n\n").map((x, i) => (
              <p key={i}>{x}</p>
            ))}
          </div>
          {p.features.length > 0 && (
            <ul>
              {p.features.filter(Boolean).map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          )}
          {faqs.length > 0 && (
            <div className="product-faq" style={{ marginTop: 20 }}>
              <h3>FAQ preview ({faqs.length})</h3>
              {faqs.map((item, i) => (
                <details key={i}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          )}
          <p className="muted" style={{ marginTop: 16 }}>
            {p.releases.length} release(s) · {p.license}
          </p>
        </>
      ) : kind === "team" ? (
        <>
          <span className="eyebrow">TEAM PROFILE</span>
          <h1 id="preview-title">{t.name || "Team member"}</h1>
          <h3>{t.role}</h3>
          <p className="prose">{t.bio}</p>
        </>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {kind === "columns" && (
              <span className="opinion-pill" style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", padding: "3px 9px", borderRadius: 999, border: "1px solid currentColor" }}>
                Opinion
              </span>
            )}
            <span className="eyebrow">{a.tag}</span>
          </div>
          <h1 id="preview-title">{a.title || "Your headline"}</h1>
          <p className="article-deck">{a.summary}</p>
          <p className="muted">
            {a.author} · {a.date}
            {a.publishedAt ? ` · Published ${a.publishedAt}` : ""}
          </p>
          {a.cover ? (
            <figure style={{ margin: "16px 0" }}>
              <img
                src={a.cover}
                alt={a.coverAlt?.trim() || a.title || "Article cover"}
                style={{ width: "100%", borderRadius: 12, maxHeight: 340, objectFit: "cover" }}
              />
              {(a.coverCredit?.trim() || a.coverAlt?.trim()) && (
                <figcaption className="tiny muted" style={{ marginTop: 6 }}>
                  {a.coverCredit?.trim() ? `Credit: ${a.coverCredit.trim()}` : ""}
                  {a.coverCredit?.trim() && a.coverAlt?.trim() ? " · " : ""}
                  {a.coverAlt?.trim() ? `Alt text: ${a.coverAlt.trim()}` : ""}
                </figcaption>
              )}
            </figure>
          ) : (
            <ArticleArt section={kind === "research" || kind === "columns" ? kind : "journal"} />
          )}
          <div className="prose">
            {a.body.split("\n\n").map((x, i) =>
              x.startsWith("## ") ? <h2 key={i}>{x.slice(3)}</h2> : <p key={i}>{x}</p>
            )}
          </div>
          {a.references && a.references.length > 0 && (
            <section className="article-references" style={{ marginTop: 20 }}>
              <h3>References ({a.references.length})</h3>
              <ul>
                {a.references.map((r, i) => (
                  <li key={r.url + i}>
                    {r.label} — {r.url}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <div className="preview-footer">
        <p>Close to continue editing. Saving with Published enabled makes the record public.</p>
        <button className="button dark" type="button" onClick={close}>
          Back to editing
        </button>
      </div>
    </dialog>
  );
}
