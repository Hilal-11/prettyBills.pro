import { test } from "node:test"
import assert from "node:assert/strict"

import { initialOf, normalizeSetup, shouldAutoOpen, stateFromGstin } from "./onboarding.ts"

test("normalizeSetup keeps only known values", () => {
  const s = normalizeSetup({
    doneAt: "not a date",
    dismissedAt: "2026-12-06T10:00:00.000Z",
    avatar: "rose",
    businessType: "pirate",
    uses: ["invoices", "invoices", "hacking", "quotes"],
    invites: [{ email: "A@B.co", role: "member" }, { email: "nope", role: "member" }, { email: "c@d.io", role: "owner" }],
  })
  assert.equal(s.doneAt, undefined)
  assert.equal(s.dismissedAt, "2026-12-06T10:00:00.000Z")
  assert.equal(s.avatar, "rose")
  assert.equal(s.businessType, undefined)
  assert.deepEqual(s.uses, ["invoices", "quotes"])
  assert.deepEqual(s.invites, [{ email: "a@b.co", role: "member" }])
})

test("normalizeSetup survives junk", () => {
  assert.deepEqual(normalizeSetup(null), { v: 1, doneAt: undefined, dismissedAt: undefined, avatar: undefined, businessType: undefined, uses: undefined, invites: undefined })
  assert.equal(normalizeSetup({ invites: "x" }).invites, undefined)
})

test("auto-open until setup is finished or closed", () => {
  assert.equal(shouldAutoOpen({ v: 1 }), true)
  assert.equal(shouldAutoOpen({ v: 1, doneAt: "2026-12-06" }), false)
  assert.equal(shouldAutoOpen({ v: 1, dismissedAt: "2026-12-06" }), false)
})

test("initials and GSTIN state", () => {
  assert.equal(initialOf("  hilal studio"), "H")
  assert.equal(initialOf("२ भाई"), "२")
  assert.equal(initialOf(""), "P")
  assert.equal(stateFromGstin("27AABCM4321P1Z7"), "27")
  assert.equal(stateFromGstin("27AAB"), "")
})
