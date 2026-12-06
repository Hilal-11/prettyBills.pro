import { requireUserId } from "@/lib/auth/user"
import { normalizePrefs } from "@/lib/notifications/kinds"
import { getNotificationPrefs, saveNotificationPrefs } from "@/lib/server/db/notifications"
import { dbMessage, dbStatus } from "@/lib/server/db/util"
import { emailConfigured } from "@/lib/server/email"
import { json } from "@/lib/server/http"
import { createClient } from "@/lib/supabase/server"

/** What you hear about, and where emails go (your account address). */
export async function GET() {
  const auth = await requireUserId()
  if (auth.response) return auth.response
  try {
    const db = await createClient()
    const [{ data }, prefs] = await Promise.all([db.auth.getClaims(), getNotificationPrefs(db, auth.userId)])
    return json({ prefs, email: String(data?.claims?.email ?? ""), emailReady: emailConfigured() })
  } catch (error) {
    return json({ error: dbMessage(error) }, dbStatus(error))
  }
}

/** Body: { prefs }. Unknown kinds are dropped, missing ones take their defaults. */
export async function PUT(request: Request) {
  const auth = await requireUserId()
  if (auth.response) return auth.response
  const body = (await request.json().catch(() => null)) as { prefs?: unknown } | null
  if (!body?.prefs || typeof body.prefs !== "object") return json({ error: "Invalid request" }, 400)
  const prefs = normalizePrefs(body.prefs)
  try {
    await saveNotificationPrefs(await createClient(), auth.userId, prefs)
    return json({ ok: true, prefs })
  } catch (error) {
    return json({ error: dbMessage(error) }, dbStatus(error))
  }
}
