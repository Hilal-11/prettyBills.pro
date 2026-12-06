import { timingSafeEqual } from "node:crypto"

import { json, publicOrigin } from "@/lib/server/http"
import { runDailyNotifications } from "@/lib/server/notify"

/**
 * Once a day (vercel.json runs it at 09:00 IST; any scheduler works):
 * everyone's due-soon / overdue / expired check, emails still waiting, and
 * the daily summaries. Needs `Authorization: Bearer $CRON_SECRET` (Vercel
 * Cron sends it) and the service role key.
 */
async function run(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return json({ error: "CRON_SECRET isn't set." }, 503)
  const given = Buffer.from((request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""))
  const want = Buffer.from(secret)
  if (given.length !== want.length || !timingSafeEqual(given, want)) return json({ error: "Unauthorized" }, 401)
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "SUPABASE_SERVICE_ROLE_KEY isn't set." }, 503)
  try {
    return json({ ok: true, ...(await runDailyNotifications(publicOrigin(request))) })
  } catch (error) {
    console.error("[cron] notifications failed:", error instanceof Error ? error.message : error)
    return json({ error: "The daily notifications run failed." }, 500)
  }
}

export const GET = run
export const POST = run
export const maxDuration = 60
