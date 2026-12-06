// Run with: npm test   (node --test with type stripping; no extra deps)
import { test } from "node:test"
import assert from "node:assert/strict"

import { DEFAULT_DESIGN, fontStack, luminance, onAccent, resolveDesign, tintOf } from "./design.ts"
import { defaultLabel, formatDocDate, translator } from "./i18n.ts"
import { editKind, readPath, writePath } from "./paths.ts"
import type { Invoice } from "./types.ts"

function invoice(): Invoice {
  return {
    language: "en",
    from: { name: "Studio", address: { line1: "12 Road", city: "Srinagar", stateCode: "01", country: "India" } },
    items: [
      { id: "a", name: "Logo", qty: 1, unit: "pcs", rate: 4000_00, taxRate: 18 },
      { id: "b", name: "Menu", qty: 2, unit: "pcs", rate: 999_50, taxRate: 18 },
    ],
    customFields: [{ id: "cf1", label: "Project", value: "Rebrand" }],
  } as unknown as Invoice
}

test("an invoice without a design gets the original Folio look", () => {
  const d = resolveDesign({})
  assert.deepEqual(d, DEFAULT_DESIGN)
})

test("stored design merges key by key, show toggles included", () => {
  const d = resolveDesign({ design: { layout: "banner", show: { logo: false } } })
  assert.equal(d.layout, "banner")
  assert.equal(d.show.logo, false)
  assert.equal(d.show.notes, true)
  assert.equal(d.font, "geist")
})

test("colour helpers", () => {
  assert.equal(onAccent("#ffffff"), "#111318")
  assert.equal(onAccent("#111318"), "#ffffff")
  assert.ok(luminance("#ffffff") > 0.99)
  assert.equal(tintOf("#000000", 0.1), "#e6e6e6")
})

test("non-Latin languages put their script font first", () => {
  assert.match(fontStack("inter", "ar"), /^var\(--font-doc-arabic\), var\(--font-inter\)/)
  assert.match(fontStack("inter", "en"), /^var\(--font-inter\)/)
})

test("labels translate, and renamed labels win", () => {
  assert.equal(translator("hi")("billTo"), "बिल प्राप्तकर्ता")
  assert.equal(translator("ar", { billTo: "العميل" })("billTo"), "العميل")
  assert.equal(translator("en")("headDue", { amount: "₹5", date: "1 Jan" }), "₹5 due 1 Jan")
  assert.equal(defaultLabel("total", "zh"), "合计")
})

test("dates keep Latin digits in every language", () => {
  const ar = formatDocDate("2026-12-06", "DD MMM YYYY", "ar", () => "fallback")
  assert.match(ar, /06/)
  assert.match(ar, /2026/)
  assert.equal(formatDocDate("2026-12-06", "DD/MM/YYYY", "hi", () => "06/12/2026"), "06/12/2026")
})

test("edit kinds by path", () => {
  assert.equal(editKind("notes"), "multiline")
  assert.equal(editKind("items.a.rate"), "money")
  assert.equal(editKind("items.a.qty"), "number")
  assert.equal(editKind("items.a.description"), "multiline")
  assert.equal(editKind("from.name"), "text")
})

test("read and write paths, items addressed by id", () => {
  const inv = invoice()
  assert.equal(readPath(inv, "from.address.line1"), "12 Road")
  assert.equal(readPath(inv, "items.b.rate"), "999.50")
  assert.equal(readPath(inv, "items.a.rate"), "4000")
  assert.equal(readPath(inv, "customFields.cf1.value"), "Rebrand")

  assert.ok(writePath(inv, "items.b.name", "  Menu card  "))
  assert.equal(inv.items[1].name, "Menu card")
  assert.ok(writePath(inv, "items.a.rate", "₹4,500.25"))
  assert.equal(inv.items[0].rate, 4500_25)
  assert.ok(writePath(inv, "items.a.qty", "1.5"))
  assert.equal(inv.items[0].qty, 1.5)
  assert.equal(writePath(inv, "items.a.qty", "abc"), false)
  assert.equal(inv.items[0].qty, 1.5)
  assert.equal(writePath(inv, "items.zzz.name", "x"), false)
})

test("label paths store overrides and drop ones equal to the default", () => {
  const inv = invoice()
  assert.equal(readPath(inv, "label:billTo"), "Bill to")
  assert.ok(writePath(inv, "label:billTo", "Client"))
  assert.equal(inv.design?.labels?.billTo, "Client")
  assert.ok(writePath(inv, "label:billTo", "Bill to"))
  assert.equal(inv.design?.labels?.billTo, undefined)
})
