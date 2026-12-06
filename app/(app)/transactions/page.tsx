import { Suspense } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { AlarmClockIcon, ArrowLeftRightIcon, DownloadIcon, SearchXIcon } from "lucide-react"
import { cn } from "cn"

import { PageTabs, Toolbar } from "@/components/app/data-table"
import { LoadMore } from "@/components/app/list-controls"
import { PageShell } from "@/components/app/page-shell"
import { StatStrip, StatTile } from "@/components/app/stat-strip"
import { EmptyState, GuestState } from "@/components/app/states"
import { TableEmpty } from "@/components/app/table-empty"
import { TransactionsGrid } from "@/components/money/transactions-grid"
import { FilterBar } from "@/components/payments/filter-bar"
import { RecordPaymentButton } from "@/components/payments/record-button"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { PRESET_LABEL, todayIST } from "@/lib/billing/dates"
import { filtersQuery, parseFilters, type ListFilters } from "@/lib/billing/filters"
import { MODE_SHORT } from "@/lib/billing/modes"
import { formatINR } from "@/lib/billing/money"
import { summarize, topModes } from "@/lib/billing/transactions"
import { listTransactions } from "@/lib/server/db/money"
import { dbMessage } from "@/lib/server/db/util"
import { listClients } from "@/lib/server/db/workspace"
import { getSession } from "@/lib/server/session"

export const metadata: Metadata = { title: "Transactions" }

const PAGE = 100
const money = (p: number) => formatINR(p, { decimals: false })
const btn = cn(buttonVariants({ variant: "outline" }), "h-8 gap-1.5 px-2.5 text-[13px] font-normal")

/**
 * Every rupee that moved: payments in (with TDS) and refunds out, in one
 * list. Tabs pick the direction; filters (dates, customer, method, search)
 * live in the URL and drive the totals, the table and the CSV alike.
 * Deleted payments and refunds show with ?status=all.
 */
export default function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  return (
    <PageShell crumbs={[{ label: "Transactions" }]} bleed>
      <Suspense fallback={<GridSkeleton />}>
        <Body searchParams={searchParams} />
      </Suspense>
    </PageShell>
  )
}

const DEFAULT = { preset: "this_fy" } as const

