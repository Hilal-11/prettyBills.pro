// Run with: npm test
import { test } from "node:test"
import assert from "node:assert/strict"

import { checkCronAuth } from "./cron-auth.ts"

test("checkCronAuth accepts the bearer token Vercel Cron sends", () => {
  assert.equal(checkCronAuth("Bearer s3cret-value-123", "s3cret-value-123"), "ok")
  assert.equal(checkCronAuth("bearer s3cret-value-123", "s3cret-value-123"), "ok")
})

test("checkCronAuth rejects a missing or wrong token", () => {
  assert.equal(checkCronAuth(null, "s3cret-value-123"), "unauthorized")
  assert.equal(checkCronAuth("", "s3cret-value-123"), "unauthorized")
  assert.equal(checkCronAuth("Bearer wrong", "s3cret-value-123"), "unauthorized")
  assert.equal(checkCronAuth("Bearer s3cret-value-124", "s3cret-value-123"), "unauthorized")
})

test("checkCronAuth refuses everything when CRON_SECRET isn't set", () => {
  assert.equal(checkCronAuth("Bearer ", undefined), "unconfigured")
  assert.equal(checkCronAuth(null, ""), "unconfigured")
})
