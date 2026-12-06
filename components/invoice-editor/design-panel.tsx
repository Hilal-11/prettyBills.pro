"use client"

import * as React from "react"
import { HexColorInput, HexColorPicker } from "react-colorful"
import {
  CheckIcon,
  ChevronDownIcon,
  ColumnsIcon,
  EyeIcon,
  FileIcon,
  LanguagesIcon,
  LayoutTemplateIcon,
  type LucideIcon,
  PaletteIcon,
  PipetteIcon,
  RotateCcwIcon,
  SparklesIcon,
  StampIcon,
  TableIcon,
  TagIcon,
  TypeIcon,
} from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CURRENCIES } from "@/lib/invoice/config"
import {
  ACCENTS,
  DEFAULT_DESIGN,
  DOC_FONTS,
  fontStack,
  INK,
  isHex,
  onAccent,
  PAGE,
  PAPERS,
  resolveDesign,
  THEMES,
  tintOf,
  type DesignShow,
  type DocFontId,
  type DocLayout,
  type InvoiceDesign,
  type StoredDesign,
  type TableStyle,
} from "@/lib/invoice/design"
import { defaultLabel, LANGUAGES, RENAMABLE, type LabelKey } from "@/lib/invoice/i18n"
import { DEFAULT_TEMPLATE_ID, TEMPLATES, templateMeta } from "@/lib/invoice/templates"
import type { Invoice } from "@/lib/invoice/types"

import { Combobox, Segmented, ToggleRow } from "./fields"
import { MiniThumb } from "./toolbar"
import type { EditorApi } from "./use-editor"

