import { authorized, database, json } from "@/lib/server";
import { sql } from "@/lib/db";
import {
  aggregateDownloadLeads,
  parseDownloadSubmissionRow,
  type StoredDownloadLead,
} from "@/lib/download-lead";

export const runtime = "nodejs";

type CountRow = {
  product_slug: string;
  version: string;
  platform: string;
  count: number;
  last_at: number;
};

type RawSubmissionRow = {
  id: string;
  name: string;
  email: string;
  data: string;
  created_at: number;
};

export async function GET(req: Request) {
  if (!(await authorized(req))) return json({ error: "Sign in to continue." }, 401);

  let rows: CountRow[] = [];
  let leads: StoredDownloadLead[] = [];
  let countsFailed = false;
  let leadsFailed = false;

  try {
    rows = Array.from(
      await sql()`select product_slug, version, platform, count, last_at from public.download_counts order by count desc, last_at desc limit 100`
    ) as unknown as CountRow[];
  } catch {
    countsFailed = true;
  }

  try {
    const res = await database()
      .prepare(
        "SELECT id, name, email, data, created_at FROM submissions WHERE kind = 'download' ORDER BY created_at DESC LIMIT 500"
      )
      .all<RawSubmissionRow>();
    leads = res.results
      .map(parseDownloadSubmissionRow)
      .filter((x): x is StoredDownloadLead => x !== null);
  } catch {
    leadsFailed = true;
  }

  if (countsFailed && leadsFailed) {
    return json({ error: "Download analytics couldn’t be loaded." }, 503);
  }

  const summary = aggregateDownloadLeads(leads);
  return json({
    rows,
    total: rows.reduce((n, r) => n + Number(r.count), 0),
    leads,
    ...summary,
  });
}
