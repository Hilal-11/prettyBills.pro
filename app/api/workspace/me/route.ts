import { getCurrentUser } from "@/lib/auth/user"
import { json } from "@/lib/server/http"
import { readSetup } from "@/lib/server/onboarding"
import { createClient } from "@/lib/supabase/server"

export type WorkspaceMe = {
  viewer: { name: string; email: string }
  plan: "Free" | "Pro"
  /** The business on invoices; null until it has a name. */
  business: { name: string; logo: string | null } | null
  avatar: string | null
  setupDone: boolean
}

/**
 * Who's signed in and which business they bill as: the sidebar's workspace
 * header and the upgrade dialog read this (cached in the browser, see
 * lib/client/workspace-me.ts). Only the logo's URL and the name are read
 * from the settings row.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return json({ error: "Your session has ended. Log in again." }, 401)
  const db = await createClient()
  const [{ data }, setup] = await Promise.all([db.from("workspace_settings").select("name:business->>name, logo:business->logo->>url").maybeSingle(), readSetup(db)])
  const row = data as { name: string | null; logo: string | null } | null
  const me: WorkspaceMe = {
    viewer: { name: user.name, email: user.email },
    plan: user.plan === "Pro" ? "Pro" : "Free",
    business: row?.name?.trim() ? { name: row.name.trim(), logo: row.logo || null } : null,
    avatar: setup.avatar ?? null,
    setupDone: !!setup.doneAt,
  }
  return Response.json(me, { headers: { "cache-control": "private, no-store" } })
}
