// Run with: npm test
import { test } from "node:test"
import assert from "node:assert/strict"

import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"

import { featureById } from "../../config/features.ts"

const ROOT = process.cwd()

/** Every .ts/.tsx under dir, depth-first, so the scan can't silently skip a file. */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) sourceFiles(path, out)
    else if (/\.tsx?$/.test(entry.name)) out.push(path)
  }
  return out
}

/** app/(app)/invoices/[id]/page.tsx → /invoices/[id] */
function routes(): string[] {
  const found: string[] = []
  // A route group like (app) adds a folder on disk but no path segment, so the
  // route being built and the directory being read are not the same string.
  const walk = (route: string, dir: string) => {
    for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(entry.name.startsWith("(") ? route : `${route}/${entry.name}`, `${dir}/${entry.name}`)
      } else if (entry.name === "page.tsx" || entry.name === "route.ts") {
        found.push(route || "/")
      }
    }
  }
  walk("", "app")
  return found
}

/** /clients/[id] → ^/clients/[^/]+$ so /clients/42 matches it. */
const ROUTE_PATTERNS = routes().map((route) => new RegExp(`^${route.replace(/\[[^\]]+\]/g, "[^/]+")}$`))

/** hrefs written as string literals. Template-literal hrefs are left to review. */
const HREF = /href="(\/[^"]*)"/g

function editorLinks(): { href: string; from: string }[] {
  const links: { href: string; from: string }[] = []
  for (const file of sourceFiles(join(ROOT, "components/invoice-editor"))) {
    const text = readFileSync(file, "utf8")
    for (const match of text.matchAll(HREF)) links.push({ href: match[1], from: relative(ROOT, file) })
  }
  return links
}

function resolves(href: string): boolean {
  const path = href.split("#")[0].split("?")[0].replace(/\/+$/, "") || "/"
  return ROUTE_PATTERNS.some((pattern) => pattern.test(path))
}

test("every href in the invoice editor resolves to a real page", () => {
  const links = editorLinks()
  assert.ok(links.length > 0, "no links found — the scan is broken, not the editor")

  const dead = links.filter(({ href }) => !resolves(href))
  assert.deepEqual(
    dead.map((link) => `${link.href} (${link.from})`),
    [],
    "these editor links lead to a 404",
  )
})

test("the coming-soon feature behind the payment hint is unbuilt, not unknown", () => {
  // /coming-soon/<id> itself 404s for an unknown or already-live id, so pointing
  // at one would be the same bug in a new place.
  const { href } = editorLinks().find((link) => link.href.startsWith("/coming-soon/")) ?? { href: "" }
  assert.ok(href, "no coming-soon link in the editor")

  const feature = featureById(href.replace("/coming-soon/", ""))
  assert.ok(feature, "coming-soon link names a feature that config/features.ts does not define")
  assert.notEqual(feature?.status, "live", "a live feature belongs on its own route, not coming-soon")
})