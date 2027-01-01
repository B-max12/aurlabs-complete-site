import { z } from "zod";

export const HEARD_FROM_OPTIONS = [
  "YouTube",
  "Instagram",
  "TikTok",
  "Facebook",
  "WhatsApp Channel",
  "GitHub",
  "Google Search",
  "Friend or Colleague",
  "Reddit / Forum",
  "Other",
] as const;

export type HeardFromOption = (typeof HEARD_FROM_OPTIONS)[number];

export const COMMON_COUNTRIES = [
  "Pakistan",
  "India",
  "United States",
  "United Kingdom",
  "Canada",
  "Germany",
  "United Arab Emirates",
  "Saudi Arabia",
  "Australia",
  "Indonesia",
  "Bangladesh",
  "Turkey",
  "Brazil",
  "France",
  "Netherlands",
  "Malaysia",
  "Singapore",
  "Egypt",
  "Nigeria",
  "South Africa",
  "Philippines",
  "Japan",
  "South Korea",
  "Spain",
  "Italy",
  "Poland",
  "Mexico",
  "Qatar",
  "Kuwait",
  "Oman",
] as const;

export const downloadLeadSchema = z
  .object({
    productSlug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid product identifier.")
      .max(100),
    productName: z.string().trim().min(1).max(160),
    version: z.string().trim().min(1).max(80),
    platform: z.string().trim().min(1).max(60),
    fileName: z.string().trim().max(200).default(""),
    downloadUrl: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .refine((v) => {
        if (v.startsWith("/api/download?")) return true;
        try {
          const u = new URL(v);
          return u.protocol === "https:" && !u.username && !u.password;
        } catch {
          return false;
        }
      }, "Invalid download address."),
    country: z
      .string()
      .trim()
      .min(2, "Please enter your country.")
      .max(80, "Country name is too long."),
    city: z
      .string()
      .trim()
      .min(2, "Please enter your city.")
      .max(80, "City name is too long."),
    email: z
      .string()
      .trim()
      .email("Please enter a valid Gmail or email address (e.g. you@gmail.com).")
      .max(254),
    heardFrom: z.enum(HEARD_FROM_OPTIONS, {
      message: "Please tell us where you heard about Aur Labs.",
    }),
    heardFromOther: z.string().trim().max(120).default(""),
    visitorId: z.string().trim().max(120).default(""),
    website: z.string().max(0).default(""),
    idempotencyKey: z.string().uuid(),
  })
  .superRefine((v, ctx) => {
    if (v.heardFrom === "Other" && v.heardFromOther.trim().length < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["heardFromOther"],
        message: "Please tell us where you found Aur Labs.",
      });
    }
  });

export type DownloadLeadInput = z.infer<typeof downloadLeadSchema>;

export type StoredDownloadLead = {
  id: string;
  email: string;
  country: string;
  city: string;
  heardFrom: string;
  heardFromOther: string;
  productSlug: string;
  productName: string;
  version: string;
  platform: string;
  fileName: string;
  createdAt: number;
};

export type CountBucket = { label: string; count: number };

export function parseDownloadSubmissionRow(row: {
  id: string;
  name?: string;
  email: string;
  data: string;
  created_at: number;
}): StoredDownloadLead | null {
  try {
    const parsed = JSON.parse(row.data || "{}") as Record<string, unknown>;
    return {
      id: String(row.id || ""),
      email: String(row.email || "").trim().toLowerCase(),
      country: String(parsed.country || "").trim() || "Unknown",
      city: String(parsed.city || "").trim() || "Unknown",
      heardFrom: String(parsed.heardFrom || "").trim() || "Unspecified",
      heardFromOther: String(parsed.heardFromOther || "").trim(),
      productSlug: String(parsed.productSlug || "").trim(),
      productName: String(parsed.productName || parsed.productSlug || "").trim(),
      version: String(parsed.version || "").trim(),
      platform: String(parsed.platform || "").trim(),
      fileName: String(parsed.fileName || "").trim(),
      createdAt: Number(row.created_at) || 0,
    };
  } catch {
    return null;
  }
}

function topBuckets(counts: Map<string, number>, limit = 12): CountBucket[] {
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

export function aggregateDownloadLeads(leads: readonly StoredDownloadLead[]) {
  const emailSet = new Set<string>();
  const countryMap = new Map<string, number>();
  const cityMap = new Map<string, number>();
  const sourceMap = new Map<string, number>();

  for (const lead of leads) {
    if (lead.email) emailSet.add(lead.email.toLowerCase());
    if (lead.country) {
      countryMap.set(lead.country, (countryMap.get(lead.country) || 0) + 1);
    }
    if (lead.city) {
      const cityKey = lead.country && lead.country !== "Unknown" ? `${lead.city}, ${lead.country}` : lead.city;
      cityMap.set(cityKey, (cityMap.get(cityKey) || 0) + 1);
    }
    const sourceLabel =
      lead.heardFrom === "Other" && lead.heardFromOther
        ? `Other (${lead.heardFromOther})`
        : lead.heardFrom || "Unspecified";
    sourceMap.set(sourceLabel, (sourceMap.get(sourceLabel) || 0) + 1);
  }

  return {
    leadTotal: leads.length,
    uniqueEmails: emailSet.size,
    countryCount: countryMap.size,
    byCountry: topBuckets(countryMap, 12),
    byCity: topBuckets(cityMap, 12),
    bySource: topBuckets(sourceMap, 12),
  };
}

/** Escapes CSV values and prevents Excel/Sheets formula injection (`=`, `+`, `-`, `@`). */
export function toCsvCell(value: unknown): string {
  const str = String(value ?? "").replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildDownloadLeadsCsv(leads: readonly StoredDownloadLead[]): string {
  const header = [
    "Email",
    "Country",
    "City",
    "Heard From",
    "Other Details",
    "Software",
    "Version",
    "Platform",
    "File",
    "Date (UTC)",
  ];
  const lines = [header.map(toCsvCell).join(",")];
  for (const l of leads) {
    lines.push(
      [
        l.email,
        l.country,
        l.city,
        l.heardFrom,
        l.heardFromOther,
        l.productName || l.productSlug,
        l.version,
        l.platform,
        l.fileName,
        l.createdAt ? new Date(l.createdAt).toISOString() : "",
      ]
        .map(toCsvCell)
        .join(",")
    );
  }
  return lines.join("\n");
}
