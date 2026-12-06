/**
 * Field paths for editing the invoice in place (double-click on the canvas).
 * The template tags editable text with `data-edit="<path>"`:
 *
 *   from.name, billTo.address.line1, items.<id>.rate, customFields.<id>.value,
 *   label:<LabelKey>  (a renamed label, stored in design.labels)
 *
 * Arrays of records (items, customFields) are addressed by id, not index, so
 * a path stays valid while rows are reordered.
 */

import { defaultLabel, type LabelKey } from "./i18n.ts"
import type { Invoice } from "./types"

export type EditKind = "text" | "multiline" | "number" | "money"

const MULTILINE = new Set(["notes", "terms", "payment.instructions", "footer"])

export function editKind(path: string): EditKind {
  if (MULTILINE.has(path) || /^items\.[^.]+\.description$/.test(path)) return "multiline"
  if (/^items\.[^.]+\.qty$/.test(path)) return "number"
  if (/^items\.[^.]+\.rate$/.test(path)) return "money"
  return "text"
}

const BY_ID = new Set(["items", "customFields"])

type Obj = Record<string, unknown>

/** Walks to the parent object of the last segment. */
function locate(root: Obj, path: string): { parent: Obj; key: string } | null {
  const parts = path.split(".")
  let node: unknown = root
  for (let i = 0; i < parts.length - 1; i++) {
    const seg = parts[i]
    if (node == null || typeof node !== "object") return null
    let next: unknown = (node as Obj)[seg]
    if (BY_ID.has(seg) && Array.isArray(next)) {
      const id = parts[++i]
      next = (next as { id: string }[]).find((x) => x.id === id)
    }
    node = next
  }
  if (node == null || typeof node !== "object") return null
  return { parent: node as Obj, key: parts[parts.length - 1] }
}

/** The editable text for a path (money in rupees, not paise). */
export function readPath(inv: Invoice, path: string): string {
  if (path.startsWith("label:")) {
    const key = path.slice(6) as LabelKey
    return inv.design?.labels?.[key] ?? defaultLabel(key, inv.language)
  }
  const loc = locate(inv as unknown as Obj, path)
  if (!loc) return ""
  const v = loc.parent[loc.key]
  if (v == null) return ""
  if (editKind(path) === "money" && typeof v === "number") return (v / 100).toFixed(v % 100 ? 2 : 0)
  return String(v)
}

/**
 * Writes typed text into the draft (an immer draft). Returns false when the
 * value can't be used (e.g. letters in a quantity), so the caller can keep
 * the editor open.
 */
export function writePath(draft: Invoice, path: string, raw: string): boolean {
  if (path.startsWith("label:")) {
    const key = path.slice(6) as LabelKey
    draft.design ??= {}
    const labels = { ...(draft.design.labels ?? {}) }
    const value = raw.trim()
    if (!value || value === defaultLabel(key, draft.language)) delete labels[key]
    else labels[key] = value
    draft.design.labels = labels
    return true
  }
  const kind = editKind(path)
  let value: string | number = kind === "multiline" ? raw.replace(/\s+$/, "") : raw.trim()
  if (kind === "number" || kind === "money") {
    const n = Number(String(value).replace(/[^\d.]/g, ""))
    if (!Number.isFinite(n) || String(value).replace(/[^\d.]/g, "") === "") return false
    value = kind === "money" ? Math.round(n * 100) : Math.round(n * 1000) / 1000
  }
  const loc = locate(draft as unknown as Obj, path)
  if (!loc) return false
  loc.parent[loc.key] = value
  return true
}
