import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import { describe, type NotificationItem, type Tone } from "@/lib/notifications/kinds"
import { today } from "@/lib/server/db/util"
import { emailConfigured, sendEmail } from "@/lib/server/email"
import { adminClient } from "@/lib/supabase/admin"

/**
 * Emails for notifications. The database decides what to email (the
 * trigger sets email_state from the owner's preferences); this sends it:
 *
 * - "pending" rows go one by one, right after a client's action (the public
 *   routes call `sendPendingSoon`) and from the daily cron for the rest.
 * - "digest" rows go as one summary per person, from the daily cron.
 *
 * Rows are claimed first (claim_notification_emails), so two runs never
 * send the same one. Always to the account's own email address.
 */

type Claimed = {
  id: string
  user_id: string
  email: string | null
  kind: NotificationItem["kind"]
  entity_type: NotificationItem["entityType"]
  entity_id: string
  data: NotificationItem["data"]
  count: number
  read_at: string | null
  created_at: string
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

const TONE: Record<Tone, { label: string; color: string }> = {
  info: { label: "Client activity", color: "#0061ff" },
  good: { label: "Good news", color: "#12805c" },
  bad: { label: "Needs attention", color: "#b42318" },
  warn: { label: "Coming up", color: "#b54708" },
}

const asItem = (c: Claimed) => ({ kind: c.kind, entityType: c.entity_type, entityId: c.entity_id, data: c.data ?? {}, count: c.count })

function frame(title: string, inner: string, origin: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;padding:24px 16px;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e3e5ea;border-radius:12px"><tr><td style="padding:24px">
${inner}
</td></tr></table>
<p style="max-width:520px;margin:14px auto 0;font-size:12px;line-height:1.5;color:#8b929b;text-align:center">You get this because of your PrettyBills notification settings. <a href="${esc(origin)}/notifications?settings=1" style="color:#59636e">Choose what you're emailed about</a>.</p>
</body></html>`
}

const button = (label: string, href: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr><td style="border-radius:8px;background:#0061ff"><a href="${esc(href)}" style="display:inline-block;padding:10px 18px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none">${esc(label)}</a></td></tr></table>`

/** One notification as its own email. */
export function singleEmail(c: Pick<Claimed, "kind" | "entity_type" | "entity_id" | "data" | "count">, origin: string) {
  const d = describe(asItem(c as Claimed), today())
  const tone = TONE[d.tone]
  const link = `${origin}${d.href}`
  const html = frame(
    d.title,
    `<div style="font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:${tone.color};font-weight:700">${tone.label}</div>
  <div style="margin-top:6px;font-size:18px;font-weight:700;line-height:1.35;color:#1f2328">${esc(d.title)}</div>
  ${d.detail ? `<div style="margin-top:6px;font-size:14px;line-height:1.5;color:#59636e">${esc(d.detail)}</div>` : ""}
  ${button("Open in PrettyBills", link)}
  ${d.extra ? `<div style="margin-top:12px;font-size:13px"><a href="${esc(origin + d.extra.href)}" style="color:#0061ff">${esc(d.extra.label)}</a></div>` : ""}`,
    origin
  )
  const text = [d.title, d.detail, link, d.extra && `${d.extra.label}: ${origin}${d.extra.href}`, "", `Choose what you're emailed about: ${origin}/notifications?settings=1`].filter((l) => l !== undefined).join("\n")
  return { subject: d.title, html, text }
}

/** Yesterday's notifications in one email. */
export function digestEmail(rows: Pick<Claimed, "kind" | "entity_type" | "entity_id" | "data" | "count">[], origin: string) {
  const day = today()
  const items = rows.map((r) => describe(asItem(r as Claimed), day))
  const n = items.length
  const title = `${n} update${n === 1 ? "" : "s"} on your invoices`
  const list = items
    .map(
      (d) => `<tr><td style="padding:12px 0;border-top:1px solid #eef0f3">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="vertical-align:top;padding:6px 10px 0 0"><span style="display:inline-block;width:8px;height:8px;border-radius:8px;background:${TONE[d.tone].color}"></span></td>
    <td><a href="${esc(origin + d.href)}" style="font-size:14px;font-weight:600;line-height:1.4;color:#1f2328;text-decoration:none">${esc(d.title)}</a>
    ${d.detail ? `<div style="margin-top:2px;font-size:13px;line-height:1.45;color:#59636e">${esc(d.detail)}</div>` : ""}</td>
  </tr></table></td></tr>`
    )
    .join("")
  const html = frame(
    title,
    `<div style="font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#0061ff;font-weight:700">Daily summary</div>
  <div style="margin-top:6px;font-size:18px;font-weight:700;color:#1f2328">${esc(title)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px">${list}</table>
  ${button("Open notifications", `${origin}/notifications`)}`,
    origin
  )
  const text = [title, "", ...items.map((d) => `• ${d.title}${d.detail ? ` (${d.detail})` : ""}\n  ${origin}${d.href}`), "", `All notifications: ${origin}/notifications`].join("\n")
  return { subject: `Your PrettyBills summary: ${title}`, html, text }
}

async function claim(db: SupabaseClient, state: "pending" | "digest", limit: number): Promise<Claimed[]> {
  const { data, error } = await db.rpc("claim_notification_emails", { p_state: state, p_limit: limit })
  if (error) {
    console.warn(`[notify] claim ${state} failed:`, error.message)
    return []
  }
  return (data ?? []) as Claimed[]
}

async function finish(db: SupabaseClient, ids: string[], state: "sent" | "failed" | "skipped") {
  if (!ids.length) return
  const { error } = await db.from("notifications").update({ email_state: state }).in("id", ids)
  if (error) console.warn("[notify] finish failed:", error.message)
}

/** Sends emails waiting to go now. Returns how many went. */
export async function sendPendingEmails(origin: string, limit = 50) {
  if (!emailConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return { sent: 0, failed: 0 }
  const db = adminClient()
  const rows = await claim(db, "pending", limit)
  let sent = 0
  let failed = 0
  for (const row of rows) {
    if (!row.email || !EMAIL.test(row.email)) {
      await finish(db, [row.id], "skipped")
      continue
    }
    const mail = singleEmail(row, origin)
    try {
      await sendEmail({ fromName: "PrettyBills", to: [row.email], subject: mail.subject, html: mail.html, text: mail.text, idempotencyKey: `notification-${row.id}`, tags: [{ name: "kind", value: `notify_${row.kind}` }] })
      await finish(db, [row.id], "sent")
      sent++
    } catch (e) {
      console.warn(`[notify] email ${row.id} failed:`, (e as Error).message)
      await finish(db, [row.id], "failed")
      failed++
    }
  }
  return { sent, failed }
}

/**
 * The morning summary: everything marked for it, one email per person.
 * Ones already read in the app are skipped (you've seen them).
 */
export async function sendDigests(origin: string) {
  if (!emailConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return { sent: 0, failed: 0 }
  const db = adminClient()
  const rows = await claim(db, "digest", 2000)
  const byUser = new Map<string, Claimed[]>()
  for (const r of rows) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r])
  let sent = 0
  let failed = 0
  for (const [userId, list] of byUser) {
    const unread = list.filter((r) => !r.read_at)
    const seen = list.filter((r) => r.read_at).map((r) => r.id)
    await finish(db, seen, "skipped")
    const to = list[0]?.email
    if (!unread.length) continue
    if (!to || !EMAIL.test(to)) {
      await finish(db, unread.map((r) => r.id), "skipped")
      continue
    }
    const mail = digestEmail(unread.slice(0, 40), origin)
    try {
      await sendEmail({ fromName: "PrettyBills", to: [to], subject: mail.subject, html: mail.html, text: mail.text, idempotencyKey: `notification-digest-${userId}-${today()}`, tags: [{ name: "kind", value: "notify_digest" }] })
      await finish(db, unread.map((r) => r.id), "sent")
      sent++
    } catch (e) {
      console.warn(`[notify] digest for ${userId} failed:`, (e as Error).message)
      await finish(db, unread.map((r) => r.id), "failed")
      failed++
    }
  }
  return { sent, failed }
}

/** For `after()` in the public routes: send what a client's action just queued. Never throws. */
export async function sendPendingSoon(origin: string) {
  try {
    await sendPendingEmails(origin, 20)
  } catch (e) {
    console.warn("[notify] sending failed:", (e as Error).message)
  }
}

/** The daily job: everyone's due-date scan, then anything still waiting, then the summaries. */
export async function runDailyNotifications(origin: string) {
  const db = adminClient()
  const { data: scanned, error } = await db.rpc("notifications_daily")
  if (error) throw new Error(error.message)
  const pending = await sendPendingEmails(origin, 500)
  const digests = await sendDigests(origin)
  return { scanned: (scanned as number | null) ?? 0, pending, digests }
}
