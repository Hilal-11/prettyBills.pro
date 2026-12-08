import { timingSafeEqual } from "node:crypto"

export type CronAuth = "ok" | "unconfigured" | "unauthorized"

/**
 * Checks a cron request against `CRON_SECRET`. Vercel Cron sends it as
 * `Authorization: Bearer $CRON_SECRET`; other schedulers should do the same.
 */
export function checkCronAuth(authorization: string | null, secret: string | undefined): CronAuth {
  if (!secret) return "unconfigured"
  const given = Buffer.from((authorization ?? "").replace(/^Bearer\s+/i, ""))
  const want = Buffer.from(secret)
  if (given.length !== want.length || !timingSafeEqual(given, want)) return "unauthorized"
  return "ok"
}