/** The Design tab: how the invoice looks. Everything here is undoable and saved with the invoice. */
export function DesignPanel({ ed }: { ed: EditorApi }) {
  const inv = ed.invoice
  const ds = resolveDesign(inv)
  const folio = (inv.templateId || DEFAULT_TEMPLATE_ID) === DEFAULT_TEMPLATE_ID
  const receipt = templateMeta(inv.templateId).size === "80mm"

  const set = React.useCallback(
    (recipe: (d: StoredDesign, inv: Invoice) => void, key?: string) =>
      ed.update((draft) => {
        draft.design ??= {}
        recipe(draft.design, draft)
      }, key),
    [ed]
  )
  const setShow = (k: keyof DesignShow, v: boolean) => set((d) => void (d.show = { ...d.show, [k]: v }))
  const useFolio = () => ed.update((d) => void (d.templateId = DEFAULT_TEMPLATE_ID))

  const folioOnly = !folio && (
    <FolioNote onSwitch={useFolio}>Layouts, spacing, tables, labels and languages are part of the Folio template.</FolioNote>
  )

  return (
    <div className="space-y-2.5">
      <Group icon={LayoutTemplateIcon} title="Template" summary={templateMeta(inv.templateId).name}>
        <TemplateGrid ed={ed} />
      </Group>

      <Group icon={SparklesIcon} title="Theme presets" summary="One click: colour, type, layout">
        <div className="grid grid-cols-2 gap-2">
          {THEMES.map((th) => {
            const active = folio && (Object.keys(th.design) as (keyof typeof th.design)[]).every((k) => ds[k] === th.design[k])
            return (
              <button
                key={th.id}
                type="button"
                onClick={() =>
                  ed.update((draft) => {
                    draft.templateId = DEFAULT_TEMPLATE_ID
                    draft.design = { ...draft.design, ...th.design }
                  })
                }
                className={cn(
                  "group flex items-center gap-2.5 rounded-lg border p-2 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50",
                  active && "border-foreground/40 bg-muted/60"
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-md text-[15px] font-bold" style={{ backgroundColor: th.design.accent, color: onAccent(th.design.accent), fontFamily: fontStack(th.design.headingFont === "same" ? th.design.font : th.design.headingFont) }}>
                  Aa
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">{th.name}</span>
                  <span className="block truncate text-[11px] text-foreground/60">
                    {DOC_FONTS.find((f) => f.id === th.design.font)?.label} · {cap(th.design.layout)}
                  </span>
                </span>
                {active && <CheckIcon className="ml-auto size-3.5 shrink-0" />}
              </button>
            )
          })}
        </div>
      </Group>

      <Group icon={ColumnsIcon} title="Layout" summary={folio ? cap(ds.layout) : "Folio only"}>
        {folioOnly}
        <Disabled off={!folio}>
          <div className="grid grid-cols-4 gap-2">
            {LAYOUTS.map((l) => (
              <Tile key={l.id} label={l.label} active={ds.layout === l.id} onClick={() => set((d) => void (d.layout = l.id))}>
                <LayoutSketch id={l.id} />
              </Tile>
            ))}
          </div>
          <Row label="Spacing">
            <Segmented label="Spacing" layoutId="ds-density" value={ds.density} options={[{ value: "roomy", label: "Roomy" }, { value: "compact", label: "Compact" }]} onChange={(v) => set((d) => void (d.density = v))} />
          </Row>
          <Row label="Margins">
            <Segmented label="Margins" layoutId="ds-margins" value={ds.margins} options={[{ value: "narrow", label: "Narrow" }, { value: "normal", label: "Normal" }, { value: "wide", label: "Wide" }]} onChange={(v) => set((d) => void (d.margins = v))} />
          </Row>
          {inv.from.logo?.url && ds.layout === "classic" && (
            <Row label="Logo position">
              <Segmented
                label="Logo position"
                layoutId="ds-logo-pos"
                value={inv.from.logo.position}
                options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]}
                onChange={(v) => ed.update((d) => void (d.from.logo && (d.from.logo.position = v)))}
              />
            </Row>
          )}
          {inv.from.logo?.url && (
            <Row label="Logo size">
              <Segmented
                label="Logo size"
                layoutId="ds-logo-size"
                value={inv.from.logo.size}
                options={[{ value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }]}
                onChange={(v) => ed.update((d) => void (d.from.logo && (d.from.logo.size = v)))}
              />
            </Row>
          )}
        </Disabled>
      </Group>

      <Group icon={PaletteIcon} title="Colours" summary={ACCENTS.find((a) => a.value.toLowerCase() === ds.accent.toLowerCase())?.name ?? ds.accent.toUpperCase()}>
        {receipt && <p className="text-xs text-foreground/65">The 80 mm receipt prints in black for thermal printers.</p>}
        <div>
          <p className="mb-2 text-xs font-medium text-foreground/70">Accent</p>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENTS.map((a) => (
              <Swatch key={a.value} color={a.value} label={a.name} active={ds.accent.toLowerCase() === a.value.toLowerCase()} onClick={() => set((d) => void (d.accent = a.value))} />
            ))}
            <CustomColor value={ds.accent} onChange={(v) => set((d) => void (d.accent = v), "accent")} />
          </div>
        </div>
        <Disabled off={!folio}>
          <div className="grid gap-1 rounded-lg border">
            <ToggleRow label="Title in accent colour" checked={ds.accentTitle} onChange={(v) => set((d) => void (d.accentTitle = v))} />
          </div>
        </Disabled>
        <Row label="Page">
          <Segmented
            label="Page colour"
            layoutId="ds-page-color"
            value={inv.pageColor}
            options={[
              { value: "white", label: <><span className="size-2.5 rounded-full border border-black/20 bg-white" /> Light</> },
              { value: "black", label: <><span className="size-2.5 rounded-full border border-white/30 bg-[#0b0b0c]" /> Dark</> },
            ]}
            onChange={(v) => ed.update((d) => void (d.pageColor = v))}
          />
        </Row>
        {folio && inv.pageColor === "white" && (
          <div>
            <p className="mb-2 text-xs font-medium text-foreground/70">Paper</p>
            <div className="flex flex-wrap gap-2">
              {PAPERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => set((d) => void (d.paper = p.id))}
                  className={cn("flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors hover:bg-muted/50", ds.paper === p.id && "border-foreground/40 bg-muted/60 font-medium")}
                >
                  <span className="size-3.5 rounded-full border border-black/15" style={{ backgroundColor: p.color }} />
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </Group>

      <Group icon={TypeIcon} title="Typography" summary={`${DOC_FONTS.find((f) => f.id === ds.font)?.label} · ${{ s: "Small", m: "Medium", l: "Large" }[ds.textSize]}`}>
        <div>
          <p className="mb-2 text-xs font-medium text-foreground/70">Typeface</p>
          <FontGrid value={ds.font} onChange={(id) => set((d) => void (d.font = id))} />
        </div>
        <Disabled off={!folio}>
          <Row label="Headings">
            <Combobox
              field="design.headingFont"
              value={ds.headingFont}
              options={[{ value: "same", label: "Same as text" }, ...DOC_FONTS.map((f) => ({ value: f.id, label: f.label, hint: f.kind }))]}
              onChange={(v) => set((d) => void (d.headingFont = v as DocFontId | "same"))}
              searchPlaceholder="Search fonts"
            />
          </Row>
          <Row label="Text size">
            <Segmented label="Text size" layoutId="ds-size" value={ds.textSize} options={[{ value: "s", label: "Small" }, { value: "m", label: "Medium" }, { value: "l", label: "Large" }]} onChange={(v) => set((d) => void (d.textSize = v))} />
          </Row>
          <div className="rounded-lg border">
            <ToggleRow label="Uppercase title" hint="Spaced capitals, e.g. TAX INVOICE" checked={ds.upperTitle} onChange={(v) => set((d) => void (d.upperTitle = v))} />
          </div>
        </Disabled>
      </Group>

      <Group icon={TableIcon} title="Items table" summary={folio ? cap(ds.table) : "Columns"}>
        <Disabled off={!folio}>
          <div className="grid grid-cols-4 gap-2">
            {TABLES.map((tb) => (
              <Tile key={tb.id} label={tb.label} active={ds.table === tb.id} onClick={() => set((d) => void (d.table = tb.id))}>
                <TableSketch id={tb.id} accent={ds.accent} />
              </Tile>
            ))}
          </div>
        </Disabled>
        <div className="divide-y rounded-lg border">
          <ToggleRow label="HSN / SAC column" checked={inv.columns.hsn} onChange={(v) => ed.update((d) => void (d.columns.hsn = v))} />
          <ToggleRow label="Unit after quantity" checked={inv.columns.unit} onChange={(v) => ed.update((d) => void (d.columns.unit = v))} />
          <ToggleRow label="Discount column" checked={inv.columns.discount} onChange={(v) => ed.update((d) => void (d.columns.discount = v))} />
          <ToggleRow label="Tax rate column" checked={inv.columns.tax} onChange={(v) => ed.update((d) => void (d.columns.tax = v))} />
          {folio && <ToggleRow label="Item descriptions" hint="The second line under each item" checked={ds.show.description} onChange={(v) => setShow("description", v)} />}
        </div>
      </Group>

      <Group icon={EyeIcon} title="Show on invoice" summary="Logo, QR, notes, footer…">
        {folioOnly}
        <Disabled off={!folio}>
          <div className="divide-y rounded-lg border">
            <ToggleRow label="Logo" checked={ds.show.logo} onChange={(v) => setShow("logo", v)} />
            <ToggleRow label="UPI QR code" hint={!inv.payment.upiId ? "Add a UPI ID in Payment first" : undefined} checked={inv.payment.showUpiQr} onChange={(v) => ed.update((d) => void (d.payment.showUpiQr = v))} />
            <ToggleRow label="Payment details" hint="Bank account and instructions" checked={ds.show.paymentDetails} onChange={(v) => setShow("paymentDetails", v)} />
            <ToggleRow label="Amount in words" hint={inv.language !== "en" ? "Printed for English invoices in rupees" : undefined} checked={inv.showAmountInWords} onChange={(v) => ed.update((d) => void (d.showAmountInWords = v))} />
            <ToggleRow label="Place of supply" checked={ds.show.placeOfSupply} onChange={(v) => setShow("placeOfSupply", v)} />
            <ToggleRow label="Reverse-charge line" checked={ds.show.reverseCharge} onChange={(v) => setShow("reverseCharge", v)} />
            <ToggleRow label="Notes" checked={ds.show.notes} onChange={(v) => setShow("notes", v)} />
            <ToggleRow label="Terms & conditions" checked={ds.show.terms} onChange={(v) => setShow("terms", v)} />
            <ToggleRow label="Signature" hint={!inv.signature?.show ? "Turned off in Signature" : undefined} checked={ds.show.signature} onChange={(v) => setShow("signature", v)} />
            <ToggleRow label="Page footer" checked={ds.show.footer} onChange={(v) => setShow("footer", v)} />
            <ToggleRow label="Page numbers" checked={ds.show.pageNumber} disabled={!ds.show.footer} onChange={(v) => setShow("pageNumber", v)} />
          </div>
        </Disabled>
      </Group>

      <Group icon={FileIcon} title="Page" summary={`${folio ? PAGE[ds.pageSize].label.split(" · ")[0] : "A4"} · ${inv.pageColor === "black" ? "Dark" : "Light"}`}>
        <Disabled off={!folio}>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PAGE) as (keyof typeof PAGE)[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => set((d) => void (d.pageSize = k))}
                className={cn("flex items-center gap-2.5 rounded-lg border p-2.5 text-left transition-colors hover:bg-muted/50", ds.pageSize === k && "border-foreground/40 bg-muted/60")}
              >
                <span className="grid h-9 shrink-0 place-items-center rounded-[3px] border-[1.5px] border-foreground/50 bg-background" style={{ width: 36 / PAGE[k].ratio }} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">{k === "a4" ? "A4" : "US Letter"}</span>
                  <span className="block text-[11px] text-foreground/60">{PAGE[k].label.split(" · ")[1]}</span>
                </span>
              </button>
            ))}
          </div>
        </Disabled>
        <Disabled off={!folio}>
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-foreground/70">
              <StampIcon className="size-3.5" /> Watermark
            </p>
            <Segmented
              label="Watermark"
              layoutId="ds-watermark"
              value={ds.watermark.kind}
              options={[
                { value: "none", label: "None" },
                { value: "draft", label: "Draft" },
                { value: "paid", label: "Paid" },
                { value: "copy", label: "Copy" },
                { value: "custom", label: "Custom" },
              ]}
              onChange={(v) => set((d) => void (d.watermark = { kind: v, text: d.watermark?.text }))}
            />
            {ds.watermark.kind === "custom" && (
              <Input className="mt-2 h-9 text-sm" placeholder="e.g. CONFIDENTIAL" maxLength={24} value={ds.watermark.text ?? ""} onChange={(e) => set((d) => void (d.watermark = { kind: "custom", text: e.target.value }), "watermark")} />
            )}
          </div>
        </Disabled>
      </Group>

      <Group icon={LanguagesIcon} title="Language & region" summary={`${LANGUAGES.find((l) => l.code === inv.language)?.label ?? "English"} · ${inv.currency}`}>
        {folioOnly}
        <Disabled off={!folio}>
          <div>
            <p className="mb-2 text-xs font-medium text-foreground/70">Invoice language</p>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => ed.update((d) => void (d.language = l.code))}
                  className={cn("flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors hover:bg-muted/50", inv.language === l.code && "border-foreground/40 bg-muted/60")}
                >
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium" dir={l.dir} style={{ fontFamily: fontStack("geist", l.code) }}>
                      {l.native}
                    </span>
                    <span className="block text-[11px] text-foreground/60">
                      {l.label}
                      {l.dir === "rtl" && " · right to left"}
                    </span>
                  </span>
                  {inv.language === l.code && <CheckIcon className="size-3.5 shrink-0" />}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-foreground/60">Translates the printed labels. Names, items and notes stay as you type them.</p>
          </div>
        </Disabled>
        <Row label="Currency">
          <Combobox
            field="currency"
            value={inv.currency}
            options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} · ${c.name}`, hint: c.symbol.trim() }))}
            onChange={(v) =>
              ed.update((d) => {
                d.currency = v
                if (v === "INR") d.exchangeRate = undefined
              })
            }
            searchPlaceholder="Search currencies"
          />
        </Row>
        {inv.currency !== "INR" && (
          <p className="-mt-1 text-xs text-foreground/65">
            Set the exchange rate in{" "}
            <button type="button" className="font-medium text-brand underline-offset-2 hover:underline dark:text-[#6da2ff]" onClick={() => ed.focusSection("details", "exchangeRate")}>
              Details
            </button>{" "}
            for GST reporting.
          </p>
        )}
        <Row label="Dates">
          <Segmented
            label="Date format"
            layoutId="ds-date-format"
            value={inv.dateFormat}
            options={[
              { value: "DD MMM YYYY", label: "06 Dec 2026" },
              { value: "DD/MM/YYYY", label: "06/12/2026" },
            ]}
            onChange={(v) => ed.update((d) => void (d.dateFormat = v))}
          />
        </Row>
      </Group>

      <Group icon={TagIcon} title="Labels" summary={Object.keys(ds.labels).length ? `${Object.keys(ds.labels).length} renamed` : "Rename any heading"}>
        {folioOnly}
        <Disabled off={!folio}>
          <LabelsEditor ed={ed} labels={ds.labels} set={set} />
        </Disabled>
      </Group>

      <div className="flex items-center justify-between gap-3 px-1 pt-1 pb-2">
        <p className="text-xs text-foreground/60">Design is saved with this invoice. Ctrl+Z undoes any change.</p>
        <Button
          variant="ghost"
          className="h-8 shrink-0 gap-1.5 text-[13px] text-foreground/75"
          disabled={!inv.design || Object.keys(inv.design).length === 0}
          onClick={() => ed.update((d) => void delete d.design)}
        >
          <RotateCcwIcon /> Reset design
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------ pieces ------------------------------------ */

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const LAYOUTS: { id: DocLayout; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "split", label: "Split" },
  { id: "banner", label: "Banner" },
  { id: "centered", label: "Centred" },
]

const TABLES: { id: TableStyle; label: string }[] = [
  { id: "lines", label: "Lines" },
  { id: "striped", label: "Striped" },
  { id: "boxed", label: "Boxed" },
  { id: "minimal", label: "Minimal" },
]

function Group({ icon: Icon, title, summary, defaultOpen = true, children }: { icon: LucideIcon; title: string; summary?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(defaultOpen)
  const id = React.useId()
  return (
    <section className={cn("rounded-xl border bg-card/60 transition-colors", open && "bg-card")}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="grid size-7 shrink-0 place-items-center rounded-md border bg-background text-foreground/80">
          <Icon className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold">{title}</span>
          {!open && summary && <span className="block truncate text-xs text-foreground/65">{summary}</span>}
        </span>
        <ChevronDownIcon className={cn("size-4 shrink-0 text-foreground/50 transition-transform duration-200", open && "rotate-180")} />
      </button>
      {open && (
        <div id={id} className="space-y-4 border-t px-3.5 pt-4 pb-4">
          {children}
        </div>
      )}
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_1fr] items-center gap-3">
      <span className="text-xs font-medium text-foreground/70">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** Greys out options that don't apply to the current template. */
function Disabled({ off, children }: { off: boolean; children: React.ReactNode }) {
  return (
    <div inert={off} aria-disabled={off || undefined} className={cn("space-y-4", off && "opacity-45 select-none")}>
      {children}
    </div>
  )
}

function FolioNote({ children, onSwitch }: { children: React.ReactNode; onSwitch: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand/8 px-3 py-2 text-xs text-brand-deep dark:text-[#8fb5ff]">
      <span>{children}</span>
      <Button variant="outline" className="h-7 shrink-0 bg-background px-2 text-xs" onClick={onSwitch}>
        Use Folio
      </Button>
    </div>
  )
}

function Tile({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className="group grid gap-1.5 text-center outline-none">
      <span
        className={cn(
          "grid aspect-[4/3] place-items-stretch rounded-lg border bg-background p-2 transition-all group-hover:border-foreground/30 group-focus-visible:ring-2 group-focus-visible:ring-ring/50",
          active && "border-foreground/60 shadow-[0_0_0_1px_var(--color-foreground)]"
        )}
      >
        {children}
      </span>
      <span className={cn("text-[11px]", active ? "font-semibold text-foreground" : "text-foreground/65")}>{label}</span>
    </button>
  )
}

function LayoutSketch({ id }: { id: DocLayout }) {
  const bar = "rounded-full bg-foreground/25"
  const dark = "rounded-full bg-foreground/60"
  if (id === "split")
    return (
      <span className="flex flex-col gap-[3px]">
        <span className="flex justify-between">
          <span className="grid gap-[3px]">
            <span className="size-2 rounded-full bg-foreground/50" />
            <span className={cn(bar, "h-[3px] w-6")} />
          </span>
          <span className="grid justify-items-end gap-[3px]">
            <span className={cn(dark, "h-[4px] w-7")} />
            <span className={cn(bar, "h-[3px] w-5")} />
          </span>
        </span>
        <span className="h-[2px] w-full bg-foreground/50" />
        <span className={cn(bar, "h-[3px] w-full")} />
        <span className={cn(bar, "h-[3px] w-4/5")} />
      </span>
    )
  if (id === "banner")
    return (
      <span className="-m-2 flex flex-col gap-[3px]">
        <span className="flex h-4 items-center justify-between rounded-t-[7px] bg-foreground/70 px-1.5">
          <span className="h-[4px] w-7 rounded-full bg-background/90" />
          <span className="size-2 rounded-[2px] bg-background/90" />
        </span>
        <span className="flex gap-[3px] px-2">
          <span className="h-2.5 flex-1 rounded-[2px] bg-foreground/12" />
          <span className="h-2.5 flex-1 rounded-[2px] bg-foreground/12" />
          <span className="h-2.5 flex-1 rounded-[2px] bg-foreground/12" />
        </span>
        <span className={cn(bar, "mx-2 h-[3px]")} />
      </span>
    )
  if (id === "centered")
    return (
      <span className="flex flex-col items-center gap-[3px]">
        <span className="size-2 rounded-full bg-foreground/50" />
        <span className={cn(dark, "h-[4px] w-9")} />
        <span className="w-full border-y-[3px] border-double border-foreground/40 py-[1px]">
          <span className={cn(bar, "mx-auto block h-[2px] w-2/3")} />
        </span>
        <span className={cn(bar, "h-[3px] w-full")} />
      </span>
    )
  return (
    <span className="flex flex-col gap-[3px]">
      <span className="flex items-start justify-between">
        <span className={cn(dark, "h-[5px] w-8")} />
        <span className="size-2.5 rounded-[2px] bg-foreground/60" />
      </span>
      <span className={cn(bar, "h-[3px] w-10")} />
      <span className={cn(bar, "h-[3px] w-6")} />
      <span className="mt-auto h-[2px] w-full bg-foreground/50" />
      <span className={cn(bar, "h-[3px] w-full")} />
    </span>
  )
}

function TableSketch({ id, accent }: { id: TableStyle; accent: string }) {
  const rows = [0, 1, 2]
  const ink = accent === INK ? "var(--color-foreground)" : accent
  return (
    <span className={cn("flex flex-col justify-center", id === "boxed" && "border border-foreground/30")}>
      <span
        className={cn("h-[6px]", id === "lines" && "border-b-2", id === "minimal" && "border-b border-foreground/30")}
        style={id === "striped" ? { backgroundColor: ink } : id === "boxed" ? { backgroundColor: tintOf(accent === INK ? "#64748b" : accent, 0.25) } : id === "lines" ? { borderColor: ink } : undefined}
      />
      {rows.map((r) => (
        <span
          key={r}
          className={cn("h-[6px]", (id === "boxed" || id === "minimal") && r < 2 && "border-b border-foreground/20")}
          style={id === "striped" && r % 2 === 1 ? { backgroundColor: tintOf(accent === INK ? "#64748b" : accent, 0.2) } : undefined}
        />
      ))}
    </span>
  )
}

function Swatch({ color, label, active, onClick }: { color: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn("grid size-7 place-items-center rounded-full border border-black/10 transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring/60", active && "ring-2 ring-foreground/70 ring-offset-2 ring-offset-background")}
      style={{ backgroundColor: color }}
    >
      {active && <CheckIcon className="size-3.5" style={{ color: onAccent(color) }} />}
    </button>
  )
}

function CustomColor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const preset = ACCENTS.some((a) => a.value.toLowerCase() === value.toLowerCase())
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label="Custom colour"
            title="Custom colour"
            className={cn(
              "grid size-7 place-items-center rounded-full border border-dashed border-foreground/40 text-foreground/70 transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring/60",
              !preset && "border-solid ring-2 ring-foreground/70 ring-offset-2 ring-offset-background"
            )}
            style={!preset ? { backgroundColor: value, color: onAccent(value) } : { background: "conic-gradient(#f43f5e,#f59e0b,#22c55e,#0ea5e9,#8b5cf6,#f43f5e)" }}
          />
        }
      >
        <PipetteIcon className={cn("size-3.5", preset && "rounded-full bg-background p-0.5")} />
      </PopoverTrigger>
      <PopoverContent className="w-56 space-y-3 p-3" align="end">
        <HexColorPicker color={isHex(value) ? value : DEFAULT_DESIGN.accent} onChange={onChange} style={{ width: "100%", height: 150 }} />
        <div className="flex items-center gap-2">
          <span className="size-7 shrink-0 rounded-md border" style={{ backgroundColor: value }} />
          <HexColorInput prefixed color={value} onChange={(v) => isHex(v) && onChange(v)} className="h-8 w-full rounded-md border bg-background px-2 font-mono text-sm uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring/50" aria-label="Hex colour" />
        </div>
      </PopoverContent>
    </Popover>
  )
}

function FontGrid({ value, onChange }: { value: DocFontId; onChange: (id: DocFontId) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {DOC_FONTS.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onChange(f.id)}
          aria-pressed={value === f.id}
          className={cn("flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50", value === f.id && "border-foreground/40 bg-muted/60")}
        >
          <span className="w-7 shrink-0 text-[17px] leading-none" style={{ fontFamily: fontStack(f.id) }}>
            Aa
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[12px] font-medium" style={{ fontFamily: fontStack(f.id) }}>
              {f.label}
            </span>
            <span className="block text-[10px] text-foreground/55">{f.kind}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

/** Template gallery: live thumbnails of this invoice in every template. */
function TemplateGrid({ ed }: { ed: EditorApi }) {
  const invoice = React.useDeferredValue(ed.invoice)
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {TEMPLATES.map((t) => {
        const active = t.slug === (ed.invoice.templateId || DEFAULT_TEMPLATE_ID)
        return (
          <button key={t.slug} type="button" onClick={() => ed.update((d) => void (d.templateId = t.slug))} aria-pressed={active} className="group grid gap-1.5 text-left outline-none" title={t.description}>
            <span className={cn("relative block rounded-[5px] p-0.5 transition-all group-focus-visible:ring-2 group-focus-visible:ring-ring/50", active ? "bg-foreground/80" : "group-hover:bg-foreground/20")}>
              <Thumb invoice={invoice} slug={t.slug} />
              {t.recommended && <span className="absolute top-1.5 left-1.5 rounded bg-brand px-1 py-px text-[9px] font-semibold text-white">Default</span>}
            </span>
            <span className={cn("truncate text-[11px]", active ? "font-semibold" : "text-foreground/70")}>
              {t.name}
              <span className="text-foreground/45"> · {t.category}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

const Thumb = React.memo(function Thumb({ invoice, slug }: { invoice: Invoice; slug: string }) {
  return <MiniThumb invoice={invoice} slug={slug} className="w-full" />
})

function LabelsEditor({ ed, labels, set }: { ed: EditorApi; labels: InvoiceDesign["labels"]; set: (recipe: (d: StoredDesign) => void, key?: string) => void }) {
  const groups = Array.from(new Set(RENAMABLE.map((r) => r.group)))
  const changed = Object.keys(labels).length
  return (
    <div className="space-y-3">
      <p className="text-xs text-foreground/65">
        Tip: <b className="font-semibold text-foreground/85">double-click</b> any heading on the invoice to rename it right there.
      </p>
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-foreground/55 uppercase">{g}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {RENAMABLE.filter((r) => r.group === g).map(({ key }) => (
              <LabelInput key={key} k={key} value={labels[key] ?? ""} placeholder={defaultLabel(key, ed.invoice.language)} onChange={(v) => set((d) => {
                const next = { ...(d.labels ?? {}) }
                if (v.trim()) next[key] = v
                else delete next[key]
                d.labels = next
              }, `label.${key}`)} />
            ))}
          </div>
        </div>
      ))}
      {changed > 0 && (
        <Button variant="outline" className="h-8 gap-1.5 text-[13px]" onClick={() => set((d) => void (d.labels = {}))}>
          <RotateCcwIcon /> Reset {changed} label{changed === 1 ? "" : "s"}
        </Button>
      )}
    </div>
  )
}

function LabelInput({ k, value, placeholder, onChange }: { k: LabelKey; value: string; placeholder: string; onChange: (v: string) => void }) {
  return <Input aria-label={`Label: ${defaultLabel(k)}`} title={defaultLabel(k)} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cn("h-8 text-[13px]", value && "border-foreground/40")} />
}
