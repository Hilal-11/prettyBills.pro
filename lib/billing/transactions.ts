/**
 * Transactions: every rupee that moved, in one list. Money in is the
 * payments you recorded against invoices (with the TDS the client kept back);
 * money out is the refunds you paid from credit notes. Deleted payments and
 * refunds stay visible (status "deleted") when asked for, so the books add up.
 * Pure, so it's tested directly.
 */
import { PAYMENT_MODES, type PaymentMode } from "./modes.ts"

export type TxnKind = "payment" | "refund"
export type TxnStatus = "completed" | "deleted"

export type Transaction = {
  id: string
  kind: TxnKind
  /** yyyy-mm-dd: paid on / refunded on */
  date: string
  createdAt: string
  clientId: string | null
  clientName: string
  /** The invoice paid, or the credit note refunded. */
  docId: string
  docNumber: string
  /** For refunds: the invoice the credit note was raised against. */
  invoiceNumber: string | null
  mode: PaymentMode
  reference: string | null
  note: string | null
  /** paise, always positive; `kind` says which way it went */
  amount: number
  /** TDS the client deducted (payments only) */
  tds: number
  receiptId: string | null
  receiptNumber: string | null
  status: TxnStatus
}

export type TxnDirection = "all" | "in" | "out"

export const isDirection = (v: unknown): v is TxnDirection => v === "all" || v === "in" || v === "out"

/** + for money in, − for money out. Deleted ones count as nothing. */
export const signed = (t: Transaction) => (t.status === "deleted" ? 0 : t.kind === "payment" ? t.amount : -t.amount)

export function txnHref(t: Pick<Transaction, "kind" | "docId" | "receiptId">) {
  if (t.kind === "refund") return `/credit-notes/${encodeURIComponent(t.docId)}`
  return t.receiptId ? `/receipts/${encodeURIComponent(t.receiptId)}` : `/invoices/${encodeURIComponent(t.docId)}`
}

/** Newest first: by date, then when it was recorded. */
export const byNewest = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)

export type TxnSummary = {
  moneyIn: number
  moneyOut: number
  net: number
  tds: number
  count: number
  inCount: number
  outCount: number
  byMode: Partial<Record<PaymentMode, number>>
  /** yyyy-mm → in / out, oldest first */
  months: { key: string; in: number; out: number }[]
}

export function summarize(list: Transaction[]): TxnSummary {
  const s: TxnSummary = { moneyIn: 0, moneyOut: 0, net: 0, tds: 0, count: 0, inCount: 0, outCount: 0, byMode: {}, months: [] }
  const months = new Map<string, { key: string; in: number; out: number }>()
  for (const t of list) {
    if (t.status === "deleted") continue
    s.count++
    const m = months.get(t.date.slice(0, 7)) ?? { key: t.date.slice(0, 7), in: 0, out: 0 }
    if (t.kind === "payment") {
      s.moneyIn += t.amount
      s.tds += t.tds
      s.inCount++
      m.in += t.amount
      s.byMode[t.mode] = (s.byMode[t.mode] ?? 0) + t.amount
    } else {
      s.moneyOut += t.amount
      s.outCount++
      m.out += t.amount
    }
    months.set(m.key, m)
  }
  s.net = s.moneyIn - s.moneyOut
  s.months = [...months.values()].sort((a, b) => a.key.localeCompare(b.key))
  return s
}

/** The modes money came in by, biggest first. */
export const topModes = (s: TxnSummary) => PAYMENT_MODES.filter((m) => s.byMode[m]).sort((a, b) => (s.byMode[b] ?? 0) - (s.byMode[a] ?? 0))

/* --------------------------------- CSV --------------------------------- */

const csvCell = (v: string | number | null) => {
  const s = v === null ? "" : String(v)
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}
const rupees = (p: number) => (p / 100).toFixed(2)

export function transactionsCsv(list: Transaction[], modeLabel: (m: PaymentMode) => string) {
  const rows: (string | number | null)[][] = [
    ["Date", "Type", "Customer", "Against", "Invoice", "Method", "Reference", "Amount", "TDS", "Receipt", "Status", "Note"],
    ...list.map((t) => [
      t.date,
      t.kind === "payment" ? "Payment received" : "Refund paid",
      t.clientName,
      t.docNumber,
      t.invoiceNumber ?? (t.kind === "payment" ? t.docNumber : null),
      modeLabel(t.mode),
      t.reference,
      rupees(t.kind === "payment" ? t.amount : -t.amount),
      t.tds ? rupees(t.tds) : null,
      t.receiptNumber,
      t.status === "deleted" ? "Deleted" : t.kind === "payment" ? "Received" : "Refunded",
      t.note,
    ]),
  ]
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n"
}
