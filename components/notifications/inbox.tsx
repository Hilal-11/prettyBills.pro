"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion } from "motion/react"
import { BellIcon, CheckCheckIcon, InboxIcon, Settings2Icon } from "lucide-react"
import { cn } from "cn"

import { GuestActions } from "@/components/app/guest-actions"
import { useDashboardUI } from "@/components/dashboard/dashboard-ui"
import { useToast } from "@/components/invoice-editor/toast"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useBellInbox, useNotificationActions, useNow } from "@/lib/client/notifications"
import { describe, type NotificationItem } from "@/lib/notifications/kinds"
import { spring } from "@/lib/motion"

import { NotificationRow, RowSkeleton } from "./notification-row"

/** read / unread / dismiss for a list, with a toast if the server says no. */
export function useRowHandlers() {
  const act = useNotificationActions()
  const toast = useToast()
  return React.useMemo(() => {
    const run = (target: { ids: string[] } | { all: true }, change: { read?: boolean; archived?: boolean }) =>
      act(target, change).catch((e: Error) => toast({ title: "Couldn't update notifications", description: e.message, tone: "error" }))
    return {
      read: (id: string, read: boolean) => run({ ids: [id] }, { read }),
      dismiss: (id: string) => run({ ids: [id] }, { archived: true }),
      readAll: () => run({ all: true }, { read: true }),
    }
  }, [act, toast])
}

export function EmptyInbox({ unreadOnly, className }: { unreadOnly?: boolean; className?: string }) {
  return (
    <div className={cn("grid place-items-center px-6 py-10 text-center", className)}>
      <span className="grid size-10 place-items-center rounded-xl border bg-muted/50 text-muted-foreground">{unreadOnly ? <CheckCheckIcon className="size-4.5" /> : <InboxIcon className="size-4.5" />}</span>
      <p className="mt-3 text-[13px] font-semibold">{unreadOnly ? "You're all caught up" : "Nothing here yet"}</p>
      <p className="mt-1 max-w-64 text-xs leading-relaxed text-muted-foreground">
        {unreadOnly ? "New activity on your invoices and quotes will show up here." : "When a client opens an invoice, answers a quote, or a payment falls due, you'll see it here."}
      </p>
    </div>
  )
}

/**
 * The bell beside Search: unread count on the icon, the latest 15 in a
 * popover (All / Unread), mark all read, settings, and a link to the full
 * page. Also pops a toast when something new arrives while you're working.
 */
