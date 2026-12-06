/**
 * Invoice design: everything about how a document looks, separate from what
 * it says. Stored on the invoice as a partial (`invoice.design`); anything not
 * set falls back to DEFAULT_DESIGN, which reproduces the original Folio look,
 * so invoices saved before this existed render exactly as they did.
 *
 * Layout, spacing, table, paper, labels, watermark and the show toggles are
 * Folio features. Accent colour and typeface also apply to the other A4
 * templates when set.
 */

import type { Invoice, InvoiceLanguage } from "./types"

export type DocLayout = "classic" | "split" | "banner" | "centered"
export type TableStyle = "lines" | "striped" | "boxed" | "minimal"
export type Paper = "white" | "cream" | "mist" | "mint" | "blush"
export type PageSize = "a4" | "letter"
export type TextSize = "s" | "m" | "l"
export type Density = "roomy" | "compact"
export type Margins = "narrow" | "normal" | "wide"
export type WatermarkKind = "none" | "draft" | "paid" | "copy" | "custom"

export type DocFontId = "geist" | "inter" | "manrope" | "plex" | "grotesk" | "source-serif" | "literata" | "playfair" | "classic" | "mono" | "jetbrains"

export interface DesignShow {
  logo: boolean
  /** Item descriptions under each line. */
  description: boolean
  amountInWords: boolean
  qr: boolean
  paymentDetails: boolean
  notes: boolean
  terms: boolean
  signature: boolean
  /** The page footer line (and the PDF's running footer). */
  footer: boolean
  pageNumber: boolean
  reverseCharge: boolean
  placeOfSupply: boolean
}

export interface InvoiceDesign {
  layout: DocLayout
  /** Hex colour for rules, labels and accents. */
  accent: string
  font: DocFontId
  headingFont: DocFontId | "same"
  textSize: TextSize
  density: Density
  margins: Margins
  table: TableStyle
  paper: Paper
  pageSize: PageSize
  /** Title in the accent colour. */
  accentTitle: boolean
  /** Uppercase, tracked-out title. */
  upperTitle: boolean
  show: DesignShow
  watermark: { kind: WatermarkKind; text?: string }
  /** Renamed labels (double-click a label on the invoice). Keys are LabelKey. */
  labels: Partial<Record<string, string>>
}

/** What's stored: any subset, `show` merged key by key. */
export type StoredDesign = Partial<Omit<InvoiceDesign, "show" | "watermark">> & { show?: Partial<DesignShow>; watermark?: InvoiceDesign["watermark"] }

export const INK = "#111318"

export const DEFAULT_DESIGN: InvoiceDesign = {
  layout: "classic",
  accent: INK,
  font: "geist",
  headingFont: "same",
  textSize: "m",
  density: "roomy",
  margins: "normal",
  table: "lines",
  paper: "white",
  pageSize: "a4",
  accentTitle: false,
  upperTitle: false,
  show: {
    logo: true,
    description: true,
    amountInWords: true,
    qr: true,
    paymentDetails: true,
    notes: true,
    terms: true,
    signature: true,
    footer: true,
    pageNumber: true,
    reverseCharge: true,
    placeOfSupply: true,
  },
  watermark: { kind: "none" },
  labels: {},
}

export function resolveDesign(inv: Pick<Invoice, "design">): InvoiceDesign {
  const d = inv.design ?? {}
  return {
    ...DEFAULT_DESIGN,
    ...d,
    show: { ...DEFAULT_DESIGN.show, ...d.show },
    watermark: d.watermark ?? DEFAULT_DESIGN.watermark,
    labels: d.labels ?? {},
  }
}

/* ------------------------------- fonts ------------------------------- */

/** Fonts for scripts the Latin faces don't cover (declared in lib/doc-fonts.ts). */
const CJK = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC"'
const SCRIPT_FIRST: Record<InvoiceLanguage, string> = {
  en: "",
  hi: "var(--font-doc-deva), ",
  ur: "var(--font-doc-arabic), ",
  ar: "var(--font-doc-arabic), ",
  zh: `${CJK}, `,
}
const SCRIPT_FALLBACK = `var(--font-doc-deva), var(--font-doc-arabic), ${CJK}`

export const DOC_FONTS: { id: DocFontId; label: string; kind: "Sans" | "Serif" | "Display" | "Mono"; stack: string; generic: string }[] = [
  { id: "geist", label: "Geist", kind: "Sans", stack: "var(--font-geist-sans)", generic: "ui-sans-serif, system-ui, sans-serif" },
  { id: "inter", label: "Inter", kind: "Sans", stack: "var(--font-inter)", generic: "ui-sans-serif, system-ui, sans-serif" },
  { id: "manrope", label: "Manrope", kind: "Sans", stack: "var(--font-manrope)", generic: "ui-sans-serif, system-ui, sans-serif" },
  { id: "plex", label: "IBM Plex Sans", kind: "Sans", stack: "var(--font-plex)", generic: "ui-sans-serif, system-ui, sans-serif" },
  { id: "grotesk", label: "Space Grotesk", kind: "Display", stack: "var(--font-doc-grotesk)", generic: "ui-sans-serif, system-ui, sans-serif" },
  { id: "playfair", label: "Playfair Display", kind: "Display", stack: "var(--font-doc-playfair)", generic: "Georgia, serif" },
  { id: "source-serif", label: "Source Serif", kind: "Serif", stack: "var(--font-source-serif)", generic: "Georgia, serif" },
  { id: "literata", label: "Literata", kind: "Serif", stack: "var(--font-literata)", generic: "Georgia, serif" },
  { id: "classic", label: "Classic serif", kind: "Serif", stack: '"Iowan Old Style", "Palatino Linotype", Palatino', generic: 'Georgia, "Times New Roman", serif' },
  { id: "mono", label: "Geist Mono", kind: "Mono", stack: "var(--font-geist-mono)", generic: "ui-monospace, monospace" },
  { id: "jetbrains", label: "JetBrains Mono", kind: "Mono", stack: "var(--font-jetbrains)", generic: "ui-monospace, monospace" },
]

