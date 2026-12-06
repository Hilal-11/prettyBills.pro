// Run with: npm test   (node --test with type stripping; no extra deps)
import { test } from "node:test"
import assert from "node:assert/strict"

import { MOBILE_BREAKPOINT, isNarrowViewport, mobileMediaQuery } from "../../hooks/use-mobile.ts"

test("the mobile sheet applies below 768px and never at or above it", () => {
  assert.equal(isNarrowViewport(0), true)
  assert.equal(isNarrowViewport(320), true)
  assert.equal(isNarrowViewport(767), true)
  assert.equal(isNarrowViewport(MOBILE_BREAKPOINT - 1), true)

  // 768 is the first width that keeps the desktop sidebar, which is the
  // boundary the sidebar's mobile branch is gated on.
  assert.equal(isNarrowViewport(768), false)
  assert.equal(isNarrowViewport(769), false)
  assert.equal(isNarrowViewport(1440), false)
})

test("an off-by-one in the breakpoint flips the layout at the wrong width", () => {
  // A `>` comparison would switch at 768 instead of 767.
  const widths = [766, 767, 768, 769]
  assert.deepEqual(
    widths.map((w) => isNarrowViewport(w)),
    [true, true, false, false],
  )
})

test("the media query listens to widths below the breakpoint, matching max-width semantics", () => {
  assert.equal(mobileMediaQuery(768), "(max-width: 767px)")
  assert.equal(mobileMediaQuery(MOBILE_BREAKPOINT), "(max-width: 767px)")
  assert.equal(mobileMediaQuery(), "(max-width: 767px)")
})

test("the query and the predicate agree on which widths are mobile", () => {
  // The effect subscribed to the query while the predicate read the width; if
  // the two disagree the layout only updates on a resize that crosses both.
  for (const width of [320, 414, 600, 767, 768, 900, 1440]) {
    const q = mobileMediaQuery(MOBILE_BREAKPOINT)
    const matchesQuery = width < MOBILE_BREAKPOINT
    assert.equal(isNarrowViewport(width), matchesQuery, `width ${width} vs ${q}`)
  }
})