import { sql } from 'drizzle-orm';
import { handler } from './_lib/http.js';
import { db } from './_lib/db.js';
export default handler(async () => {
  const r = await db.execute(sql`select count(*)::int as runs,
    count(*) filter (where finished_at is not null)::int as finished,
    coalesce(percentile_cont(0.5) within group (order by active_ms) filter (where finished_at is not null),0)::float as median_ms,
    coalesce(avg(tokens) filter (where finished_at is not null),0)::float as avg_tokens,
    coalesce(avg(model_calls) filter (where finished_at is not null),0)::float as avg_calls
    from sessions`);
  const row: any = (r as any).rows?.[0] ?? (r as any)[0];
  return { runs: row.runs, finished: row.finished, medianMinutes: Math.round(row.median_ms / 6000) / 10, avgTokens: Math.round(row.avg_tokens), avgCalls: Math.round(row.avg_calls * 10) / 10 };
});
