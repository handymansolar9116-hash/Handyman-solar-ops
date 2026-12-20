import { sql } from "./db";

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
};

export async function enforceRateLimit(
  bucket: string,
  limit: number,
  windowSec: number,
): Promise<RateLimitResult> {
  const cutoff = new Date(Date.now() - windowSec * 1000).toISOString();
  await sql("delete from rate_limit_hits where hit_at < $1", [cutoff]);
  const rows = await sql<{ count: string | number }>(
    "select count(*)::int as count from rate_limit_hits where bucket = $1 and hit_at >= $2",
    [bucket, cutoff],
  );
  const count = Number(rows[0]?.count ?? 0);
  if (count >= limit) {
    return { ok: false, remaining: 0, retryAfterSec: windowSec };
  }
  await sql("insert into rate_limit_hits (bucket) values ($1)", [bucket]);
  return { ok: true, remaining: Math.max(0, limit - count - 1), retryAfterSec: 0 };
}

export function clientBucket(request: Request, scope: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || request.headers.get("x-real-ip") || "local";
  return `${scope}:${ip}`;
}
