/**
 * Balances: who owes you what, and how late it is. Worked out from the open
 * invoices (sent, viewed or part-paid with something still to collect), with
 * the same ageing buckets as the dashboard chart (AGEING in dashboard.ts):
 * not yet due, 1–30, 31–60, 61–90 and 90+ days past the due date.
 * Pure, so it's tested directly and runs on the server.
 */
import { AGEING, type AgeingKey } from "./dashboard.ts"
import { daysBetween } from "./dates.ts"

export { AGEING, type AgeingKey }

export type OpenInvoice = {
  id: string
  number: string
  clientId: string | null
  clientName: string
  issueDate: string
  dueDate: string | null
  total: number
  /** paise still to collect */
  balanceDue: number
  viewedAt: string | null
}

export type Buckets = Record<AgeingKey, number>

export type CustomerBalance = {
  /** client id, or "name:<lower name>" for invoices without a saved client */
  key: string
  id: string | null
  name: string
  outstanding: number
  overdue: number
  buckets: Buckets
  invoices: number
  overdueInvoices: number
  /** Days the oldest unpaid invoice is past due; null when nothing is late. */
  mostLate: number | null
  /** The next due date among what isn't late yet. */
  nextDue: string | null
}

export type OverdueInvoice = OpenInvoice & { daysLate: number; age: AgeingKey }

export type Balances = {
  outstanding: number
  overdue: number
  /** 0–1: the share of what's owed that's late */
  overdueShare: number
  over90: number
  over90Invoices: number
  customers: CustomerBalance[]
  overdueInvoices: OverdueInvoice[]
  openInvoices: number
  ageing: Record<AgeingKey, { amount: number; count: number }>
}

const emptyBuckets = (): Buckets => ({ current: 0, d30: 0, d60: 0, d90: 0, d90p: 0 })

/** Which bucket a balance falls in, by days past its due date (no due date = not yet due). */
export function ageOf(dueDate: string | null, today: string): { key: AgeingKey; daysLate: number } {
  const late = dueDate ? daysBetween(dueDate, today) : 0
  const key: AgeingKey = late <= 0 ? "current" : late <= 30 ? "d30" : late <= 60 ? "d60" : late <= 90 ? "d90" : "d90p"
  return { key, daysLate: Math.max(0, late) }
}

export function buildBalances(invoices: OpenInvoice[], today: string): Balances {
  const ageing = Object.fromEntries(AGEING.map((a) => [a.key, { amount: 0, count: 0 }])) as Balances["ageing"]
  const byClient = new Map<string, CustomerBalance>()
  const overdueInvoices: OverdueInvoice[] = []
  let outstanding = 0
  let overdue = 0
  let open = 0

  for (const inv of invoices) {
    if (!(inv.balanceDue > 0)) continue
    open++
    const { key, daysLate } = ageOf(inv.dueDate, today)
    const name = inv.clientName.trim() || "Unnamed client"
    const ck = inv.clientId ?? `name:${name.toLowerCase()}`
    const c = byClient.get(ck) ?? { key: ck, id: inv.clientId, name, outstanding: 0, overdue: 0, buckets: emptyBuckets(), invoices: 0, overdueInvoices: 0, mostLate: null, nextDue: null }
    c.outstanding += inv.balanceDue
    c.buckets[key] += inv.balanceDue
    c.invoices++
    ageing[key].amount += inv.balanceDue
    ageing[key].count++
    outstanding += inv.balanceDue
    if (key !== "current") {
      c.overdue += inv.balanceDue
      c.overdueInvoices++
      c.mostLate = Math.max(c.mostLate ?? 0, daysLate)
      overdue += inv.balanceDue
      overdueInvoices.push({ ...inv, daysLate, age: key })
    } else if (inv.dueDate && (!c.nextDue || inv.dueDate < c.nextDue)) {
      c.nextDue = inv.dueDate
    }
    byClient.set(ck, c)
  }

  return {
    outstanding,
    overdue,
    overdueShare: outstanding ? overdue / outstanding : 0,
    over90: ageing.d90p.amount,
    over90Invoices: ageing.d90p.count,
    customers: sortCustomers([...byClient.values()], "outstanding", "desc"),
    overdueInvoices: overdueInvoices.sort((a, b) => b.daysLate - a.daysLate || b.balanceDue - a.balanceDue),
    openInvoices: open,
    ageing,
  }
}

export type CustomerSort = "name" | "outstanding" | "overdue" | AgeingKey | "mostLate"

export function sortCustomers(list: CustomerBalance[], by: CustomerSort, dir: "asc" | "desc") {
  const value = (c: CustomerBalance): number | string =>
    by === "name" ? c.name.toLowerCase() : by === "outstanding" ? c.outstanding : by === "overdue" ? c.overdue : by === "mostLate" ? (c.mostLate ?? -1) : c.buckets[by]
  const sign = dir === "asc" ? 1 : -1
  return [...list].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    const d = typeof x === "string" ? x.localeCompare(y as string) : x - (y as number)
    return d * sign || b.outstanding - a.outstanding || a.name.localeCompare(b.name)
  })
}

/* --------------------------------- CSV --------------------------------- */

const csvCell = (v: string | number | null) => {
  const s = v === null ? "" : String(v)
  // a leading = + - @ would run as a formula in a spreadsheet
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}
const rupees = (p: number) => (p / 100).toFixed(2)
const toCsv = (rows: (string | number | null)[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n"

export function customersCsv(list: CustomerBalance[]) {
  return toCsv([
    ["Customer", "Outstanding", "Overdue", "Not yet due", "1-30 days", "31-60 days", "61-90 days", "90+ days", "Most late (days)", "Open invoices"],
    ...list.map((c) => [c.name, rupees(c.outstanding), rupees(c.overdue), ...AGEING.map((a) => rupees(c.buckets[a.key])), c.mostLate, c.invoices]),
  ])
}

export function overdueCsv(list: OverdueInvoice[]) {
  return toCsv([
    ["Invoice", "Customer", "Issued", "Due", "Days late", "Age", "Invoice total", "Balance due"],
    ...list.map((i) => [i.number, i.clientName, i.issueDate, i.dueDate, i.daysLate, AGEING.find((a) => a.key === i.age)!.label, rupees(i.total), rupees(i.balanceDue)]),
  ])
}