/**
 * CSS font-family for a document. Non-Latin languages put their script's
 * font first, so the text never falls back to a metric-adjusted Arial face.
 */
export function fontStack(id: DocFontId, language: InvoiceLanguage = "en") {
  const f = DOC_FONTS.find((x) => x.id === id) ?? DOC_FONTS[0]
  return `${SCRIPT_FIRST[language] ?? ""}${f.stack}, ${SCRIPT_FALLBACK}, ${f.generic}`
}

/* ------------------------------ colours ------------------------------ */

export const ACCENTS: { name: string; value: string }[] = [
  { name: "Ink", value: INK },
  { name: "Blue", value: "#2563eb" },
  { name: "Indigo", value: "#4338ca" },
  { name: "Violet", value: "#7c3aed" },
  { name: "Rose", value: "#e11d48" },
  { name: "Orange", value: "#ea580c" },
  { name: "Amber", value: "#d97706" },
  { name: "Green", value: "#15803d" },
  { name: "Teal", value: "#0f766e" },
  { name: "Slate", value: "#475569" },
]

export const PAPERS: { id: Paper; label: string; color: string }[] = [
  { id: "white", label: "White", color: "#ffffff" },
  { id: "cream", label: "Cream", color: "#fbf8f1" },
  { id: "mist", label: "Mist", color: "#f5f7fb" },
  { id: "mint", label: "Mint", color: "#f3faf6" },
  { id: "blush", label: "Blush", color: "#fdf5f5" },
]

export function isHex(v: string) {
  return /^#[0-9a-f]{6}$/i.test(v)
}

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string) {
  if (!isHex(hex)) return 0
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Text colour that reads on top of the accent. */
export function onAccent(hex: string) {
  return luminance(hex) > 0.45 ? INK : "#ffffff"
}

/** A light wash of the accent for fills (striped rows, bands on a white page). */
export function tintOf(hex: string, amount = 0.08) {
  if (!isHex(hex)) return "#f4f4f5"
  const mix = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * amount + 255 * (1 - amount))
  return `#${[1, 3, 5].map((i) => mix(i).toString(16).padStart(2, "0")).join("")}`
}

/* ------------------------------ presets ------------------------------ */

export type ThemePreset = { id: string; name: string; design: Pick<InvoiceDesign, "accent" | "font" | "headingFont" | "layout" | "table" | "paper" | "accentTitle" | "upperTitle"> }

export const THEMES: ThemePreset[] = [
  { id: "mono", name: "Monochrome", design: { accent: INK, font: "geist", headingFont: "same", layout: "classic", table: "lines", paper: "white", accentTitle: false, upperTitle: false } },
  { id: "ocean", name: "Ocean", design: { accent: "#2563eb", font: "inter", headingFont: "same", layout: "split", table: "striped", paper: "mist", accentTitle: true, upperTitle: false } },
  { id: "forest", name: "Forest", design: { accent: "#15803d", font: "source-serif", headingFont: "same", layout: "classic", table: "lines", paper: "cream", accentTitle: true, upperTitle: false } },
  { id: "sunset", name: "Sunset", design: { accent: "#ea580c", font: "manrope", headingFont: "same", layout: "banner", table: "striped", paper: "white", accentTitle: false, upperTitle: false } },
  { id: "royal", name: "Royal", design: { accent: "#4338ca", font: "inter", headingFont: "playfair", layout: "centered", table: "minimal", paper: "white", accentTitle: true, upperTitle: false } },
  { id: "ledger", name: "Ledger", design: { accent: "#1f4d3a", font: "literata", headingFont: "same", layout: "centered", table: "boxed", paper: "cream", accentTitle: false, upperTitle: true } },
  { id: "blossom", name: "Blossom", design: { accent: "#e11d48", font: "manrope", headingFont: "playfair", layout: "split", table: "minimal", paper: "blush", accentTitle: true, upperTitle: false } },
  { id: "tech", name: "Terminal", design: { accent: "#0f766e", font: "plex", headingFont: "grotesk", layout: "banner", table: "boxed", paper: "white", accentTitle: false, upperTitle: true } },
]

/* ------------------------------ geometry ----------------------------- */

/** Page width in CSS px at 96 dpi, and height as a share of the width. */
export const PAGE = {
  a4: { width: 794, ratio: 1.4142, pdf: "A4" as const, label: "A4 · 210 × 297 mm" },
  letter: { width: 816, ratio: 1.2941, pdf: "Letter" as const, label: "US Letter · 8.5 × 11 in" },
}
