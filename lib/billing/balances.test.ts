import assert from "node:assert/strict"
import { test } from "node:test"

import { ageOf, buildBalances, customersCsv, overdueCsv, sortCustomers, type OpenInvoice } from "./balances.ts"
import { signed, summarize, transactionsCsv, txnHref, type Transaction } from "./transactions.ts"

const today = "2026-12-06"
const inv = (id: string, client: string | null, name: string, due: string | null, balance: number, total = balance): OpenInvoice => ({
  id,
  number: `INV-${id}`,
  clientId: client,
  clientName: name,
  issueDate: "2026-08-01",
  dueDate: due,
  total,
  balanceDue: balance,
  viewedAt: null,
})

test("ageOf: buckets by days past due", () => {
  assert.deepEqual(ageOf("2026-12-06", today), { key: "current", daysLate: 0 })
  assert.deepEqual(ageOf(null, today), { key: "current", daysLate: 0 })
  assert.deepEqual(ageOf("2026-12-05", today), { key: "d30", daysLate: 1 })
  assert.equal(ageOf("2026-11-06", today).key, "d30") // 30 days
  assert.equal(ageOf("2026-11-05", today).key, "d60") // 31
  assert.equal(ageOf("2026-09-07", today).key, "d90") // 90
  assert.equal(ageOf("2026-09-06", today).key, "d90p") // 91
})

test("buildBalances: per customer, totals and the overdue list", () => {
  const b = buildBalances(
    [
      inv("1", "c1", "Matrix Networks", "2026-10-10", 2448000), // 57 days
      inv("2", "c2", "Luminary", "2026-12-20", 2436000), // not due
      inv("3", "c3", "EchoWare", "2026-08-10", 784000), // 118 days
      inv("4", "c3", "EchoWare", "2026-12-30", 784000), // not due
      inv("5", "c3", "EchoWare", "2026-10-10", 784000), // 57 days
      inv("6", null, "Walk-in", null, 50000),
      inv("7", "c1", "Matrix Networks", "2026-10-10", 0), // settled: ignored
    ],
    today
  )
  assert.equal(b.outstanding, 2448000 + 2436000 + 784000 * 3 + 50000)
  assert.equal(b.overdue, 2448000 + 784000 * 2)
  assert.equal(b.openInvoices, 6)
  assert.equal(b.over90, 784000)
  assert.equal(b.over90Invoices, 1)
  assert.ok(Math.abs(b.overdueShare - b.overdue / b.outstanding) < 1e-9)
  assert.deepEqual(
    b.customers.map((c) => c.name),
    ["Matrix Networks", "Luminary", "EchoWare", "Walk-in"].sort((x, y) => {
      const o: Record<string, number> = { "Matrix Networks": 2448000, Luminary: 2436000, EchoWare: 2352000, "Walk-in": 50000 }
      return o[y]! - o[x]!
    })
  )
  const echo = b.customers.find((c) => c.id === "c3")!
  assert.deepEqual(echo.buckets, { current: 784000, d30: 0, d60: 784000, d90: 0, d90p: 784000 })
  assert.equal(echo.mostLate, 118)
  assert.equal(echo.overdueInvoices, 2)
  assert.equal(echo.nextDue, "2026-12-30")
  assert.equal(b.customers.find((c) => c.id === "c2")!.mostLate, null)
  assert.equal(b.customers.find((c) => c.name === "Walk-in")!.key, "name:walk-in")
  assert.deepEqual(
    b.overdueInvoices.map((i) => [i.id, i.daysLate, i.age]),
    [
      ["3", 118, "d90p"],
      ["1", 57, "d60"],
      ["5", 57, "d60"],
    ]
  )
  // ageing adds up to the total
  assert.equal(Object.values(b.ageing).reduce((s, a) => s + a.amount, 0), b.outstanding)
})

test("sortCustomers and CSV", () => {
  const b = buildBalances([inv("1", "a", "Beta", "2026-12-01", 100), inv("2", "b", "alpha", "2026-08-01", 50)], today)
  assert.deepEqual(sortCustomers(b.customers, "name", "asc").map((c) => c.name), ["alpha", "Beta"])
  assert.deepEqual(sortCustomers(b.customers, "mostLate", "desc").map((c) => c.name), ["alpha", "Beta"])
  const csv = customersCsv([{ ...b.customers[0]!, name: "=HYPERLINK(evil)" }])
  assert.ok(csv.startsWith("Customer,Outstanding"))
  assert.ok(csv.includes("'=HYPERLINK(evil)"), "formula-safe")
  assert.ok(overdueCsv(b.overdueInvoices).includes("INV-2,alpha,2026-08-01,2026-08-01,127,90+ days,0.50,0.50"))
})

const txn = (p: Partial<Transaction>): Transaction => ({
  id: "t",
  kind: "payment",
  date: "2026-12-01",
  createdAt: "2026-12-01T10:00:00Z",
  clientId: "c1",
  clientName: "Acme",
  docId: "inv1",
  docNumber: "INV-1",
  invoiceNumber: null,
  mode: "upi",
  reference: null,
  note: null,
  amount: 10000,
  tds: 0,
  receiptId: null,
  receiptNumber: null,
  status: "completed",
  ...p,
})

test("transactions: summary, signs, links, CSV", () => {
  const list = [
    txn({ id: "a", amount: 100000, tds: 10000, mode: "bank_transfer" }),
    txn({ id: "b", amount: 50000, date: "2026-11-15" }),
    txn({ id: "c", kind: "refund", amount: 20000, docId: "cn1", docNumber: "CN-1", invoiceNumber: "INV-1", date: "2026-12-02" }),
    txn({ id: "d", amount: 999999, status: "deleted" }),
  ]
  const s = summarize(list)
  assert.equal(s.moneyIn, 150000)
  assert.equal(s.moneyOut, 20000)
  assert.equal(s.net, 130000)
  assert.equal(s.tds, 10000)
  assert.equal(s.count, 3)
  assert.deepEqual(s.byMode, { bank_transfer: 100000, upi: 50000 })
  assert.deepEqual(s.months, [
    { key: "2026-11", in: 50000, out: 0 },
    { key: "2026-12", in: 100000, out: 20000 },
  ])
  assert.equal(signed(list[2]!), -20000)
  assert.equal(signed(list[3]!), 0)
  assert.equal(txnHref(list[2]!), "/credit-notes/cn1")
  assert.equal(txnHref({ kind: "payment", docId: "inv1", receiptId: "r1" }), "/receipts/r1")
  const csv = transactionsCsv(list, (m) => m.toUpperCase())
  assert.ok(csv.includes("2026-12-02,Refund paid,Acme,CN-1,INV-1,UPI,,-200.00,,,Refunded,"))
  assert.ok(csv.includes(",Deleted,"))
})
