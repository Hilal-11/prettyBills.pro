"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowDownIcon, ArrowUpIcon, CalendarIcon, CircleAlertIcon, DownloadIcon, EyeIcon, FileTextIcon, HourglassIcon, IndianRupeeIcon, SearchIcon, UsersIcon, XIcon } from "lucide-react"
import { cn } from "cn"

import { cell, HeadCell, PageTabs } from "@/components/app/data-table"
import { ClientChip } from "@/components/invoices/client-chip"
import { buttonVariants } from "@/components/ui/button"
import { AGEING, customersCsv, overdueCsv, sortCustomers, type AgeingKey, type CustomerBalance, type CustomerSort, type OverdueInvoice } from "@/lib/billing/balances"
import { formatDate } from "@/lib/billing/dates"
import { formatINR } from "@/lib/billing/money"

import { AGE_COLOR, AGE_LABEL } from "./ageing-bar"

const money = (p: number) => formatINR(p, { decimals: false })
const Muted = ({ children = "—" }: { children?: React.ReactNode }) => <span className="text-muted-foreground/60">{children}</span>

export type BalancesView = "customers" | "overdue"

/**
 * The Balances table under the numbers: tabs (By customer / Overdue
 * invoices), a search that filters as you type, CSV export of what's shown,
 * sortable columns and a totals row. `age` (from the ageing bar) narrows it
 * to one bucket.
 */
