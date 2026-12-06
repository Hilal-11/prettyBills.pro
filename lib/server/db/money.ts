import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import type { OpenInvoice } from "@/lib/billing/balances"
import type { PaymentMode } from "@/lib/billing/modes"
import { byNewest, type Transaction, type TxnDirection } from "@/lib/billing/transactions"

import { DbError } from "./util"

/**
 * Reads behind Balances and Transactions. RLS keeps both to the caller's own
 * rows; the numbers are worked out in lib/billing (balances.ts,
 * transactions.ts) so they're tested without a database.
 */

const OPEN = ["sent", "viewed", "partially_paid"] as const
const CAP = 5000

/** Every invoice with something still to collect (optionally one client's). */
export async function listOpenInvoices(db: SupabaseClient, clientId?: string): Promise<OpenInvoice[]> {
  let q = db.from("invoices").select("id, number, client_id, client_name, issue_date, due_date, total, balance_due, viewed_at").in("status", OPEN).gt("balance_due", 0)
  if (clientId) q = q.eq("client_id", clientId)
  const { data, error } = await q.order("due_date", { ascending: true, nullsFirst: false }).limit(CAP)
  if (error) throw new DbError(error)
  return (data as Record<string, unknown>[]).map((r) => ({
    id: r.id as string,
    number: (r.number as string) || "Draft",
    clientId: (r.client_id as string | null) ?? null,
    clientName: (r.client_name as string | null) ?? "",
    issueDate: r.issue_date as string,
    dueDate: (r.due_date as string | null) ?? null,
    total: Number(r.total),
    balanceDue: Number(r.balance_due),
    viewedAt: (r.viewed_at as string | null) ?? null,
  }))
}

export type TxnFilters = {
  from: string | null
  to: string | null
  clients: string[]
  modes: PaymentMode[]
  q: string
  direction: TxnDirection
  /** include deleted payments and refunds */
  deleted: boolean
}

const term = (q: string) => q.replace(/[%_\\]/g, (c) => `\\${c}`).replace(/[,()"]/g, " ").trim()

/**
 * Payments in and refunds out that match, newest first. Up to 5,000 of each
 * (the page totals everything it read, and says so when it hits the cap).
 */
export async function listTransactions(db: SupabaseClient, f: TxnFilters): Promise<{ transactions: Transaction[]; capped: boolean }> {
  const q = term(f.q)

  const payments = async (): Promise<Transaction[]> => {
    if (f.direction === "out") return []
    let query = db
      .from("payment_rows")
      .select("id, invoice_id, invoice_number, client_id, client_name, amount_paise, tds_paise, paid_on, mode, reference, note, created_at, deleted_at, receipt_id, receipt_number")
    if (!f.deleted) query = query.is("deleted_at", null)
    if (f.from) query = query.gte("paid_on", f.from)
    if (f.to) query = query.lte("paid_on", f.to)
    if (f.clients.length) query = query.in("client_id", f.clients)
    if (f.modes.length) query = query.in("mode", f.modes)
    if (q) query = query.or(`reference.ilike.%${q}%,invoice_number.ilike.%${q}%,client_name.ilike.%${q}%,receipt_number.ilike.%${q}%`)
    const { data, error } = await query.order("paid_on", { ascending: false }).order("created_at", { ascending: false }).limit(CAP)
    if (error) throw new DbError(error)
    return (data as Record<string, unknown>[]).map((r) => ({
      id: r.id as string,
      kind: "payment",
      date: r.paid_on as string,
      createdAt: r.created_at as string,
      clientId: (r.client_id as string | null) ?? null,
      clientName: (r.client_name as string | null) ?? "",
      docId: r.invoice_id as string,
      docNumber: (r.invoice_number as string) || "Invoice",
      invoiceNumber: null,
      mode: r.mode as PaymentMode,
      reference: (r.reference as string | null) ?? null,
      note: (r.note as string | null) ?? null,
      amount: Number(r.amount_paise),
      tds: Number(r.tds_paise ?? 0),
      receiptId: (r.receipt_id as string | null) ?? null,
      receiptNumber: (r.receipt_number as string | null) ?? null,
      status: r.deleted_at ? "deleted" : "completed",
    }))
  }

  const refunds = async (): Promise<Transaction[]> => {
    if (f.direction === "in") return []
    let query = db.from("refunds").select("id, credit_note_id, client_id, amount_paise, refunded_on, mode, reference, note, created_at, deleted_at, credit_notes(number, original_invoice_number, client_name:bill_to_snapshot->>name)")
    if (!f.deleted) query = query.is("deleted_at", null)
    if (f.from) query = query.gte("refunded_on", f.from)
    if (f.to) query = query.lte("refunded_on", f.to)
    if (f.clients.length) query = query.in("client_id", f.clients)
    if (f.modes.length) query = query.in("mode", f.modes)
    const { data, error } = await query.order("refunded_on", { ascending: false }).order("created_at", { ascending: false }).limit(CAP)
    if (error) throw new DbError(error)
    const rows = (data as Record<string, unknown>[]).map((r): Transaction => {
      const cn = (Array.isArray(r.credit_notes) ? r.credit_notes[0] : r.credit_notes) as { number?: string | null; original_invoice_number?: string | null; client_name?: string | null } | null
      return {
        id: r.id as string,
        kind: "refund",
        date: r.refunded_on as string,
        createdAt: r.created_at as string,
        clientId: (r.client_id as string | null) ?? null,
        clientName: cn?.client_name ?? "",
        docId: r.credit_note_id as string,
        docNumber: cn?.number || "Credit note",
        invoiceNumber: cn?.original_invoice_number ?? null,
        mode: r.mode as PaymentMode,
        reference: (r.reference as string | null) ?? null,
        note: (r.note as string | null) ?? null,
        amount: Number(r.amount_paise),
        tds: 0,
        receiptId: null,
        receiptNumber: null,
        status: r.deleted_at ? "deleted" : "completed",
      }
    })
    if (!q) return rows
    const needle = f.q.trim().toLowerCase()
    return rows.filter((t) => [t.reference, t.docNumber, t.invoiceNumber, t.clientName].some((v) => v?.toLowerCase().includes(needle)))
  }

  const [ins, outs] = await Promise.all([payments(), refunds()])
  return { transactions: [...ins, ...outs].sort(byNewest), capped: ins.length >= CAP || outs.length >= CAP }
}
