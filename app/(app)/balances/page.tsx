import { Suspense } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { AlarmClockIcon, PartyPopperIcon, ScaleIcon } from "lucide-react"
import { cn } from "cn"

import { PageShell } from "@/components/app/page-shell"
import { StatStrip, StatTile } from "@/components/app/stat-strip"
import { EmptyState, GuestState } from "@/components/app/states"
import { TableEmpty } from "@/components/app/table-empty"
import { AgeingBar } from "@/components/money/ageing-bar"
import { BalancesTables, type BalancesView } from "@/components/money/balances-view"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AGEING, buildBalances, type AgeingKey } from "@/lib/billing/balances"
import { todayIST } from "@/lib/billing/dates"
import { formatINR } from "@/lib/billing/money"
import { listOpenInvoices } from "@/lib/server/db/money"
import { dbMessage } from "@/lib/server/db/util"
import { getSession } from "@/lib/server/session"

export const metadata: Metadata = { title: "Balances" }

const money = (p: number) => formatINR(p, { decimals: false })
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`

/**
 * Who owes you, and how late: the four numbers, receivables by age (each
 * bucket filters the table), then By customer or Overdue invoices. A
 * customer opens their client page; an invoice opens the invoice.
 */
export default function BalancesPage({ searchParams }: PageProps<"/balances">) {
  return (
    <PageShell crumbs={[{ label: "Balances" }]} bleed>
      <Suspense fallback={<BalancesSkeleton />}>
        <Body searchParams={searchParams} />
      </Suspense>
    </PageShell>
  )
}

async function Body({ searchParams }: { searchParams: PageProps<"/balances">["searchParams"] }) {
  const session = await getSession()
  if (!session)
    return (
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <GuestState icon={ScaleIcon} title="See who owes you, and how late" body="Log in and every unpaid invoice adds up here by customer, split by how many days it's past due." />
      </div>
    )

  const sp = await searchParams
  const view: BalancesView = sp.view === "overdue" ? "overdue" : "customers"
  const age = AGEING.some((a) => a.key === sp.age) ? (sp.age as AgeingKey) : null
  const today = todayIST()

  let open: Awaited<ReturnType<typeof listOpenInvoices>>
  try {
    open = await listOpenInvoices(session.db)
  } catch (error) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <EmptyState icon={AlarmClockIcon} title="Couldn't load your balances" body={dbMessage(error)} />
      </div>
    )
  }
  const b = buildBalances(open, today)

  if (!b.openInvoices)
    return (
      <TableEmpty icon={PartyPopperIcon} title="Nobody owes you anything" body="Every invoice you've sent is paid. Unpaid ones show up here by customer, with how late each one is.">
        <Link href="/invoices" className={cn(buttonVariants({ variant: "outline" }), "mt-2 h-8 px-3 text-[13px]")}>
          Go to invoices
        </Link>
      </TableEmpty>
    )

  const lateCustomers = b.customers.filter((c) => c.overdue > 0).length
  const ageHref = (key: AgeingKey) => {
    const q = new URLSearchParams()
    if (view === "overdue" && key !== "current") q.set("view", "overdue")
    if (age !== key) q.set("age", key)
    return `/balances${q.size ? `?${q}` : ""}`
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <StatStrip label="Balances">
        <StatTile label="Outstanding" value={money(b.outstanding)} full={formatINR(b.outstanding)} note={`${plural(b.customers.length, "customer")} owe${b.customers.length === 1 ? "s" : ""} you`} />
        <StatTile label="Overdue" value={money(b.overdue)} full={formatINR(b.overdue)} tone={b.overdue ? "danger" : undefined} note={b.overdue ? `${plural(b.overdueInvoices.length, "invoice")} past due · ${plural(lateCustomers, "customer")}` : "Nothing is late"} href="/balances?view=overdue" />
        <StatTile label="Overdue share" value={`${Math.round(b.overdueShare * 100)}%`} note={b.overdue ? "of everything owed is late" : "Everything owed is on time"} />
        <StatTile label="Over 90 days" value={money(b.over90)} full={formatINR(b.over90)} tone={b.over90 ? "danger" : undefined} note={b.over90 ? plural(b.over90Invoices, "invoice") : "None this old"} href={b.over90 ? "/balances?view=overdue&age=d90p" : undefined} />
      </StatStrip>
      <AgeingBar ageing={b.ageing} hrefFor={ageHref} active={age} />
      <BalancesTables view={view} age={age} customers={b.customers} overdue={b.overdueInvoices} />
    </div>
  )
}

function BalancesSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-busy="true" aria-label="Loading balances">
      <div className="grid grid-cols-2 border-b lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="grid gap-2 border-r px-4 py-3 last:border-r-0">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>
      <div className="grid gap-3 border-b px-4 py-3">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-2.5 w-full rounded-full" />
        <div className="grid grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Skeleton className="h-7 w-64 rounded-md" />
        <Skeleton className="ml-auto h-8 w-72 rounded-lg" />
      </div>
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="flex h-10 items-center gap-6 border-b px-4">
          <Skeleton className="h-3.5 w-4" />
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="ml-auto h-3.5 w-24" />
          <Skeleton className="h-3.5 w-24" />
        </div>
      ))}
    </div>
  )
}
