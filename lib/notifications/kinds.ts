/**
 * Notifications: what each kind is, its defaults, and the words for it. One
 * place for the bell, the Notifications page, Settings and the emails, so
 * they always say the same thing. No server or browser imports: the tests
 * run it directly.
 *
 * The defaults must match private.notify() in
 * supabase/migrations/20261204000000_notifications.sql.
 */

export const NOTIFICATION_KINDS = [
  "invoice_viewed",
  "invoice_downloaded",
  "quote_viewed",
  "quote_accepted",
  "quote_declined",
  "invoice_due_soon",
  "invoice_overdue",
  "quote_expired",
  "email_failed",
] as const

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]

export type NotificationGroup = "clients" | "quotes" | "due" | "problems"

export type KindInfo = {
  /** Settings row label. */
  label: string
  /** Settings row hint: when it fires. */
  hint: string
  group: NotificationGroup
  defaults: { app: boolean; email: boolean }
}

export const KINDS: Record<NotificationKind, KindInfo> = {
  invoice_viewed: { label: "Invoice opened", hint: "A client opens the link to an invoice. Opening it again later counts on the same notification.", group: "clients", defaults: { app: true, email: false } },
  invoice_downloaded: { label: "Invoice PDF downloaded", hint: "A client downloads the PDF from the invoice link.", group: "clients", defaults: { app: true, email: false } },
  quote_viewed: { label: "Quote opened", hint: "A client opens a quote or proforma you sent.", group: "clients", defaults: { app: true, email: false } },
  quote_accepted: { label: "Quote accepted", hint: "A client accepts a quote or proforma online.", group: "quotes", defaults: { app: true, email: true } },
  quote_declined: { label: "Quote declined", hint: "A client declines a quote, with their reason if they gave one.", group: "quotes", defaults: { app: true, email: true } },
  invoice_due_soon: { label: "Invoice due soon", hint: "An unpaid invoice falls due in the next 3 days.", group: "due", defaults: { app: true, email: false } },
  invoice_overdue: { label: "Invoice overdue", hint: "An unpaid invoice passes its due date.", group: "due", defaults: { app: true, email: true } },
  quote_expired: { label: "Quote expired", hint: "A quote reaches its valid-until date without an answer.", group: "due", defaults: { app: true, email: false } },
  email_failed: { label: "Email couldn't be sent", hint: "An automatic receipt email to a client failed.", group: "problems", defaults: { app: true, email: true } },
}

export const GROUPS: { id: NotificationGroup; label: string; hint: string }[] = [
  { id: "clients", label: "Client activity", hint: "When clients open what you sent." },
  { id: "quotes", label: "Quote answers", hint: "When clients accept or decline." },
  { id: "due", label: "Due dates", hint: "Checked every morning." },
  { id: "problems", label: "Problems", hint: "Things that need you to step in." },
]

export const kindsIn = (group: NotificationGroup) => NOTIFICATION_KINDS.filter((k) => KINDS[k].group === group)

/* -------------------------------- prefs -------------------------------- */

/** When emails go out: as it happens, one summary each morning, or never. */
export type EmailTiming = "instant" | "daily" | "off"

export type NotificationPrefs = {
  email: EmailTiming
  kinds: Record<NotificationKind, { app: boolean; email: boolean }>
}

export const DEFAULT_PREFS: NotificationPrefs = {
  email: "instant",
  kinds: Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, { ...KINDS[k].defaults }])) as NotificationPrefs["kinds"],
}

const isKind = (k: string): k is NotificationKind => (NOTIFICATION_KINDS as readonly string[]).includes(k)

/** Whatever is stored (or posted), made whole: unknown keys dropped, missing ones defaulted. */
export function normalizePrefs(raw: unknown): NotificationPrefs {
  const src = raw && typeof raw === "object" ? (raw as { email?: unknown; kinds?: unknown }) : {}
  const email: EmailTiming = src.email === "daily" || src.email === "off" || src.email === "instant" ? src.email : DEFAULT_PREFS.email
  const kinds = { ...DEFAULT_PREFS.kinds }
  if (src.kinds && typeof src.kinds === "object") {
    for (const [k, v] of Object.entries(src.kinds as Record<string, unknown>)) {
      if (!isKind(k) || !v || typeof v !== "object") continue
      const { app, email: mail } = v as { app?: unknown; email?: unknown }
      kinds[k] = { app: typeof app === "boolean" ? app : kinds[k].app, email: typeof mail === "boolean" ? mail : kinds[k].email }
    }
  }
  return { email, kinds }
}

/* --------------------------------- items -------------------------------- */

/** What the database stores in `data` (all optional: older rows, other kinds). */
export type NotificationData = {
  number?: string
  client?: string | null
  /** paise */
  amount?: number
  /** paise still to collect */
  balance?: number
  currency?: string
  due_date?: string | null
  valid_until?: string | null
  revision?: number
  quote_kind?: "quote" | "proforma"
  name?: string
  comment?: string
  expired?: boolean
  /** the draft invoice made from an accepted quote */
  invoice_id?: string
  error?: string
}

export type NotificationItem = {
  id: string
  kind: NotificationKind
  entityType: "invoice" | "quote" | "receipt"
  entityId: string
  data: NotificationData
  count: number
  readAt: string | null
  createdAt: string
  lastAt: string
}

/** Inbox filters (the page's tabs; the bell uses all / unread). */
export type NotificationFilter = "all" | "unread" | NotificationGroup

export const FILTERS: { id: NotificationFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "clients", label: "Client activity" },
  { id: "quotes", label: "Quote answers" },
  { id: "due", label: "Due dates" },
]

