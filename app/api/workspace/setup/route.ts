import { requireUserId } from "@/lib/auth/user"
import type { PaymentDefaults } from "@/lib/data/types"
import { STATES } from "@/lib/invoice/config"
import type { BankDetails, BusinessSnapshot } from "@/lib/invoice/types"
import { RX } from "@/lib/invoice/validate"
import { BUSINESS_TYPES, isAvatar, isEmail, MAX_INVITES, ROLES, USES, type Invite, type SetupState } from "@/lib/onboarding"
import { dbMessage, dbStatus } from "@/lib/server/db/util"
import { getSettings, saveSettings } from "@/lib/server/db/workspace"
import { json } from "@/lib/server/http"
import { readSetup, writeSetup } from "@/lib/server/onboarding"
import { createClient } from "@/lib/supabase/server"

/** What the wizard starts from: anything already saved, so it never asks twice. */
export type SetupPrefill = {
  setup: SetupState
  business: { name: string; gstin: string; stateCode: string; logo: string | null }
  payment: { upiId: string; bank: { holder: string; accountNumber: string; ifsc: string; bankName: string; accountType: BankDetails["accountType"] } | null }
}

export async function GET() {
  const auth = await requireUserId()
  if (auth.response) return auth.response
  const db = await createClient()
  try {
    const [settings, setup] = await Promise.all([getSettings(db), readSetup(db, { fresh: true })])
    const b = settings.business
    const bank = settings.payment?.bank
    const prefill: SetupPrefill = {
      setup,
      business: { name: b?.name ?? "", gstin: b?.gstin ?? "", stateCode: b?.address?.stateCode ?? "", logo: b?.logo?.url ?? null },
      payment: {
        upiId: settings.payment?.upiId ?? "",
        bank: bank ? { holder: bank.holder, accountNumber: bank.accountNumber, ifsc: bank.ifsc, bankName: bank.bankName ?? "", accountType: bank.accountType } : null,
      },
    }
    return json(prefill)
  } catch (error) {
    return json({ error: dbMessage(error) }, dbStatus(error))
  }
}

const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")
const states = new Set<string>(STATES.map((s) => s.code))
const types = new Set<string>(BUSINESS_TYPES.map((t) => t.id))
const uses = new Set<string>(USES.map((u) => u.id))
const roles = new Set<string>(ROLES.map((r) => r.id))

/**
 * Saves one step. Body: { step, data }.
 *  business → invoice defaults (name, GSTIN, state, logo) + the app avatar
 *  work     → business type and what they'll use PrettyBills for
 *  payment  → UPI ID and bank details on every new invoice
 *  team     → invites, kept until Team members ships (nothing is sent)
 *  finish / dismiss → done, or closed early (not reopened by itself)
 * Existing settings are merged, never replaced.
 */
