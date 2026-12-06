import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import { kindsIn, normalizePrefs, type NotificationFilter, type NotificationItem, type NotificationPrefs } from "@/lib/notifications/kinds"

import { DbError } from "./util"

type Row = {
  id: string
  kind: NotificationItem["kind"]
  entity_type: NotificationItem["entityType"]
  entity_id: string
  data: NotificationItem["data"] | null
  count: number
  read_at: string | null
  created_at: string
  last_at: string
}

const COLS = "id, kind, entity_type, entity_id, data, count, read_at, created_at, last_at"

const toItem = (r: Row): NotificationItem => ({
  id: r.id,
  kind: r.kind,
  entityType: r.entity_type,
  entityId: r.entity_id,
  data: r.data ?? {},
  count: r.count,
  readAt: r.read_at,
  createdAt: r.created_at,
  lastAt: r.last_at,
})

/**
 * Today's "due soon / overdue / expired" check for the signed-in user, once a
 * day (the database remembers). Means notifications work without a scheduler;
 * failures never block the inbox.
 */
export async function refreshNotifications(db: SupabaseClient) {
  const { error } = await db.rpc("refresh_notifications")
  if (error) console.warn("[notifications] refresh failed:", error.message)
}

/** Newest first. `before` is the last item's lastAt, for the next page. */
export async function listNotifications(db: SupabaseClient, opts: { filter: NotificationFilter; before?: string | null; limit: number }) {
  let q = db.from("notifications").select(COLS).is("archived_at", null).order("last_at", { ascending: false }).order("id", { ascending: false }).limit(opts.limit + 1)
  if (opts.filter === "unread") q = q.is("read_at", null)
  else if (opts.filter !== "all") q = q.in("kind", kindsIn(opts.filter))
  if (opts.before) q = q.lt("last_at", opts.before)
  const { data, error } = await q
  if (error) throw new DbError(error)
  const rows = (data ?? []) as Row[]
  return { items: rows.slice(0, opts.limit).map(toItem), hasMore: rows.length > opts.limit }
}

export async function unreadCount(db: SupabaseClient) {
  const { count, error } = await db.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null).is("archived_at", null)
  if (error) throw new DbError(error)
  return count ?? 0
}

/** Mark some (or all) read / unread, or dismiss them. RLS keeps it to your own. */
export async function markNotifications(db: SupabaseClient, target: { ids: string[] } | { all: true }, change: { read?: boolean; archived?: boolean }) {
  const now = new Date().toISOString()
  const patch: Record<string, string | null> = {}
  if (change.read !== undefined) patch.read_at = change.read ? now : null
  if (change.archived !== undefined) {
    patch.archived_at = change.archived ? now : null
    if (change.archived) patch.read_at = now
  }
  if (!Object.keys(patch).length) return
  let q = db.from("notifications").update(patch).is("archived_at", null)
  if ("ids" in target) q = q.in("id", target.ids)
  // "mark all read" only touches unread ones (keeps the others' timestamps)
  else if (change.read) q = q.is("read_at", null)
  else q = q.not("id", "is", null)
  const { error } = await q
  if (error) throw new DbError(error)
}

export async function getNotificationPrefs(db: SupabaseClient, userId: string): Promise<NotificationPrefs> {
  const { data, error } = await db.from("workspace_settings").select("notification_prefs").eq("user_id", userId).maybeSingle()
  if (error) throw new DbError(error)
  return normalizePrefs((data as { notification_prefs?: unknown } | null)?.notification_prefs)
}

export async function saveNotificationPrefs(db: SupabaseClient, userId: string, prefs: NotificationPrefs) {
  const { error } = await db.from("workspace_settings").upsert({ user_id: userId, notification_prefs: normalizePrefs(prefs) }, { onConflict: "user_id" })
  if (error) throw new DbError(error)
}