export const isFilter = (f: unknown): f is NotificationFilter => f === "all" || f === "unread" || f === "clients" || f === "quotes" || f === "due" || f === "problems"

/* -------------------------------- words --------------------------------- */

export type Tone = "info" | "good" | "bad" | "warn"

export type Described = {
  title: string
  detail?: string
  href: string
  tone: Tone
  /** A second link, e.g. the draft invoice made from an accepted quote. */
  extra?: { label: string; href: string }
}

/** ₹11,800 / $1,200: whole units, Indian grouping for rupees. */
export function money(paise: number | undefined, currency = "INR") {
  if (typeof paise !== "number" || !Number.isFinite(paise)) return ""
  const value = Math.round(paise) / 100
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: value % 1 ? 2 : 0 }).format(value)
  } catch {
    return `${currency} ${value.toLocaleString("en-IN")}`
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** 2026-12-08 → 8 Dec (with the year when it isn't `today`'s). */
export function shortDate(iso: string | null | undefined, today?: string) {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return ""
  const label = `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}`
  return today && today.slice(0, 4) !== m[1] ? `${label} ${m[1]}` : label
}

const dayDiff = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000)

/** "today", "tomorrow", "in 3 days", "on 8 Dec" for a due date seen from `today`. */
export function dueIn(due: string, today: string) {
  const d = dayDiff(today, due)
  if (d === 0) return "today"
  if (d === 1) return "tomorrow"
  if (d > 1 && d <= 6) return `in ${d} days`
  if (d < 0) return `${shortDate(due, today)} (${-d === 1 ? "yesterday" : `${-d} days ago`})`
  return `on ${shortDate(due, today)}`
}

export function hrefFor(type: NotificationItem["entityType"], id: string) {
  const enc = encodeURIComponent(id)
  return type === "invoice" ? `/invoices/${enc}` : type === "quote" ? `/quotes/${enc}` : `/receipts/${enc}`
}

const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" · ")

/**
 * The words for one notification. `today` (yyyy-mm-dd, IST) makes due dates
 * read as "tomorrow" or "in 2 days" when shown, not when the row was made.
 */
export function describe(n: Pick<NotificationItem, "kind" | "entityType" | "entityId" | "data" | "count">, today: string): Described {
  const d = n.data ?? {}
  const href = hrefFor(n.entityType, n.entityId)
  const client = d.client?.trim() || "Your client"
  const num = d.number?.trim() || ""
  const amount = money(d.amount, d.currency)
  const balance = money(d.balance ?? d.amount, d.currency)
  const doc = d.quote_kind === "proforma" ? "proforma" : "quote"
  const times = n.count > 1 ? `${n.count} times` : ""

  switch (n.kind) {
    case "invoice_viewed":
      return { title: `${client} opened invoice ${num}`.trim(), detail: join(times && `Opened ${times}`, balance && `${balance} due`), href, tone: "info" }
    case "invoice_downloaded":
      return { title: `${client} downloaded invoice ${num}`.trim(), detail: join(times && `Downloaded ${times}`, balance && `${balance} due`), href, tone: "info" }
    case "quote_viewed":
      return { title: `${client} opened ${doc} ${num}`.trim(), detail: join(amount, d.valid_until && `valid until ${shortDate(d.valid_until, today)}`), href, tone: "info" }
    case "quote_accepted":
      return {
        title: `${d.name?.trim() || client} accepted ${doc} ${num}`.trim(),
        detail: join(amount, d.expired && "after it expired, so check the price still stands", d.invoice_id && "draft invoice created"),
        href,
        tone: "good",
        extra: d.invoice_id ? { label: "Open draft invoice", href: hrefFor("invoice", d.invoice_id) } : undefined,
      }
    case "quote_declined":
      return { title: `${d.name?.trim() || client} declined ${doc} ${num}`.trim(), detail: d.comment?.trim() ? `“${d.comment.trim()}”` : amount, href, tone: "bad" }
    case "invoice_due_soon":
      return { title: `Invoice ${num} is due ${d.due_date ? dueIn(d.due_date, today) : "soon"}`.replace(/\s+/g, " "), detail: join(d.client?.trim(), balance && `${balance} to collect`), href, tone: "warn" }
    case "invoice_overdue":
      return { title: `Invoice ${num} is overdue`.replace(/\s+/g, " "), detail: join(d.client?.trim(), balance && `${balance} unpaid`, d.due_date && `was due ${shortDate(d.due_date, today)}`), href, tone: "bad" }
    case "quote_expired":
      return { title: `${doc === "proforma" ? "Proforma" : "Quote"} ${num} expired without an answer`.replace(/\s+/g, " "), detail: join(d.client?.trim(), amount), href, tone: "warn" }
    case "email_failed":
      return { title: `Receipt ${num} couldn't be emailed`.replace(/\s+/g, " "), detail: d.error?.trim() || "Open it to send it again or share the link.", href, tone: "bad" }
  }
}

/** "just now", "5m", "3h", "yesterday", "4 Dec" from an ISO timestamp. */
export function timeAgo(iso: string, now = Date.now(), today?: string) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 45) return "just now"
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`
  if (s < 86_400) return `${Math.round(s / 3600)}h ago`
  if (s < 2 * 86_400) return "yesterday"
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)}d ago`
  return shortDate(new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString().slice(0, 10), today)
}

/** Today / Yesterday / This week / Earlier, for grouping the page (IST calendar days). */
export function dayBucket(iso: string, today: string): "Today" | "Yesterday" | "Earlier this week" | "Older" {
  const day = new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString().slice(0, 10)
  const d = dayDiff(day, today)
  if (d <= 0) return "Today"
  if (d === 1) return "Yesterday"
  if (d < 7) return "Earlier this week"
  return "Older"
}