export function NotificationBell({ className }: { className?: string }) {
  const [open, setOpen] = React.useState(false)
  const [filter, setFilter] = React.useState<"all" | "unread">("all")
  const all = useBellInbox("all")
  const unreadList = useBellInbox("unread", open && filter === "unread")
  const list = filter === "all" ? all : unreadList
  const unread = all.data?.unread ?? 0
  const handlers = useRowHandlers()
  const { openSettings } = useDashboardUI()
  const { now, today } = useNow()

  useArrivalToasts(all.data?.items, open)

  const label = unread ? `Notifications, ${unread} unread` : "Notifications"
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              aria-label={label}
              className={cn(
                "relative grid size-8 shrink-0 place-items-center rounded-md border bg-background/60 text-muted-foreground transition-colors outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 data-popup-open:bg-background data-popup-open:text-foreground",
                className
              )}
            />
          }
        >
          <BellIcon className={cn("size-4", unread > 0 && "text-foreground")} />
          {unread > 0 && (
            <motion.span
              key={unread > 9 ? "9+" : unread}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={spring}
              aria-hidden
              className="absolute -top-1.5 -right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] leading-none font-semibold text-white tabular-nums ring-2 ring-sidebar"
            >
              {unread > 9 ? "9+" : unread}
            </motion.span>
          )}
        </TooltipTrigger>
        <TooltipContent side="right">Notifications</TooltipContent>
      </Tooltip>
      <PopoverContent side="right" align="start" sideOffset={10} className="w-[min(384px,calc(100vw-1.5rem))] gap-0 overflow-hidden p-0">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <p className="text-[13px] font-semibold">Notifications</p>
          <Segmented value={filter} onChange={setFilter} unread={unread} />
          <span className="ml-auto flex items-center gap-0.5">
            <IconButton label="Mark all as read" disabled={!unread} onClick={handlers.readAll}>
              <CheckCheckIcon />
            </IconButton>
            <IconButton
              label="Notification settings"
              onClick={() => {
                setOpen(false)
                openSettings("notifications")
              }}
            >
              <Settings2Icon />
            </IconButton>
          </span>
        </div>
        <div className="max-h-[min(460px,65dvh)] overflow-y-auto overscroll-contain">
          {all.guest ? (
            <div className="px-5 py-8 text-center">
              <span className="mx-auto grid size-10 place-items-center rounded-xl border bg-muted/50 text-brand dark:text-[#6da2ff]">
                <BellIcon className="size-4.5" />
              </span>
              <p className="mt-3 text-[13px] font-semibold">Know when clients open your invoices</p>
              <p className="mx-auto mt-1 max-w-72 text-xs leading-relaxed text-muted-foreground">Log in and you&apos;ll hear when an invoice is opened, a quote is accepted, or a payment falls due.</p>
              <GuestActions />
            </div>
          ) : list.isPending || all.pendingUser ? (
            <div className="divide-y">
              {Array.from({ length: 4 }).map((_, i) => (
                <RowSkeleton key={i} dense />
              ))}
            </div>
          ) : list.isError && !list.data ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">Couldn&apos;t load notifications. They&apos;ll appear when you&apos;re back online.</p>
          ) : list.data?.items.length ? (
            <div className="divide-y">
              {list.data.items.map((n) => (
                <NotificationRow key={n.id} item={n} today={today} now={now} dense onOpen={() => setOpen(false)} onRead={(r) => handlers.read(n.id, r)} onDismiss={() => handlers.dismiss(n.id)} />
              ))}
            </div>
          ) : (
            <EmptyInbox unreadOnly={filter === "unread" || (all.data?.items.length ?? 0) > 0} />
          )}
        </div>
        {!all.guest && (
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t bg-muted/30 px-3 py-2 text-center text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground">
            View all notifications
          </Link>
        )}
      </PopoverContent>
    </Popover>
  )
}

function Segmented({ value, onChange, unread }: { value: "all" | "unread"; onChange: (v: "all" | "unread") => void; unread: number }) {
  return (
    <div role="radiogroup" aria-label="Show" className="inline-flex rounded-md border bg-muted/50 p-0.5">
      {(["all", "unread"] as const).map((v) => {
        const on = value === v
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            className={cn("relative isolate inline-flex h-5.5 items-center gap-1 rounded-[5px] px-2 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50", on ? "text-foreground" : "text-foreground/60 hover:text-foreground")}
          >
            {on && <motion.span layoutId="bell-filter" transition={spring} className="absolute inset-0 -z-10 rounded-[5px] border bg-background shadow-xs" />}
            {v === "all" ? "All" : "Unread"}
            {v === "unread" && unread > 0 && <span className="text-[10px] text-muted-foreground tabular-nums">{unread}</span>}
          </button>
        )
      })}
    </div>
  )
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4"
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * New arrivals while the app is open get a toast ("Acme opened INV-042",
 * with View). Not on the first load, not while the inbox is open, and a
 * burst becomes one "3 new notifications" toast.
 */
function useArrivalToasts(items: NotificationItem[] | undefined, inboxOpen: boolean) {
  const toast = useToast()
  const router = useRouter()
  const seen = React.useRef<number | null>(null)
  const { today } = useNow()
  React.useEffect(() => {
    if (!items) return
    const newest = items.reduce((m, n) => Math.max(m, Date.parse(n.lastAt)), 0)
    if (seen.current === null) {
      seen.current = newest
      return
    }
    const fresh = items.filter((n) => !n.readAt && Date.parse(n.lastAt) > seen.current!)
    seen.current = Math.max(seen.current, newest)
    if (!fresh.length || inboxOpen) return
    if (fresh.length === 1) {
      const d = describe(fresh[0]!, today)
      toast({ title: d.title, description: d.detail, duration: 7000, action: { label: "View", onClick: () => router.push(d.href) } })
    } else {
      toast({ title: `${fresh.length} new notifications`, description: describe(fresh[0]!, today).title, duration: 7000, action: { label: "View", onClick: () => router.push("/notifications") } })
    }
  }, [items, inboxOpen, toast, router, today])
}
