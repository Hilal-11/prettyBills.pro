import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import { normalizeSetup, type SetupState } from "@/lib/onboarding"

/** The key in auth user_metadata. Small on purpose: it rides along in the session token. */
const KEY = "pb_setup"

/**
 * The setup record. `fresh` asks the auth server (right after a change, or
 * to decide whether to open the wizard); otherwise it's read from the
 * verified session token, which can lag a change by up to an hour unless the
 * browser refreshes its session (the wizard does when it finishes).
 */
export async function readSetup(db: SupabaseClient, { fresh = false } = {}): Promise<SetupState> {
  if (fresh) {
    const { data } = await db.auth.getUser()
    return normalizeSetup(data.user?.user_metadata?.[KEY])
  }
  const { data } = await db.auth.getClaims()
  return normalizeSetup((data?.claims?.user_metadata as Record<string, unknown> | undefined)?.[KEY])
}

/** Merges `patch` into the record and saves it. Returns what was saved. */
export async function writeSetup(db: SupabaseClient, patch: Partial<SetupState>): Promise<SetupState> {
  const { data, error } = await db.auth.getUser()
  if (error || !data.user) throw new Error("Your session has ended. Log in again.")
  const next = normalizeSetup({ ...normalizeSetup(data.user.user_metadata?.[KEY]), ...patch })
  const { error: saveError } = await db.auth.updateUser({ data: { [KEY]: next } })
  if (saveError) throw new Error("Couldn't save your setup. Try again.")
  return next
}
