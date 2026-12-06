"use client"

import * as React from "react"
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query"

import { normalizePrefs, type NotificationFilter, type NotificationItem, type NotificationPrefs } from "@/lib/notifications/kinds"
import { qk } from "@/lib/query-keys"

import { useUserScope } from "./scope"

export type InboxPage = { items: NotificationItem[]; unread: number; hasMore: boolean; guest?: boolean }

/** How often an open tab checks for news (only while it's visible). */
const POLL_MS = 30_000
const BELL_LIMIT = 15
const PAGE_LIMIT = 30

async function fetchInbox(filter: NotificationFilter, limit: number, before?: string): Promise<InboxPage> {
  const qs = new URLSearchParams({ filter, limit: String(limit) })
  if (before) qs.set("before", before)
  const res = await fetch(`/api/notifications?${qs}`)
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `Error ${res.status}`)
  return (await res.json()) as InboxPage
}

/**
 * The bell: the latest few and the unread count, checked every 30 s while
 * the tab is visible, and on focus. Guests get an empty inbox, no requests.
 */
export function useBellInbox(filter: "all" | "unread" = "all", active = true) {
  const uid = useUserScope()
  const signedIn = !!uid && uid !== "guest"
  const query = useQuery({
    queryKey: qk.inbox(uid ?? "pending", "bell", filter),
    queryFn: () => fetchInbox(filter, BELL_LIMIT),
    enabled: signedIn && active,
    refetchInterval: POLL_MS,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
  })
  return { ...query, guest: uid === "guest", pendingUser: uid === null }
}

/** The unread count (from the bell's query, so no extra request). */
export function useUnreadCount() {
  const { data } = useBellInbox("all")
  return data?.unread ?? 0
}

/** The Notifications page: pages of 30, "Load more" fetches the next. */
export function usePageInbox(filter: NotificationFilter) {
  const uid = useUserScope()
  return useInfiniteQuery({
    queryKey: qk.inbox(uid ?? "pending", "page", filter),
    queryFn: ({ pageParam }) => fetchInbox(filter, PAGE_LIMIT, pageParam || undefined),
    initialPageParam: "",
    getNextPageParam: (last) => (last.hasMore && last.items.length ? last.items[last.items.length - 1]!.lastAt : undefined),
    enabled: !!uid && uid !== "guest",
    refetchInterval: POLL_MS,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
  })
}

type Change = { read?: boolean; archived?: boolean }

/**
 * Mark read / unread / dismissed. Every cached list (bell and page) changes
 * at once, then the server confirms; on failure everything is refetched.
 */
export function useNotificationActions() {
  const client = useQueryClient()
  const uid = useUserScope()

  return React.useCallback(
    async (target: { ids: string[] } | { all: true }, change: Change) => {
      if (!uid || uid === "guest") return
      const key = qk.notifications(uid)
      await client.cancelQueries({ queryKey: key })
      const hit = (n: NotificationItem) => ("all" in target ? true : target.ids.includes(n.id))
      const now = new Date().toISOString()
      const apply = (items: NotificationItem[]) =>
        items
          .filter((n) => !(change.archived && hit(n)))
          .map((n) => (hit(n) && change.read !== undefined ? { ...n, readAt: change.read ? (n.readAt ?? now) : null } : n))
      const unreadDelta = (items: NotificationItem[]) => {
        let d = 0
        for (const n of items) {
          if (!hit(n)) continue
          if ((change.read === true || change.archived) && !n.readAt) d--
          if (change.read === false && n.readAt) d++
        }
        return d
      }
      // the bell's "all" list is the best guess at the new unread total
      const bell = client.getQueryData<InboxPage>(qk.inbox(uid, "bell", "all"))
      const delta = bell ? unreadDelta(bell.items) : 0
      const unreadNext = (u: number) => ("all" in target && change.read ? 0 : Math.max(0, u + delta))

      for (const [k, data] of client.getQueriesData<InboxPage | InfiniteData<InboxPage>>({ queryKey: key })) {
        if (!data) continue
        if ("pages" in data) client.setQueryData(k, { ...data, pages: data.pages.map((p) => ({ ...p, items: apply(p.items), unread: unreadNext(p.unread) })) })
        else client.setQueryData(k, { ...data, items: apply(data.items), unread: unreadNext(data.unread) })
      }
      const res = await fetch("/api/notifications", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...target, ...change }) }).catch(() => null)
      if (!res?.ok) {
        await client.invalidateQueries({ queryKey: key })
        throw new Error("Couldn't update your notifications. Check your connection and try again.")
      }
      // lists filtered by unread, and the counts, settle from the server
      void client.invalidateQueries({ queryKey: key, refetchType: "active" })
    },
    [client, uid]
  )
}

/* ------------------------------ settings ------------------------------ */

export type NotificationSettings = { prefs: NotificationPrefs; email: string; emailReady: boolean }

export async function fetchNotificationSettings(): Promise<NotificationSettings | null> {
  const res = await fetch("/api/notifications/settings").catch(() => null)
  if (!res?.ok) return null
  const body = (await res.json()) as NotificationSettings
  return { ...body, prefs: normalizePrefs(body.prefs) }
}

export async function saveNotificationSettings(prefs: NotificationPrefs) {
  const res = await fetch("/api/notifications/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ prefs }) }).catch(() => null)
  if (!res) throw new Error("You seem to be offline. Try again in a moment.")
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `Error ${res.status}`)
}

/* -------------------------------- today -------------------------------- */

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })

/** Today in IST (yyyy-mm-dd), and the clock, refreshed every minute so "5m ago" keeps moving. */
export function useNow() {
  // read after mount: a clock read while rendering would be frozen into the prerendered shell
  const [now, setNow] = React.useState(0)
  React.useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const t = setInterval(tick, 60_000)
    return () => clearInterval(t)
  }, [])
  return { now, today: now ? ymd.format(now) : "" }
}