export async function POST(request: Request) {
  const auth = await requireUserId()
  if (auth.response) return auth.response
  const body = (await request.json().catch(() => null)) as { step?: string; data?: Record<string, unknown> } | null
  const d = body?.data && typeof body.data === "object" ? body.data : {}
  const db = await createClient()

  try {
    switch (body?.step) {
      case "business": {
        const name = str(d.name, 120)
        if (!name) return json({ error: "Add your business name." }, 422)
        const gstin = str(d.gstin, 15).toUpperCase()
        if (gstin && !RX.gstin.test(gstin)) return json({ error: "That GSTIN doesn't look right. It has 15 characters, like 27AABCM4321P1Z7." }, 422)
        const stateCode = str(d.stateCode, 2)
        if (stateCode && !states.has(stateCode)) return json({ error: "Pick your state from the list." }, 422)
        const logo = d.logo === null ? null : typeof d.logo === "string" ? d.logo : undefined
        if (logo && (!LOGO.test(logo) || logo.length > 400_000)) return json({ error: "That logo couldn't be used. Try a PNG or JPEG under 2 MB." }, 422)

        const current = (await getSettings(db)).business
        const next: BusinessSnapshot = {
          ...(current ?? {}),
          name,
          gstin: gstin || undefined,
          address: { line1: "", city: "", country: "India", ...(current?.address ?? {}), stateCode: stateCode || current?.address?.stateCode || "" },
        }
        if (logo === null) delete next.logo
        else if (logo) next.logo = { url: logo, size: current?.logo?.size ?? "m", position: current?.logo?.position ?? "left", lightTile: current?.logo?.lightTile ?? false }
        await saveSettings(db, auth.userId, { business: next })
        const setup = await writeSetup(db, isAvatar(d.avatar) ? { avatar: d.avatar } : {})
        return json({ ok: true, setup })
      }

      case "work": {
        const businessType = typeof d.businessType === "string" && types.has(d.businessType) ? (d.businessType as SetupState["businessType"]) : undefined
        const picked = Array.isArray(d.uses) ? (d.uses as unknown[]).filter((u): u is NonNullable<SetupState["uses"]>[number] => typeof u === "string" && uses.has(u)) : []
        return json({ ok: true, setup: await writeSetup(db, { businessType, uses: picked }) })
      }

      case "payment": {
        const upiId = str(d.upiId, 256)
        if (upiId && !RX.upi.test(upiId)) return json({ error: "That UPI ID doesn't look right. It looks like name@bank." }, 422)
        let bank: BankDetails | undefined
        const b = d.bank && typeof d.bank === "object" ? (d.bank as Record<string, unknown>) : null
        if (b) {
          const accountNumber = str(b.accountNumber, 18).replace(/\s/g, "")
          const ifsc = str(b.ifsc, 11).toUpperCase()
          const holder = str(b.holder, 120)
          if (accountNumber || ifsc || holder) {
            if (!holder) return json({ error: "Add the account holder's name." }, 422)
            if (!/^[0-9]{9,18}$/.test(accountNumber)) return json({ error: "The account number should be 9 to 18 digits." }, 422)
            if (!RX.ifsc.test(ifsc)) return json({ error: "That IFSC doesn't look right. It has 11 characters, like HDFC0001234." }, 422)
            bank = { holder, accountNumber, ifsc, bankName: str(b.bankName, 80) || undefined, accountType: b.accountType === "savings" ? "savings" : "current" }
          }
        }
        const current = (await getSettings(db)).payment
        const next: PaymentDefaults = {
          paymentLink: false,
          ...(current ?? {}),
          upiId: upiId || undefined,
          showUpiQr: !!upiId,
          bank,
          showBank: !!bank,
        }
        await saveSettings(db, auth.userId, { payment: next })
        return json({ ok: true })
      }

      case "team": {
        const list = Array.isArray(d.invites) ? (d.invites as unknown[]) : []
        const invites: Invite[] = []
        for (const raw of list) {
          const i = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
          const email = str(i.email, 254).toLowerCase()
          if (!isEmail(email)) return json({ error: `"${email || "(empty)"}" isn't an email address.` }, 422)
          if (typeof i.role !== "string" || !roles.has(i.role)) return json({ error: "Pick a role for each person." }, 422)
          if (!invites.some((x) => x.email === email)) invites.push({ email, role: i.role as Invite["role"] })
        }
        if (invites.length > MAX_INVITES) return json({ error: `Up to ${MAX_INVITES} people for now.` }, 422)
        return json({ ok: true, setup: await writeSetup(db, { invites }) })
      }

      case "finish":
        return json({ ok: true, setup: await writeSetup(db, { doneAt: new Date().toISOString() }) })

      case "dismiss": {
        const current = await readSetup(db, { fresh: true })
        if (current.doneAt) return json({ ok: true, setup: current })
        return json({ ok: true, setup: await writeSetup(db, { dismissedAt: new Date().toISOString() }) })
      }

      default:
        return json({ error: "Unknown step" }, 400)
    }
  } catch (error) {
    return json({ error: error instanceof Error && !("code" in error) ? error.message : dbMessage(error) }, dbStatus(error))
  }
}