export function BalancesTables({ view, age, customers, overdue }: { view: BalancesView; age: AgeingKey | null; customers: CustomerBalance[]; overdue: OverdueInvoice[] }) {
  const [q, setQ] = React.useState("")
  const needle = q.trim().toLowerCase()
  const href = (v: BalancesView) => `/balances${v === "overdue" ? "?view=overdue" : ""}${age ? `${v === "overdue" ? "&" : "?"}age=${age}` : ""}`

  const shownCustomers = React.useMemo(() => customers.filter((c) => (!age || c.buckets[age] > 0) && (!needle || c.name.toLowerCase().includes(needle))), [customers, age, needle])
  const shownOverdue = React.useMemo(
    () => overdue.filter((i) => (!age || i.age === age) && (!needle || i.clientName.toLowerCase().includes(needle) || i.number.toLowerCase().includes(needle))),
    [overdue, age, needle]
  )

  const download = () => {
    const csv = view === "customers" ? customersCsv(shownCustomers) : overdueCsv(shownOverdue)
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `${view === "customers" ? "balances-by-customer" : "overdue-invoices"}${age ? `-${age}` : ""}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2">
        <PageTabs
          label="Balance views"
          active={view}
          tabs={[
            { id: "customers", label: "By customer", href: href("customers"), count: customers.length },
            { id: "overdue", label: "Overdue invoices", href: href("overdue"), count: overdue.length, danger: true },
          ]}
        />
        {age && (
          <Link href={view === "overdue" ? "/balances?view=overdue" : "/balances"} scroll={false} className="inline-flex h-7 items-center gap-1.5 rounded-md border bg-muted/50 px-2 text-xs text-foreground/80 hover:text-foreground">
            <span className={cn("size-2 rounded-[2px]", AGE_COLOR[age])} />
            {AGE_LABEL[age]}
            <XIcon className="size-3 text-muted-foreground" aria-label="Clear" />
          </Link>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <label className="relative">
            <span className="sr-only">Search balances</span>
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={view === "customers" ? "Search customers" : "Search invoices or customers"}
              className="h-8 w-48 rounded-lg border bg-background pr-2 pl-8 text-[13px] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 sm:w-60"
            />
          </label>
          <button type="button" onClick={download} className={cn(buttonVariants({ variant: "outline" }), "h-8 gap-1.5 px-2.5 text-[13px] font-normal")} title="Download what's shown as CSV">
            <DownloadIcon className="text-muted-foreground" /> <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </div>

      {view === "customers" ? (
        shownCustomers.length ? (
          <CustomersGrid customers={shownCustomers} highlight={age} />
        ) : (
          <NoMatch onClear={() => setQ("")} searching={!!needle} />
        )
      ) : shownOverdue.length ? (
        <OverdueGrid invoices={shownOverdue} />
      ) : (
        <NoMatch onClear={() => setQ("")} searching={!!needle} nothingLate={!overdue.length} />
      )}
    </div>
  )
}

function NoMatch({ onClear, searching, nothingLate }: { onClear: () => void; searching: boolean; nothingLate?: boolean }) {
  return (
    <div className="grid flex-1 place-items-center px-4 py-16 text-center">
      <div className="grid max-w-sm justify-items-center gap-2">
        <span className="grid size-10 place-items-center rounded-xl border bg-muted/40 text-muted-foreground">
          <CircleAlertIcon className="size-4.5" />
        </span>
        <h2 className="mt-1 text-[15px] font-semibold">{nothingLate && !searching ? "Nothing is overdue" : "Nothing matches"}</h2>
        <p className="text-[13px] text-muted-foreground">{nothingLate && !searching ? "Every unpaid invoice is still within its due date." : "Try another name, or clear the search and the age filter."}</p>
        {searching && (
          <button type="button" onClick={onClear} className={cn(buttonVariants({ variant: "outline" }), "mt-2 h-8 px-3 text-[13px]")}>
            Clear search
          </button>
        )}
      </div>
    </div>
  )
}

/* ------------------------------ customers ------------------------------ */

const COLS: { key: CustomerSort; label: string; title?: string; icon?: typeof UsersIcon; w: number; right?: boolean }[] = [
  { key: "name", label: "Customer", icon: UsersIcon, w: 190 },
  { key: "outstanding", label: "Outstanding", icon: IndianRupeeIcon, w: 140, right: true },
  { key: "overdue", label: "Overdue", icon: CircleAlertIcon, w: 108, right: true },
  ...AGEING.map((a) => ({ key: a.key as CustomerSort, label: AGE_LABEL[a.key].replace(" days", ""), title: `${AGE_LABEL[a.key]}${a.key === "current" ? " (not yet due)" : " past due"}`, w: 100, right: true })),
  { key: "mostLate", label: "Most late", icon: HourglassIcon, w: 100, right: true },
]

function CustomersGrid({ customers, highlight }: { customers: CustomerBalance[]; highlight: AgeingKey | null }) {
  const overdueCustomers = customers.filter((c) => c.overdue > 0).length
  const router = useRouter()
  const [sort, setSort] = React.useState<{ by: CustomerSort; dir: "asc" | "desc" }>({ by: "outstanding", dir: "desc" })
  const rows = React.useMemo(() => sortCustomers(customers, sort.by, sort.dir), [customers, sort])
  const minWidth = 40 + COLS.reduce((s, c) => s + c.w, 0) + 84
  const sum = (f: (c: CustomerBalance) => number) => customers.reduce((s, c) => s + f(c), 0)
  const open = (c: CustomerBalance) => router.push(c.id ? `/clients/${encodeURIComponent(c.id)}` : `/invoices?view=sent&q=${encodeURIComponent(c.name)}`)

  return (
    <div className="relative min-h-0 flex-1 overflow-auto">
      <table className="w-full table-fixed border-separate border-spacing-0 text-[13px]" style={{ minWidth }}>
        <colgroup>
          <col style={{ width: 40 }} />
          {COLS.map((c) => (
            <col key={c.key} style={{ width: c.w }} />
          ))}
          <col style={{ width: 84 }} />
        </colgroup>
        <thead className="sticky top-0 z-20">
          <tr>
            <th scope="col" className={cn(cell.th, "sticky left-0 z-10 px-0")}>
              <span className="sr-only">Row</span>
            </th>
            {COLS.map((c, i) => {
              const on = sort.by === c.key
              const Arrow = sort.dir === "asc" ? ArrowUpIcon : ArrowDownIcon
              return (
                <th key={c.key} scope="col" aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={cn(cell.th, "p-0", i === 0 && "sticky left-10 z-10")}>
                  <button
                    type="button"
                    title={c.title}
                    onClick={() => setSort((s) => (s.by === c.key ? { by: c.key, dir: s.dir === "asc" ? "desc" : "asc" } : { by: c.key, dir: c.key === "name" ? "asc" : "desc" }))}
                    className={cn("flex h-full w-full items-center gap-1.5 px-3 outline-none hover:text-foreground focus-visible:bg-muted/60", c.right && "flex-row-reverse", on && "text-foreground", highlight === c.key && "text-foreground")}
                  >
                    {c.icon ? <c.icon className="size-3.5 shrink-0 opacity-80" /> : <span className={cn("size-2 shrink-0 rounded-[2px]", AGE_COLOR[c.key as AgeingKey])} />}
                    <span className="truncate">{c.label}</span>
                    {on && <Arrow className="size-3 shrink-0" />}
                  </button>
                </th>
              )
            })}
            <HeadCell label="Invoices" right className="border-r-0" />
          </tr>
        </thead>
        <tbody>
          {rows.map((c, i) => (
            <tr
              key={c.key}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a, button") || window.getSelection()?.toString()) return
                open(c)
              }}
              className={cn(cell.row, "cursor-pointer")}
            >
              <td className={cn(cell.td, "sticky left-0 z-[1] px-0 text-center text-xs text-muted-foreground tabular-nums")}>{i + 1}</td>
              <td className={cn(cell.td, "sticky left-10 z-[1]")}>
                <span className="flex min-w-0 items-center gap-2">
                  <ClientChip name={c.name} />
                  {c.id ? (
                    <Link href={`/clients/${encodeURIComponent(c.id)}`} className="truncate font-medium hover:underline">
                      {c.name}
                    </Link>
                  ) : (
                    <span className="truncate font-medium" title="Not saved as a client">
                      {c.name}
                    </span>
                  )}
                </span>
              </td>
              <td className={cn(cell.td, "text-right font-semibold tabular-nums")}>{money(c.outstanding)}</td>
              <td className={cn(cell.td, "text-right tabular-nums", c.overdue ? "font-medium text-red-600 dark:text-red-400" : "")}>{c.overdue ? money(c.overdue) : <Muted />}</td>
              {AGEING.map((a) => (
                <td key={a.key} className={cn(cell.td, "text-right tabular-nums", highlight === a.key && "bg-muted/40")}>
                  {c.buckets[a.key] ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span className={cn("size-2 rounded-[2px]", AGE_COLOR[a.key])} />
                      {money(c.buckets[a.key])}
                    </span>
                  ) : (
                    <Muted />
                  )}
                </td>
              ))}
              <td className={cn(cell.td, "text-right tabular-nums")}>
                {c.mostLate !== null ? (
                  <span className={cn(c.mostLate > 90 ? "font-medium text-red-600 dark:text-red-400" : c.mostLate > 30 ? "text-amber-700 dark:text-amber-400" : "")}>{c.mostLate} days</span>
                ) : (
                  <span className="text-muted-foreground" title={c.nextDue ? `Next due ${formatDate(c.nextDue)}` : undefined}>
                    Not due
                  </span>
                )}
              </td>
              <td className={cn(cell.td, "border-r-0 text-right text-muted-foreground tabular-nums")}>
                {c.invoices}
                {c.overdueInvoices > 0 && <span className="text-red-600 dark:text-red-400"> · {c.overdueInvoices} late</span>}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="sticky bottom-0 z-20">
          <tr>
            <td colSpan={2} className={cn(cell.tf, "sticky left-0 z-10 text-muted-foreground")}>
              {customers.length} customer{customers.length === 1 ? "" : "s"}
              {overdueCustomers > 0 && ` · ${overdueCustomers} late`}
            </td>
            <Total value={sum((c) => c.outstanding)} />
            <Total value={sum((c) => c.overdue)} tone="danger" />
            {AGEING.map((a) => (
              <Total key={a.key} value={sum((c) => c.buckets[a.key])} />
            ))}
            <td colSpan={2} className={cn(cell.tf, "border-r-0")} />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Total({ value, tone }: { value: number; tone?: "danger" }) {
  return (
    <td className={cn(cell.tf, "text-right tabular-nums")}>
      <span className="text-muted-foreground">Σ </span>
      <span className={cn("font-medium", tone === "danger" && value > 0 && "text-red-600 dark:text-red-400")}>{money(value)}</span>
    </td>
  )
}

/* ------------------------------- overdue -------------------------------- */

function OverdueGrid({ invoices }: { invoices: OverdueInvoice[] }) {
  const router = useRouter()
  const cols: [string, number][] = [
    ["#", 40],
    ["invoice", 150],
    ["client", 210],
    ["issued", 110],
    ["due", 110],
    ["late", 150],
    ["total", 120],
    ["balance", 130],
    ["seen", 110],
  ]
  const minWidth = cols.reduce((s, [, w]) => s + w, 0)
  const total = invoices.reduce((s, i) => s + i.balanceDue, 0)
  return (
    <div className="relative min-h-0 flex-1 overflow-auto">
      <table className="w-full table-fixed border-separate border-spacing-0 text-[13px]" style={{ minWidth }}>
        <colgroup>
          {cols.map(([k, w]) => (
            <col key={k} style={{ width: w }} />
          ))}
        </colgroup>
        <thead className="sticky top-0 z-20">
          <tr>
            <th scope="col" className={cn(cell.th, "sticky left-0 z-10 px-0")}>
              <span className="sr-only">Row</span>
            </th>
            <HeadCell icon={FileTextIcon} label="Invoice" className="sticky left-10 z-10" />
            <HeadCell icon={UsersIcon} label="Customer" />
            <HeadCell icon={CalendarIcon} label="Issued" />
            <HeadCell icon={CalendarIcon} label="Due" />
            <HeadCell icon={HourglassIcon} label="Late by" />
            <HeadCell label="Invoice total" right />
            <HeadCell icon={IndianRupeeIcon} label="Balance due" right />
            <HeadCell icon={EyeIcon} label="Client opened" className="border-r-0" />
          </tr>
        </thead>
        <tbody>
          {invoices.map((inv, i) => (
            <tr
              key={inv.id}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a, button") || window.getSelection()?.toString()) return
                router.push(`/invoices/${encodeURIComponent(inv.id)}`)
              }}
              className={cn(cell.row, "cursor-pointer")}
            >
              <td className={cn(cell.td, "sticky left-0 z-[1] px-0 text-center text-xs text-muted-foreground tabular-nums")}>{i + 1}</td>
              <td className={cn(cell.td, "sticky left-10 z-[1] tabular-nums")}>
                <Link href={`/invoices/${encodeURIComponent(inv.id)}`} className="font-medium text-brand hover:underline dark:text-[#6da2ff]">
                  {inv.number}
                </Link>
              </td>
              <td className={cell.td}>
                <span className="flex min-w-0 items-center gap-2">
                  <ClientChip name={inv.clientName || "?"} />
                  {inv.clientId ? (
                    <Link href={`/clients/${encodeURIComponent(inv.clientId)}`} className="truncate hover:underline">
                      {inv.clientName}
                    </Link>
                  ) : (
                    <span className="truncate">{inv.clientName || <Muted>No client</Muted>}</span>
                  )}
                </span>
              </td>
              <td className={cn(cell.td, "tabular-nums")}>{formatDate(inv.issueDate)}</td>
              <td className={cn(cell.td, "tabular-nums")}>{formatDate(inv.dueDate)}</td>
              <td className={cn(cell.td, "tabular-nums")}>
                <span className="inline-flex items-center gap-1.5">
                  <span className={cn("size-2 rounded-[2px]", AGE_COLOR[inv.age])} />
                  <span className={cn(inv.daysLate > 90 ? "font-medium text-red-600 dark:text-red-400" : inv.daysLate > 30 ? "text-amber-700 dark:text-amber-400" : "")}>
                    {inv.daysLate} day{inv.daysLate === 1 ? "" : "s"}
                  </span>
                </span>
              </td>
              <td className={cn(cell.td, "text-right text-muted-foreground tabular-nums")}>{money(inv.total)}</td>
              <td className={cn(cell.td, "text-right font-semibold tabular-nums")}>{money(inv.balanceDue)}</td>
              <td className={cn(cell.td, "border-r-0 text-muted-foreground tabular-nums")}>{inv.viewedAt ? formatDate(inv.viewedAt.slice(0, 10)) : <Muted>Not yet</Muted>}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="sticky bottom-0 z-20">
          <tr>
            <td colSpan={3} className={cn(cell.tf, "sticky left-0 z-10 text-muted-foreground")}>
              {invoices.length} overdue invoice{invoices.length === 1 ? "" : "s"}
            </td>
            <td colSpan={4} className={cell.tf} />
            <Total value={total} tone="danger" />
            <td className={cn(cell.tf, "border-r-0")} />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
