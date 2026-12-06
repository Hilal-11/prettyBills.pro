import { after } from "next/server"

import { billingMessage } from "@/lib/billing/errors"
import { respondToQuote } from "@/lib/server/db/quotes"
import { DbError } from "@/lib/server/db/util"
import { json, publicOrigin } from "@/lib/server/http"
import { sendPendingSoon } from "@/lib/server/notify"
import { clientIp, rateLimit } from "@/lib/server/rate-limit"
import { createClient } from "@/lib/supabase/server"

/**
 * The client's Accept / Decline on /q/<token>. Rate limited (5 a minute per
 * IP); the database checks the token, the link, the status and that it's the
 * first answer, and stores the revision the client saw. The business is told
 * through notifications: in the app, and by email to their account address
 * unless they turned it off (doesn't count toward the client email allowance).
 */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const ip = clientIp(request)
  const limit = rateLimit(`quote-respond:${ip}`, 5, 60_000)
  if (!limit.ok) return Response.json({ error: `Too many tries. Wait ${limit.retryAfter}s and try again.` }, { status: 429, headers: { "retry-after": String(limit.retryAfter) } })
  if (!/^[A-Za-z0-9_-]{32,96}$/.test(token)) return json({ error: billingMessage("LINK_INACTIVE"), code: "LINK_INACTIVE" }, 404)

  const body = (await request.json().catch(() => null)) as { action?: unknown; name?: unknown; comment?: unknown; confirm?: unknown } | null
  const action = body?.action === "accept" ? "accept" : body?.action === "decline" ? "decline" : null
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 100) : ""
  const comment = typeof body?.comment === "string" ? body.comment.trim().slice(0, 1000) : ""
  if (!action) return json({ error: "Pick accept or decline." }, 400)
  if (action === "accept" && name.length < 2) return json({ error: billingMessage("NAME_REQUIRED"), code: "NAME_REQUIRED" }, 422)
  if (action === "accept" && body?.confirm !== true) return json({ error: "Tick the box to confirm you accept." }, 422)

  const db = await createClient()
  try {
    const res = await respondToQuote(db, { token, action, name: name || null, comment: comment || null, ip: ip === "local" ? null : ip, userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null })
    // the owner hears about it through notifications (a database trigger on the answer), by email if they want it
    after(() => sendPendingSoon(publicOrigin(request)))
    return json({ ok: true, status: res.status, respondedAt: res.respondedAt, name: res.name, comment: res.comment })
  } catch (error) {
    if (error instanceof DbError && error.billing) return json({ error: billingMessage(error.billing, error.detail), code: error.billing }, error.billing === "LINK_INACTIVE" ? 404 : 409)
    console.error("[quotes] respond failed:", error instanceof Error ? error.message : error)
    return json({ error: "Something went wrong. Your answer wasn't saved. Try again." }, 500)
  }
}
