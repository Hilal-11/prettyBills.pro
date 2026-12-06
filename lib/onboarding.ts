/**
 * Workspace setup (the first-run wizard): what it asks, and the small record
 * it keeps. The answers that change invoices (business name, GSTIN, state,
 * logo, UPI and bank) are saved to workspace_settings like everywhere else;
 * this record holds only the rest (avatar, what you do, invites waiting for
 * Team members) and lives in the user's auth metadata, so it needs no table.
 * Pure, so the server and the dialog share one set of rules.
 */
// same patterns as lib/invoice/validate.ts (inlined: that file's imports don't run under node --test)
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

export const SETUP_STEPS = ["business", "work", "payment", "team", "plan"] as const
export type SetupStep = (typeof SETUP_STEPS)[number]

/** Workspace avatars: a soft gradient with the business's first letter. Shown in the app only, never on invoices. */
export const AVATARS = {
  rose: "linear-gradient(135deg, #f9a8d4 0%, #c4b5fd 55%, #e2e8f0 100%)",
  lime: "linear-gradient(135deg, #d9f99d 0%, #86efac 50%, #bbf7d0 100%)",
  sunset: "linear-gradient(135deg, #fde68a 0%, #fb923c 50%, #f472b6 100%)",
  blush: "linear-gradient(135deg, #fecdd3 0%, #fda4af 50%, #fff1f2 100%)",
  ocean: "linear-gradient(135deg, #7dd3fc 0%, #60a5fa 50%, #fde68a 100%)",
  lilac: "linear-gradient(135deg, #f5d0fe 0%, #e9d5ff 50%, #f0abfc 100%)",
  mint: "linear-gradient(135deg, #fef3c7 0%, #99f6e4 50%, #f9a8d4 100%)",
  ember: "linear-gradient(135deg, #fecaca 0%, #f87171 55%, #fde68a 100%)",
  brand: "linear-gradient(135deg, #93c5fd 0%, #0061ff 60%, #c7d2fe 100%)",
  dusk: "linear-gradient(135deg, #c4b5fd 0%, #a78bfa 45%, #fbcfe8 100%)",
} as const
export type AvatarId = keyof typeof AVATARS
export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[]
export const isAvatar = (v: unknown): v is AvatarId => typeof v === "string" && v in AVATARS

export const BUSINESS_TYPES = [
  { id: "freelancer", label: "Freelancer / consultant" },
  { id: "agency", label: "Agency / studio" },
  { id: "services", label: "Services / contractor" },
  { id: "retail", label: "Shop / retail" },
  { id: "trading", label: "Trading / wholesale" },
  { id: "manufacturing", label: "Manufacturing" },
  { id: "software", label: "Software / SaaS" },
  { id: "healthcare", label: "Clinic / healthcare" },
  { id: "education", label: "Coaching / education" },
  { id: "food", label: "Café / restaurant" },
  { id: "other", label: "Something else" },
] as const
export type BusinessType = (typeof BUSINESS_TYPES)[number]["id"]

/** What they'll use PrettyBills for. Shapes the "what next" suggestions at the end. */
export const USES = [
  { id: "invoices", label: "GST invoices" },
  { id: "quotes", label: "Quotes & proforma" },
  { id: "payments", label: "Recording payments" },
  { id: "receipts", label: "Payment receipts" },
  { id: "credit-notes", label: "Credit notes & refunds" },
  { id: "balances", label: "Tracking who owes me" },
  { id: "tds", label: "TDS tracking" },
  { id: "email", label: "Emailing invoices" },
] as const
export type Use = (typeof USES)[number]["id"]

export const ROLES = [
  { id: "admin", label: "Admin", note: "Everything, including billing" },
  { id: "member", label: "Member", note: "Makes invoices and records payments" },
  { id: "accountant", label: "Accountant", note: "Reads everything, changes nothing" },
] as const
export type Role = (typeof ROLES)[number]["id"]

export type Invite = { email: string; role: Role }

export type SetupState = {
  v: 1
  /** finished the wizard (any way: free, Pro, or skipping to the end) */
  doneAt?: string
  /** closed it before the end: not opened by itself again */
  dismissedAt?: string
  avatar?: AvatarId
  businessType?: BusinessType
  uses?: Use[]
  /** waiting for Team members; nothing is sent yet */
  invites?: Invite[]
}

export const MAX_INVITES = 10

const typeIds = new Set<string>(BUSINESS_TYPES.map((t) => t.id))
const useIds = new Set<string>(USES.map((u) => u.id))
const roleIds = new Set<string>(ROLES.map((r) => r.id))

export const isEmail = (v: string) => EMAIL.test(v) && v.length <= 254

/** Whatever is in the metadata, made safe to use. */
export function normalizeSetup(raw: unknown): SetupState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : undefined)
  const invites = Array.isArray(r.invites)
    ? (r.invites as unknown[])
        .map((i) => (i && typeof i === "object" ? (i as Record<string, unknown>) : {}))
        .filter((i) => typeof i.email === "string" && isEmail(i.email) && typeof i.role === "string" && roleIds.has(i.role))
        .slice(0, MAX_INVITES)
        .map((i) => ({ email: (i.email as string).toLowerCase(), role: i.role as Role }))
    : undefined
  return {
    v: 1,
    doneAt: iso(r.doneAt),
    dismissedAt: iso(r.dismissedAt),
    avatar: isAvatar(r.avatar) ? r.avatar : undefined,
    businessType: typeof r.businessType === "string" && typeIds.has(r.businessType) ? (r.businessType as BusinessType) : undefined,
    uses: Array.isArray(r.uses) ? [...new Set((r.uses as unknown[]).filter((u): u is Use => typeof u === "string" && useIds.has(u)))] : undefined,
    invites,
  }
}

/**
 * Open the wizard by itself? For every account until it's finished or closed
 * once. Accounts that already have details see them filled in, so it's a
 * quick check rather than a questionnaire.
 */
export const shouldAutoOpen = (s: SetupState) => !s.doneAt && !s.dismissedAt

/** "Hilal Studio" → "H". */
export const initialOf = (name: string) => name.trim().match(/\p{L}|\p{N}/u)?.[0]?.toUpperCase() ?? "P"

/** GSTIN → its state code ("27AAB…" → "27"), when valid. */
export const stateFromGstin = (gstin: string) => (GSTIN.test(gstin) ? gstin.slice(0, 2) : "")
