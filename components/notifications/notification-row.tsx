"use client"

import Link from "next/link"
import {
  AlarmClockIcon,
  ArrowUpRightIcon,
  CalendarClockIcon,
  CheckIcon,
  CircleCheckIcon,
  CircleXIcon,
  DownloadIcon,
  EyeIcon,
  HourglassIcon,
  MailWarningIcon,
  type LucideIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"

import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { describe, timeAgo, type NotificationItem, type NotificationKind, type Tone } from "@/lib/notifications/kinds"

const ICON: Record<NotificationKind, LucideIcon> = {
  invoice_viewed: EyeIcon,
  invoice_downloaded: DownloadIcon,
  quote_viewed: EyeIcon,
  quote_accepted: CircleCheckIcon,
  quote_declined: CircleXIcon,
  invoice_due_soon: CalendarClockIcon,
  invoice_overdue: AlarmClockIcon,
  quote_expired: HourglassIcon,
  email_failed: MailWarningIcon,
}

const TONE: Record<Tone, string> = {
  info: "bg-brand/10 text-brand dark:bg-[#6da2ff]/12 dark:text-[#8fb8ff]",
  good: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  bad: "bg-red-500/10 text-red-600 dark:text-red-400",
  warn: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
}

/**
 * One notification: what happened, a line of detail, when. The whole row
 * opens the invoice or quote (and marks it read); on hover, or focus, two
 * small buttons mark it read / unread or dismiss it.
 */
export function NotificationRow({
  item,
  today,
  now,
  onOpen,
  onRead,
  onDismiss,
  dense,
}: {
  item: NotificationItem
  today: string
  now: number
  onOpen?: () => void
  onRead: (read: boolean) => void
  onDismiss: () => void
  dense?: boolean
}) {
  const d = describe(item, today)
  const Icon = ICON[item.kind]
  const unread = !item.readAt
  return (
    <div className={cn("group/row relative isolate transition-colors hover:bg-muted/50 focus-within:bg-muted/50", unread && "bg-brand/[0.035] dark:bg-[#6da2ff]/[0.05]")}>
      <Link
        href={d.href}
        onClick={() => {
          if (unread) onRead(true)
          onOpen?.()
        }}
        className={cn("flex gap-3 pr-16 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset", dense ? "px-3 py-2.5" : "px-4 py-3")}
      >
        <span className={cn("mt-0.5 grid shrink-0 place-items-center rounded-lg", dense ? "size-7" : "size-8", TONE[d.tone])}>
          <Icon className={dense ? "size-3.5" : "size-4"} />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className={cn("text-[13px] leading-snug text-pretty", unread ? "font-semibold text-foreground" : "font-medium text-foreground/85")}>{d.title}</span>
          {d.detail && <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">{d.detail}</span>}
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground/80 tabular-nums">
            <time dateTime={item.lastAt} title={new Date(item.lastAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}>
              {timeAgo(item.lastAt, now, today)}
            </time>
          </span>
        </span>
      </Link>
      {d.extra && (
        <Link
          href={d.extra.href}
          onClick={() => {
            if (unread) onRead(true)
            onOpen?.()
          }}
          className={cn(
            "relative -mt-1.5 mb-2.5 inline-flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground/80 transition-colors hover:text-foreground",
            dense ? "ml-[3.25rem]" : "ml-[3.75rem]"
          )}
        >
          {d.extra.label} <ArrowUpRightIcon className="size-3" />
        </Link>
      )}
      {/* unread dot, swapped for the actions on hover */}
      {unread && <span aria-label="Unread" className="absolute top-1/2 right-4 size-2 -translate-y-1/2 rounded-full bg-brand transition-opacity group-focus-within/row:opacity-0 group-hover/row:opacity-0 dark:bg-[#6da2ff]" />}
      <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5 opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 pointer-coarse:opacity-100">
        <RowButton label={unread ? "Mark as read" : "Mark as unread"} onClick={() => onRead(unread)}>
          {unread ? <CheckIcon /> : <span className="size-2 rounded-full border-[1.5px] border-current" />}
        </RowButton>
        <RowButton label="Dismiss" onClick={onDismiss}>
          <XIcon />
        </RowButton>
      </div>
    </div>
  )
}

function RowButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            onClick={onClick}
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-3.5"
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="left">{label}</TooltipContent>
    </Tooltip>
  )
}

export function RowSkeleton({ dense }: { dense?: boolean }) {
  return (
    <div className={cn("flex gap-3", dense ? "px-3 py-2.5" : "px-4 py-3")}>
      <Skeleton className={cn("shrink-0 rounded-lg", dense ? "size-7" : "size-8")} />
      <div className="grid flex-1 gap-1.5 pt-0.5">
        <Skeleton className="h-3.5 w-4/5" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-2.5 w-12" />
      </div>
    </div>
  )
}
