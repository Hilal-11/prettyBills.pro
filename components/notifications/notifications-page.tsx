"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { motion } from "motion/react"
import { BellIcon, CheckCheckIcon, Loader2Icon, Settings2Icon } from "lucide-react"
import { cn } from "cn"

import { GuestState } from "@/components/app/states"
import { useDashboardUI } from "@/components/dashboard/dashboard-ui"
import { Button } from "@/components/ui/button"
import { useBellInbox, useNow, usePageInbox } from "@/lib/client/notifications"
import { useUserScope } from "@/lib/client/scope"
import { dayBucket, FILTERS, type NotificationFilter, type NotificationItem } from "@/lib/notifications/kinds"
import { spring } from "@/lib/motion"

import { EmptyInbox, useRowHandlers } from "./inbox"
import { NotificationRow, RowSkeleton } from "./notification-row"

/**
 * Every notification, newest first, grouped by day: filter tabs, mark all
 * read, dismiss, load more. `?settings=1` (the link in notification emails)
 * opens Settings → Notifications.
 */
export function NotificationsPage() {
  const uid = useUserScope()
  const { openSettings } = useDashboardUI()
  const params = useSearchParams()
  const router = useRouter()

  React.useEffect(() => {
    if (params.get("settings") !== "1") return
    openSettings("notifications")
    router.replace("/notifications", { scroll: false })
  }, [params, openSettings, router])

  if (uid === "guest") return <GuestState icon={BellIcon} title="Hear when clients open your invoices" body="Log in and you'll be told when an invoice is opened or downloaded, a quote is accepted or declined, and when payments fall due." />
  return <Inbox onOpenSettings={() => openSettings("notifications")} />
}

function Inbox({ onOpenSettings }: { onOpenSettings: () => void }) {
  const [filter, setFilter] = React.useState<NotificationFilter>("all")
  const query = usePageInbox(filter)
  const unread = useBellInbox("all").data?.unread ?? query.data?.pages[0]?.unread ?? 0
  const handlers = useRowHandlers()
  const { now, today } = useNow()

  const items = React.useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data])
  const groups = React.useMemo(() => {
    const out: { label: string; items: NotificationItem[] }[] = []
    for (const n of items) {
      const label = dayBucket(n.lastAt, today)
      const last = out[out.length - 1]
      if (last?.label === label) last.items.push(n)
      else out.push({ label, items: [n] })
    }
    return out
  }, [items, today])

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid gap-1">
          <h1 className="text-xl font-semibold tracking-[-0.02em] sm:text-2xl">Notifications</h1>
          <p className="text-[13px] text-muted-foreground">
            {unread ? `${unread} unread. ` : "You're all caught up. "}
            Client activity shows up as it happens; due dates are checked every morning.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="h-8 gap-1.5 px-3 text-[13px]" disabled={!unread} onClick={handlers.readAll}>
            <CheckCheckIcon /> Mark all read
          </Button>
          <Button variant="outline" className="h-8 gap-1.5 px-3 text-[13px]" onClick={onOpenSettings}>
            <Settings2Icon /> Settings
          </Button>
        </div>
      </div>

      <div role="tablist" aria-label="Filter notifications" className="mb-4 flex gap-1 overflow-x-auto border-b pb-px">
        {FILTERS.map((f) => {
          const on = filter === f.id
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setFilter(f.id)}
              className={cn("relative flex h-9 shrink-0 items-center gap-1.5 px-2.5 text-[13px] whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50", on ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {f.label}
              {f.id === "unread" && unread > 0 && <span className="rounded bg-brand/10 px-1 text-[11px] font-medium text-brand tabular-nums dark:text-[#8fb8ff]">{unread}</span>}
              {on && <motion.span layoutId="notifications-tab" transition={spring} className="absolute inset-x-1 -bottom-px h-0.5 rounded-full bg-foreground" />}
            </button>
          )
        })}
      </div>

      {query.isPending ? (
        <Card>
          {Array.from({ length: 6 }).map((_, i) => (
            <RowSkeleton key={i} />
          ))}
        </Card>
      ) : query.isError && !items.length ? (
        <Card>
          <p className="px-4 py-10 text-center text-[13px] text-muted-foreground">{(query.error as Error).message || "Couldn't load notifications."}</p>
        </Card>
      ) : !items.length ? (
        <Card>
          <EmptyInbox unreadOnly={filter === "unread"} className="py-14" />
        </Card>
      ) : (
        <div className="grid gap-5">
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h2 className="mb-2 px-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{g.label}</h2>
              <Card>
                {g.items.map((n) => (
                  <NotificationRow key={n.id} item={n} today={today} now={now} onRead={(r) => handlers.read(n.id, r)} onDismiss={() => handlers.dismiss(n.id)} />
                ))}
              </Card>
            </section>
          ))}
          {query.hasNextPage && (
            <div className="flex justify-center">
              <Button variant="outline" className="h-8 gap-1.5 px-3 text-[13px]" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
                {query.isFetchingNextPage && <Loader2Icon className="animate-spin" />}
                Load more
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="divide-y overflow-hidden rounded-lg border bg-background">{children}</div>
}

export function NotificationsPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl" aria-busy="true" aria-label="Loading notifications">
      <div className="mb-5 h-14" />
      <div className="mb-4 h-9 border-b" />
      <Card>
        {Array.from({ length: 6 }).map((_, i) => (
          <RowSkeleton key={i} />
        ))}
      </Card>
    </div>
  )
}