async function Body({ searchParams }: { searchParams: PageProps<"/transactions">["searchParams"] }) {
  const session = await getSession()
  if (!session)
    return (
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <GuestState icon={ArrowLeftRightIcon} title="Every payment and refund in one place" body="Log in and the money you receive against invoices, and any refunds you pay out, line up here with totals by method." />
      </div>
    )

  const sp = await searchParams
  const today = todayIST()
  const filters = parseFilters(sp, today, DEFAULT)
  const defaults = parseFilters({}, today, DEFAULT)
  const page = Math.max(1, Math.min(50, Number(sp.page) || 1))
  const withDeleted = filters.status === "all"

  let result: [Awaited<ReturnType<typeof listTransactions>>, Awaited<ReturnType<typeof listClients>>]
  try {
    // both directions at once, for the tab counts; the table shows the chosen one
    result = await Promise.all([
      listTransactions(session.db, { from: filters.from, to: filters.to, clients: filters.clients, modes: filters.modes, q: filters.q, direction: "all", deleted: withDeleted }),
      listClients(session.db),
    ])
  } catch (error) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <EmptyState icon={AlarmClockIcon} title="Couldn't load your transactions" body={dbMessage(error)} />
      </div>
    )
  }
  const [{ transactions: everything, capped }, clients] = result
  const shown = filters.direction === "all" ? everything : everything.filter((t) => (filters.direction === "in" ? t.kind === "payment" : t.kind === "refund"))
  const all = summarize(everything)
  const summary = summarize(shown)
  const href = (patch: Partial<ListFilters>) => `/transactions?${filtersQuery({ ...filters, ...patch })}`
  const filtered = filtersQuery(filters) !== filtersQuery(defaults)
  const period = filters.preset === "custom" ? "this period" : PRESET_LABEL[filters.preset].replace(/^\w/, (c) => c.toLowerCase())
  const modes = topModes(summary)

  const toolbar = (
    <Toolbar
      tabs={
        <PageTabs
          label="Transaction direction"
          active={filters.direction}
          tabs={[
            { id: "all", label: "All", href: href({ direction: "all" }), count: all.count },
            { id: "in", label: "Money in", href: href({ direction: "in" }), count: all.inCount },
            { id: "out", label: "Money out", href: href({ direction: "out" }), count: all.outCount },
          ]}
        />
      }
    >
      <FilterBar inline filters={filters} defaults={defaults} clients={clients.map((c) => ({ id: c.id, name: c.name }))} searchPlaceholder="Search reference, invoice, customer">
        <Link href={href({ status: withDeleted ? "active" : "all" })} scroll={false} className={cn(btn, withDeleted && "border-foreground/25 bg-muted")} aria-pressed={withDeleted} title="Show payments and refunds that were deleted">
          {withDeleted ? "Hide deleted" : "Show deleted"}
        </Link>
        <a href={`/api/transactions/export?${filtersQuery(filters)}`} download className={btn} title="Download these transactions as CSV">
          <DownloadIcon className="text-muted-foreground" /> <span className="hidden sm:inline">Export</span>
        </a>
        <RecordPaymentButton />
      </FilterBar>
    </Toolbar>
  )

  if (!everything.length && !filtered)
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {toolbar}
        <TableEmpty icon={ArrowLeftRightIcon} title="No transactions yet" body="Record a payment on any sent invoice and it shows up here. Refunds you pay from credit notes appear too.">
          <Link href="/invoices?view=sent" className={cn(buttonVariants(), "mt-2 h-8 px-3 text-[13px]")}>
            Go to invoices
          </Link>
        </TableEmpty>
      </div>
    )

  const rows = shown.slice(0, PAGE * page)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {toolbar}
      <StatStrip label="Totals for these filters">
        <StatTile label="Money in" value={money(summary.moneyIn)} full={formatINR(summary.moneyIn)} tone={summary.moneyIn ? "good" : undefined} note={`${summary.inCount} payment${summary.inCount === 1 ? "" : "s"} · ${period}`} href={filters.direction !== "in" ? href({ direction: "in" }) : undefined} />
        <StatTile label="Money out" value={money(summary.moneyOut)} full={formatINR(summary.moneyOut)} note={summary.outCount ? `${summary.outCount} refund${summary.outCount === 1 ? "" : "s"} from credit notes` : "No refunds"} href={summary.outCount && filters.direction !== "out" ? href({ direction: "out" }) : undefined} />
        <StatTile label="Net received" value={money(summary.net)} full={formatINR(summary.net)} note={summary.tds ? `+ ${money(summary.tds)} TDS kept by clients` : "Money in minus refunds"} spark={<MonthBars months={summary.months} />} />
        <StatTile label="By method" value={modes[0] ? MODE_SHORT[modes[0]] : "—"} note={modes.length ? modes.slice(0, 3).map((m) => `${MODE_SHORT[m]} ${money(summary.byMode[m] ?? 0)}`).join(" · ") : "Nothing received"} />
      </StatStrip>
      {rows.length ? (
        <TransactionsGrid
          rows={rows}
          summary={summary}
          after={
            <>
              {shown.length > rows.length && <LoadMore />}
              {capped && <p className="px-4 py-3 text-center text-xs text-muted-foreground">Showing the latest 5,000 of each kind. Narrow the dates to see older ones.</p>}
            </>
          }
        />
      ) : (
        <TableEmpty icon={SearchXIcon} title="No transactions match these filters" body="Try a wider date range, another direction, or clear the filters.">
          <Link href="/transactions" className={cn(buttonVariants({ variant: "outline" }), "mt-2 h-8 px-3 text-[13px]")}>
            Clear filters
          </Link>
        </TableEmpty>
      )}
    </div>
  )
}

/** Tiny in-vs-out bars for the last months in range (net tile). */
function MonthBars({ months }: { months: { key: string; in: number; out: number }[] }) {
  const last = months.slice(-8)
  if (last.length < 2) return null
  const max = Math.max(...last.map((m) => Math.max(m.in, m.out)), 1)
  return (
    <svg width={last.length * 7} height="24" viewBox={`0 0 ${last.length * 7} 24`} aria-hidden className="overflow-visible">
      {last.map((m, i) => (
        <g key={m.key}>
          <rect x={i * 7} y={24 - (m.in / max) * 24} width="4" height={Math.max(1, (m.in / max) * 24)} rx="1" className="fill-emerald-500/70" />
          {m.out > 0 && <rect x={i * 7} y={24 - (m.out / max) * 24} width="4" height={Math.max(1, (m.out / max) * 24)} rx="1" className="fill-amber-500/80" />}
        </g>
      ))}
    </svg>
  )
}

function GridSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-busy="true" aria-label="Loading transactions">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Skeleton className="h-7 w-64 rounded-md" />
        <Skeleton className="ml-auto hidden h-8 w-[30rem] rounded-lg md:block" />
      </div>
      <div className="grid grid-cols-2 border-b lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="grid gap-2 border-r px-4 py-3 last:border-r-0">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="flex h-10 items-center gap-6 border-b px-4">
          <Skeleton className="h-3.5 w-4" />
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="ml-auto h-3.5 w-20" />
        </div>
      ))}
    </div>
  )
}
