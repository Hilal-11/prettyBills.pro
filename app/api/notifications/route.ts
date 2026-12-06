import { optionalUserId, requireUserId } from "@/lib/auth/user"
import { isFilter } from "@/lib/notifications/kinds"
import { listNotifications, markNotifications, refreshNotifications, unreadCount } from "@/lib/server/db/notifications"
import { dbMessage, dbStatus } from "@/lib/server/db/util"
import { json } from "@/lib/server/http"
import { createClient } from "@/lib/supabase/server"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The inbox: ?filter=all|unread|clients|quotes|due, ?before=<lastAt> for the
 * next page, ?limit (max 50). Also runs today's due-date check once a day.
 * Guests get an empty inbox.
 */
export async function GET(request: Request) {
  if (!(await optionalUserId())) return json({ items: [], unread: 0, hasMore: false, guest: true })
  const url = new URL(request.url)
  const filter = isFilter(url.searchParams.get("filter")) ? (url.searchParams.get("filter") as "all") : "all"
  const before = url.searchParams.get("before")
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20))
  if (before && Number.isNaN(Date.parse(before))) return json({ error: "Invalid cursor" }, 400)
  const db = await createClient()
  try {
    if (!before) await refreshNotifications(db)
    const [list, unread] = await Promise.all([listNotifications(db, { filter, before, limit }), unreadCount(db)])
    return json({ ...list, unread })
  } catch (error) {
    return json({ error: dbMessage(error) }, dbStatus(error))
  }
}

/** Body: { ids: string[] } or { all: true }, with { read?: boolean, archived?: boolean }. */
export async function PATCH(request: Request) {
  const auth = await requireUserId()
  if (auth.response) return auth.response
  const body = (await request.json().catch(() => null)) as { ids?: unknown; all?: unknown; read?: unknown; archived?: unknown } | null
  if (!body || typeof body !== "object") return json({ error: "Invalid request" }, 400)
  const read = typeof body.read === "boolean" ? body.read : undefined
  const archived = typeof body.archived === "boolean" ? body.archived : undefined
  if (read === undefined && archived === undefined) return json({ error: "Nothing to change" }, 400)
  let target: { ids: string[] } | { all: true }
  if (body.all === true) target = { all: true }
  else if (Array.isArray(body.ids) && body.ids.length && body.ids.length <= 200 && body.ids.every((id) => typeof id === "string" && UUID.test(id))) target = { ids: body.ids as string[] }
  else return json({ error: "Invalid ids" }, 400)
  try {
    const db = await createClient()
    await markNotifications(db, target, { read, archived })
    return json({ ok: true, unread: await unreadCount(db) })
  } catch (error) {
    return json({ error: dbMessage(error) }, dbStatus(error))
  }
}
