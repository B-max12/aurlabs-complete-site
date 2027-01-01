"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, Globe2, Mail, MapPin, Megaphone } from "lucide-react";
import {
  buildDownloadLeadsCsv,
  type CountBucket,
  type StoredDownloadLead,
} from "@/lib/download-lead";

type Row = { product_slug: string; version: string; platform: string; count: number; last_at: number };

type DownloadsPayload = {
  rows: Row[];
  total: number;
  leads?: StoredDownloadLead[];
  leadTotal?: number;
  uniqueEmails?: number;
  countryCount?: number;
  byCountry?: CountBucket[];
  byCity?: CountBucket[];
  bySource?: CountBucket[];
};

function BucketList({
  title,
  icon,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  items: CountBucket[];
}) {
  const max = items[0]?.count || 1;
  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 14, background: "var(--paper)" }}>
      <p style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 13, marginBottom: 10 }}>
        {icon}
        {title}
      </p>
      {items.length === 0 ? (
        <p className="muted tiny">No entries yet.</p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {items.slice(0, 6).map((b) => (
            <div key={b.label}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 3 }}>
                <span>{b.label}</span>
                <b>{b.count}</b>
              </div>
              <div style={{ height: 5, borderRadius: 999, background: "var(--line)", overflow: "hidden" }}>
                <div
                  style={{
                    width: `${Math.max(8, Math.round((b.count / max) * 100))}%`,
                    height: "100%",
                    borderRadius: 999,
                    background: "linear-gradient(90deg, #b5851c, #8d6613)",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Real download counts plus registered downloader location, Gmail, and referral analytics. */
export default function DownloadStats({ token }: { token: string }) {
  const [data, setData] = useState<DownloadsPayload | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("");
  const [copiedEmails, setCopiedEmails] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/admin/downloads", { headers: { "x-aur-unlock": token } })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: DownloadsPayload) => {
        if (live) setData(d);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [token]);

  const leads = useMemo(() => data?.leads ?? [], [data?.leads]);
  const filteredLeads = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter((l) =>
      [l.email, l.country, l.city, l.heardFrom, l.heardFromOther, l.productName, l.productSlug, l.platform]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [leads, filter]);

  const exportCsv = () => {
    if (!leads.length) return;
    const csv = buildDownloadLeadsCsv(leads);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aurlabs-downloaders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyUniqueEmails = async () => {
    const unique = [...new Set(leads.map((l) => l.email).filter(Boolean))];
    if (!unique.length) return;
    try {
      await navigator.clipboard.writeText(unique.join(", "));
      setCopiedEmails(true);
      window.setTimeout(() => setCopiedEmails(false), 2500);
    } catch {
      /* ignore clipboard error */
    }
  };

  const topSource = data?.bySource?.[0]?.label || "—";

  return (
    <section className="admin-panel" style={{ marginBottom: 24 }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div>
          <h2>Downloads &amp; User Insights</h2>
          <p className="muted">
            Tracks website downloads alongside each downloader’s country, city, Gmail for future updates, and how they heard about Aur Labs.
          </p>
        </div>
        {leads.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="button" className="button light small-button" onClick={copyUniqueEmails}>
              {copiedEmails ? <Check size={14} /> : <Copy size={14} />}
              {copiedEmails ? "Copied emails" : "Copy emails"}
            </button>
            <button type="button" className="button dark small-button" onClick={exportCsv}>
              <Download size={14} />
              Export CSV
            </button>
          </div>
        )}
      </div>

      {failed ? (
        <p className="muted" style={{ marginTop: 12 }}>Download analytics couldn’t be loaded.</p>
      ) : !data ? (
        <p className="muted" style={{ marginTop: 12 }}>Loading…</p>
      ) : (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: 10,
              margin: "14px 0 18px",
            }}
          >
            <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, background: "var(--paper)" }}>
              <span className="tiny muted">Total downloads</span>
              <p style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{Math.max(data.total, data.leadTotal || 0).toLocaleString()}</p>
            </div>
            <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, background: "var(--paper)" }}>
              <span className="tiny muted">Unique emails</span>
              <p style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{(data.uniqueEmails || 0).toLocaleString()}</p>
            </div>
            <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, background: "var(--paper)" }}>
              <span className="tiny muted">Countries reached</span>
              <p style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{(data.countryCount || 0).toLocaleString()}</p>
            </div>
            <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, background: "var(--paper)" }}>
              <span className="tiny muted">Top channel</span>
              <p style={{ fontSize: 16, fontWeight: 700, marginTop: 8, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {topSource}
              </p>
            </div>
          </div>

          {data.rows.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <p style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Downloads by build</p>
              {data.rows.slice(0, 8).map((r) => (
                <div className="content-row" key={r.product_slug + r.version + r.platform}>
                  <div className="tx" style={{ flex: 1, minWidth: 0 }}>
                    <b>{r.product_slug} {r.version}</b>
                    <p>{r.platform} · last {new Date(Number(r.last_at)).toLocaleDateString()}</p>
                  </div>
                  <b>{Number(r.count).toLocaleString()}</b>
                </div>
              ))}
            </div>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 12,
              marginBottom: 18,
            }}
          >
            <BucketList title="Top countries" icon={<Globe2 size={14} />} items={data.byCountry || []} />
            <BucketList title="Top cities" icon={<MapPin size={14} />} items={data.byCity || []} />
            <BucketList title="Where they heard about us" icon={<Megaphone size={14} />} items={data.bySource || []} />
          </div>

          <div>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <p style={{ fontWeight: 600, fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
                <Mail size={14} /> Recent registered downloaders ({filteredLeads.length})
              </p>
              {leads.length > 0 && (
                <input
                  type="search"
                  aria-label="Filter downloaders"
                  placeholder="Filter by email, country, city, source, or app…"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  style={{ maxWidth: 290, minHeight: 34, fontSize: 12.5, padding: "4px 10px" }}
                />
              )}
            </div>

            {filteredLeads.length === 0 ? (
              <p className="muted tiny">
                {leads.length === 0
                  ? "No downloader registrations recorded yet. When visitors download a tool, their country, city, email, and source appear here."
                  : "No matching downloaders."}
              </p>
            ) : (
              <div style={{ display: "grid", gap: 6, maxHeight: 320, overflowY: "auto" }}>
                {filteredLeads.slice(0, 50).map((lead) => (
                  <div className="content-row" key={lead.id}>
                    <div className="tx" style={{ flex: 1, minWidth: 0 }}>
                      <b>{lead.email}</b>
                      <p>
                        {lead.city}, {lead.country} · via{" "}
                        {lead.heardFrom === "Other" && lead.heardFromOther
                          ? `Other (${lead.heardFromOther})`
                          : lead.heardFrom}
                      </p>
                    </div>
                    <div style={{ textAlign: "right", fontSize: 12 }}>
                      <b>{lead.productName || lead.productSlug} {lead.version}</b>
                      <p className="muted tiny">
                        {lead.platform} · {lead.createdAt ? new Date(lead.createdAt).toLocaleDateString() : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
