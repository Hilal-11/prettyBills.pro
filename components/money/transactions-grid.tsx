"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowDownLeftIcon, ArrowUpRightIcon, CalendarIcon, CircleDotIcon, FileTextIcon, HashIcon, IndianRupeeIcon, ReceiptTextIcon, UsersIcon, WalletIcon } from "lucide-react"
import { cn } from "cn"

import { cell, HeadCell } from "@/components/app/data-table"
import { ClientChip } from "@/components/invoices/client-chip"
import { ModeIcon } from "@/components/payments/mode-icon"
import { formatDate } from "@/lib/billing/dates"
import { MODE_LABEL } from "@/lib/billing/modes"
import { formatINR } from "@/lib/billing/money"
import { txnHref, type Transaction, type TxnSummary } from "@/lib/billing/transactions"

const Muted = ({ children = "—" }: { children?: React.ReactNode }) => <span className="text-muted-foreground/60">{children}</span>

/**
 * Every payment in and refund out, edge to edge: date, which way, customer,
 * the invoice or credit note, method, reference, the amount (+ in, − out),
 * TDS when there is any, the receipt and a status. The footer totals
 * everything that matched, not just the rows shown.
 */
export function TransactionsGrid({ rows, summary, showClient = true, after }: { rows: Transaction[]; summary: TxnSummary; showClient?: boolean; after?: React.ReactNode }) {
  const router = useRouter()
  const tds = summary.tds > 0 || rows.some((t) => t.tds > 0)
  const cols: [string, number][] = [
    ["#", 40],
    ["date", 108],
    ["type", 132],
    ...(showClient ? ([["client", 190]] as [string, number][]) : []),
    ["doc", 150],
    ["mode", 132],
    ["reference", 130],
    ["amount", 124],
    ...(tds ? ([["tds", 100]] as [string, number][]) : []),
    ["receipt", 130],
    ["status", 112],
  ]
  const minWidth = cols.reduce((s, [, w]) => s + w, 0)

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
            <HeadCell icon={CalendarIcon} label="Date" className="sticky left-10 z-10" />
            <HeadCell icon={ArrowDownLeftIcon} label="Type" />
            {showClient && <HeadCell icon={UsersIcon} label="Customer" />}
            <HeadCell icon={FileTextIcon} label="Against" />
            <HeadCell icon={WalletIcon} label="Method" />
            <HeadCell icon={HashIcon} label="Reference" />
            <HeadCell icon={IndianRupeeIcon} label="Amount" right />
            {tds && <HeadCell label="TDS" right />}
            <HeadCell icon={ReceiptTextIcon} label="Receipt" />
            <HeadCell icon={CircleDotIcon} label="Status" className="border-r-0" />
          </tr>
        </thead>
        <tbody>
          {rows.map((t, i) => {
            const out = t.kind === "refund"
            const gone = t.status === "deleted"
            return (
              <tr
                key={`${t.kind}-${t.id}`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("a, button") || window.getSelection()?.toString()) return
                  router.push(txnHref(t))
                }}
                className={cn(cell.row, "cursor-pointer", gone && "text-muted-foreground")}
              >
                <td className={cn(cell.td, "sticky left-0 z-[1] px-0 text-center text-xs text-muted-foreground tabular-nums")}>{i + 1}</td>
                <td className={cn(cell.td, "sticky left-10 z-[1] tabular-nums")}>{formatDate(t.date)}</td>
                <td className={cell.td}>
                  <span className="inline-flex items-center gap-1.5">
                    <span className={cn("grid size-5 place-items-center rounded-md", out ? "bg-amber-500/12 text-amber-700 dark:text-amber-400" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400")}>
                      {out ? <ArrowUpRightIcon className="size-3" /> : <ArrowDownLeftIcon className="size-3" />}
                    </span>
                    {out ? "Refund" : "Payment"}
                  </span>
                </td>
                {showClient && (
                  <td className={cell.td}>
                    {t.clientName ? (
                      <span className="flex min-w-0 items-center gap-2">
                        <ClientChip name={t.clientName} />
                        {t.clientId ? (
                          <Link href={`/clients/${encodeURIComponent(t.clientId)}`} className="truncate hover:underline">
                            {t.clientName}
                          </Link>
                        ) : (
                          <span className="truncate">{t.clientName}</span>
                        )}
                      </span>
                    ) : (
                      <Muted />
                    )}
                  </td>
                )}
                <td className={cn(cell.td, "tabular-nums")} title={out && t.invoiceNumber ? `Credit note against ${t.invoiceNumber}` : undefined}>
                  <Link href={out ? `/credit-notes/${encodeURIComponent(t.docId)}` : `/invoices/${encodeURIComponent(t.docId)}`} className="font-medium hover:underline">
                    {t.docNumber}
                  </Link>
                </td>
                <td className={cell.td}>
                  <span className="flex items-center gap-1.5">
                    <ModeIcon mode={t.mode} className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{MODE_LABEL[t.mode]}</span>
                  </span>
                </td>
                <td className={cn(cell.td, "text-muted-foreground tabular-nums")} title={t.note ?? undefined}>
                  {t.reference || <Muted />}
                </td>
                <td className={cn(cell.td, "text-right font-semibold tabular-nums", gone ? "line-through decoration-1" : out ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400")}>
                  {out ? "−" : "+"}
                  {formatINR(t.amount)}
                </td>
                {tds && <td className={cn(cell.td, "text-right text-muted-foreground tabular-nums")}>{t.tds ? formatINR(t.tds) : <Muted />}</td>}
                <td className={cn(cell.td, "tabular-nums")}>
                  {t.receiptId ? (
                    <Link href={`/receipts/${encodeURIComponent(t.receiptId)}`} className="text-brand hover:underline dark:text-[#6da2ff]">
                      {t.receiptNumber}
                    </Link>
                  ) : (
                    <Muted />
                  )}
                </td>
                <td className={cn(cell.td, "border-r-0")}>
                  <Status t={t} />
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot className="sticky bottom-0 z-20">
          <tr>
            <td colSpan={showClient ? 4 : 3} className={cn(cell.tf, "sticky left-0 z-10 text-muted-foreground")}>
              {summary.count} transaction{summary.count === 1 ? "" : "s"}
              {rows.length < summary.count && ` · showing ${rows.length}`}
            </td>
            <td colSpan={3} className={cn(cell.tf, "text-right text-muted-foreground")}>
              In {formatINR(summary.moneyIn, { decimals: false })}
              {summary.moneyOut > 0 && ` · Out ${formatINR(summary.moneyOut, { decimals: false })}`}
            </td>
            <td className={cn(cell.tf, "text-right tabular-nums")}>
              <span className="text-muted-foreground">Net </span>
              <span className="font-medium">{formatINR(summary.net, { decimals: false })}</span>
            </td>
            {tds && (
              <td className={cn(cell.tf, "text-right tabular-nums")}>
                <span className="text-muted-foreground">Σ </span>
                <span className="font-medium">{formatINR(summary.tds, { decimals: false })}</span>
              </td>
            )}
            <td colSpan={2} className={cn(cell.tf, "border-r-0")} />
          </tr>
        </tfoot>
      </table>
      {after}
    </div>
  )
}

function Status({ t }: { t: Transaction }) {
  const [label, cls] =
    t.status === "deleted"
      ? ["Deleted", "border-border bg-muted text-muted-foreground"]
      : t.kind === "refund"
        ? ["Refunded", "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300"]
        : ["Received", "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"]
  return <span className={cn("inline-flex h-5 items-center rounded-md border px-1.5 text-[11px] font-medium", cls)}>{label}</span>
}
