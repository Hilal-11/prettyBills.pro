import { getCurrentUser } from "@/lib/auth/user"
import { BOM } from "@/lib/billing/csv"
import { todayIST } from "@/lib/billing/dates"
import { parseFilters } from "@/lib/billing/filters"
import { MODE_LABEL } from "@/lib/billing/modes"
import { transactionsCsv } from "@/lib/billing/transactions"
import { listTransactions } from "@/lib/server/db/money"
import { dbMessage, dbStatus } from "@/lib/server/db/util"
import { json } from "@/lib/server/http"
import { rateLimit } from "@/lib/server/rate-limit"
import { createClient } from "@/lib/supabase/server"

/**
 * GET /api/transactions/export?<the Transactions page filters>
 * Payments in and refunds out that match, as CSV (UTF-8 with a BOM, cells
 * that could run as formulas neutralised).
 */
export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return json({ error: "Your session has ended. Log in again." }, 401)
  const limit = rateLimit(`export:${user.id}`, 20, 60_000)
  if (!limit.ok) return json({ error: `Too many exports. Try again in ${limit.retryAfter}s.` }, 429)

  const today = todayIST()
  const f = parseFilters(new URL(request.url).searchParams, today, { preset: "this_fy" })
  try {
    const { transactions } = await listTransactions(await createClient(), { from: f.from, to: f.to, clients: f.clients, modes: f.modes, q: f.q, direction: f.direction, deleted: f.status === "all" })
    return new Response(BOM + transactionsCsv(transactions, (m) => MODE_LABEL[m]), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="prettybill-transactions_${f.from ?? "start"}_to_${f.to ?? today}.csv"`,
        "cache-control": "no-store",
      },
    })
  } catch (error) {
    return json({ error: dbMessage(error) }, dbStatus(error))
  }
}
