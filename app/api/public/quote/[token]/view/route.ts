import { after } from "next/server"

import { trackSharedQuote } from "@/lib/server/db/quotes"
import { json, publicOrigin } from "@/lib/server/http"
import { sendPendingSoon } from "@/lib/server/notify"
import { createClient } from "@/lib/supabase/server"

/** Beacon from /q/<token>. The first open of a sent quote marks it Viewed. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const first = await trackSharedQuote(await createClient(), token)
  if (first === null) return json({ error: "Not found" }, 404)
  if (first) after(() => sendPendingSoon(publicOrigin(request)))
  return json({ ok: true, first })
}
