import assert from "node:assert/strict"
import { test } from "node:test"

import { DEFAULT_PREFS, KINDS, NOTIFICATION_KINDS, dayBucket, describe, dueIn, money, normalizePrefs, timeAgo, type NotificationItem } from "./kinds.ts"

const item = (kind: NotificationItem["kind"], data: NotificationItem["data"], extra: Partial<NotificationItem> = {}) => ({
  kind,
  entityType: kind.startsWith("quote") ? ("quote" as const) : ("invoice" as const),
  entityId: "inv_1",
  data,
  count: 1,
  ...extra,
})

test("every kind has words, a group and defaults", () => {
  for (const k of NOTIFICATION_KINDS) {
    assert.ok(KINDS[k].label && KINDS[k].hint, k)
    const d = describe(item(k, {}), "2026-12-06")
    assert.ok(d.title.length > 5, k)
    assert.ok(!/\s{2}|undefined|null/.test(d.title), `${k}: ${d.title}`)
  }
})

test("defaults match the database: emails only for answers, overdue and failures", () => {
  const emailed = NOTIFICATION_KINDS.filter((k) => DEFAULT_PREFS.kinds[k].email)
  assert.deepEqual(emailed, ["quote_accepted", "quote_declined", "invoice_overdue", "email_failed"])
  assert.ok(NOTIFICATION_KINDS.every((k) => DEFAULT_PREFS.kinds[k].app))
  assert.equal(DEFAULT_PREFS.email, "instant")
})

test("normalizePrefs keeps what's valid and fills the rest", () => {
  const p = normalizePrefs({ email: "daily", kinds: { invoice_viewed: { email: true }, nope: { app: false }, quote_expired: { app: "yes" } } })
  assert.equal(p.email, "daily")
  assert.deepEqual(p.kinds.invoice_viewed, { app: true, email: true })
  assert.deepEqual(p.kinds.quote_expired, DEFAULT_PREFS.kinds.quote_expired)
  assert.ok(!("nope" in p.kinds))
  assert.deepEqual(normalizePrefs(null), DEFAULT_PREFS)
  assert.equal(normalizePrefs({ email: "hourly" }).email, "instant")
})

test("money: Indian grouping for rupees, whole units", () => {
  assert.equal(money(1180000), "₹11,800")
  assert.equal(money(1_00_00_000_00), "₹1,00,00,000")
  assert.equal(money(12345), "₹123.45")
  assert.equal(money(120000, "USD"), "$1,200")
  assert.equal(money(undefined), "")
})

test("describe reads like a person wrote it", () => {
  const today = "2026-12-06"
  assert.deepEqual(describe(item("invoice_viewed", { number: "INV-042", client: "Acme Corp", balance: 1180000 }), today), {
    title: "Acme Corp opened invoice INV-042",
    detail: "₹11,800 due",
    href: "/invoices/inv_1",
    tone: "info",
  })
  assert.equal(describe(item("invoice_viewed", { number: "INV-042", client: "Acme" }, { count: 3 }), today).detail, "Opened 3 times")
  assert.equal(describe(item("invoice_due_soon", { number: "INV-7", due_date: "2026-12-07", client: "Beta", balance: 50000 }), today).title, "Invoice INV-7 is due tomorrow")
  const acc = describe(item("quote_accepted", { number: "QT-1", name: "Ravi Kumar", amount: 500000, invoice_id: "inv_9" }), today)
  assert.equal(acc.title, "Ravi Kumar accepted quote QT-1")
  assert.equal(acc.extra?.href, "/invoices/inv_9")
  assert.equal(describe(item("quote_declined", { number: "PI-2", quote_kind: "proforma", comment: "Too pricey" }), today).detail, "“Too pricey”")
  assert.equal(describe(item("invoice_overdue", { number: "INV-2", client: "Acme", balance: 50000, due_date: "2026-12-04" }), today).detail, "Acme · ₹500 unpaid · was due 4 Dec")
})

test("dueIn and time labels", () => {
  assert.equal(dueIn("2026-12-06", "2026-12-06"), "today")
  assert.equal(dueIn("2026-12-09", "2026-12-06"), "in 3 days")
  assert.equal(dueIn("2027-01-20", "2026-12-06"), "on 20 Jan 2027")
  const now = Date.parse("2026-12-06T10:00:00Z")
  assert.equal(timeAgo("2026-12-06T09:59:40Z", now), "just now")
  assert.equal(timeAgo("2026-12-06T09:30:00Z", now), "30m ago")
  assert.equal(timeAgo("2026-12-06T05:00:00Z", now), "5h ago")
  assert.equal(dayBucket("2026-12-05T20:00:00Z", "2026-12-06"), "Today") // 01:30 IST on the 6th
  assert.equal(dayBucket("2026-12-05T10:00:00Z", "2026-12-06"), "Yesterday")
  assert.equal(dayBucket("2026-11-01T10:00:00Z", "2026-12-06"), "Older")
})
