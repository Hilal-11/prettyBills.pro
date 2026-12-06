import { after } from "next/server"

import { trackShared } from "@/lib/server/db/invoices"
import { json, publicOrigin } from "@/lib/server/http"
import { sendPendingSoon } from "@/lib/server/notify"
import { createClient } from "@/lib/supabase/server"

/** Beacon from the public page. The first view moves a sent invoice to "viewed"; the owner is notified (database trigger), and emailed if they asked to be. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const first = await trackShared(await createClient(), token, "viewed")
  if (first === null) return json({ error: "Not found" }, 404)
  if (first) after(() => sendPendingSoon(publicOrigin(request)))
  return json({ ok: true, first })
}
