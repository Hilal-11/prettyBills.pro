import type { CSSProperties, ReactNode } from "react"
import { cn } from "cn"

import { currencySymbol, PAYMENT_TERMS, SIGNATURE_FONTS, stateLabel } from "@/lib/invoice/config"
import { formatDate } from "@/lib/invoice/format"
import { quoteLabel } from "@/lib/billing/quotes"
import { fontStack, INK, luminance, onAccent, PAGE, PAPERS, resolveDesign, tintOf, type InvoiceDesign } from "@/lib/invoice/design"
import { formatDocDate, languageMeta, translator, type LabelKey, type Translate } from "@/lib/invoice/i18n"
import { amountInWords, formatMoney, type Totals } from "@/lib/invoice/totals"
import type { Address, Invoice } from "@/lib/invoice/types"
import type { qrPath } from "@/lib/landing/qr"

/**
 * "Folio" (slug `standard`): the default, recommended template. A plain,
 * document-style layout that prints every field the editor supports, and the
 * one the Design panel customises (layout, colours, type, spacing, language…).
 * Sized in `em` off the container width like every other template.
 *
 * Regions are tagged with `data-region` so the editor can link preview ⇄ form,
 * and editable text with `data-edit="<path>"` (lib/invoice/paths.ts) so it can
 * be edited in place with a double-click.
 */

type Qr = ReturnType<typeof qrPath>

const numeric = "tabular-nums [font-feature-settings:'tnum']"

const pages = {
  white: { "--ink": "#111318", "--muted": "#4b5160", "--rule": "#e3e5ea", "--strong-rule": "#111318", "--link": "#3b5bdb" },
  black: { "--paper": "#0b0b0c", "--ink": "#f5f5f6", "--muted": "rgb(255 255 255 / 0.65)", "--rule": "rgb(255 255 255 / 0.15)", "--strong-rule": "rgb(255 255 255 / 0.7)", "--link": "#8fb0ff" },
} as const

const TEXT_SIZE = { s: 1.6, m: 1.72, l: 1.86 }
const MARGINS = { narrow: { x: 2.2, top: 2.2 }, normal: { x: 3, top: 3 }, wide: { x: 4.2, top: 4 } }

/** Document title as a label key, so it follows the language and can be renamed. */
function titleKey(invoice: Invoice, receipt: boolean): LabelKey {
  if (receipt) return "receipt"
  if (invoice.quote) return invoice.quote.kind === "proforma" ? "proforma" : invoice.quote.title === "Estimate" ? "estimate" : "quotation"
  return invoice.title === "Bill of Supply" ? "billOfSupply" : invoice.title === "Invoice" ? "invoice" : "taxInvoice"
}

function docTools(invoice: Invoice) {
  const design = resolveDesign(invoice)
  const language = invoice.language ?? "en"
  const t = translator(language, design.labels)
  const symbol = currencySymbol(invoice.currency)
  const intl = invoice.currency !== "INR"
  const money = (p: number, o: Parameters<typeof formatMoney>[1] = {}) => formatMoney(p, { symbol, intl, ...o })
  const date = (iso: string) => formatDocDate(iso, invoice.dateFormat, language, (i) => formatDate(i, invoice.dateFormat))
  return { design, language, t, money, date }
}

/** Footer text shared by the preview footer and the PDF page footer. */
export function footerText(invoice: Invoice, totals: Totals) {
  if (invoice.footer) return invoice.footer
  const { t, money, date } = docTools(invoice)
  if (invoice.quote) {
    const total = money(totals.total, { whole: true })
    const until = invoice.quote.validUntil ? ` · ${t("validUntil")} ${date(invoice.quote.validUntil)}` : ""
    return `${quoteLabel(invoice.number, invoice.revision)} · ${total}${until}`
  }
  const amount = money(invoice.status === "paid" ? totals.total : totals.balanceDue, { whole: true })
  return `${invoice.number} · ${invoice.status === "paid" ? t("headPaid", { amount }) : t("headDue", { amount, date: date(invoice.dueDate) })}`
}

/** The page-number template ("Page {n} of {total}") in the document's language, for the PDF footer. */
export function pageLabel(invoice: Invoice) {
  const { t } = docTools(invoice)
  return t("page", { n: "{n}", total: "{total}" })
}

/** Font, direction and page size the PDF renderer needs. */
export function printSpec(invoice: Invoice) {
  const { design, language } = docTools(invoice)
  return { font: fontStack(design.font, language), dir: languageMeta(language).dir, page: PAGE[design.pageSize] ?? PAGE.a4, show: design.show }
}

/** Colours for a document: paper, accent (kept readable on a black page) and its light tint. */
function palette(design: InvoiceDesign, black: boolean) {
  const paper = black ? "#0b0b0c" : (PAPERS.find((p) => p.id === design.paper)?.color ?? "#ffffff")
  const custom = design.accent !== INK
  // a near-black accent disappears on a black page: use the page's ink instead
  const accent = black && luminance(design.accent) < 0.12 ? "#f5f5f6" : design.accent
  const tint = black ? "rgb(255 255 255 / 0.07)" : tintOf(design.accent, 0.08)
  return { paper, accent, tint, custom }
}

export function StandardTemplate({ invoice, totals, fill, qr, kind = "invoice", print = false }: { invoice: Invoice; totals: Totals; fill: boolean; qr: Qr; kind?: "invoice" | "receipt"; print?: boolean }) {
  const black = invoice.pageColor === "black"
  const receipt = kind === "receipt"
  const { design: ds, language, t, money, date } = docTools(invoice)
  const lang = languageMeta(language)
  const { paper, accent, tint, custom } = palette(ds, black)
  const show = ds.show
  const cols = invoice.columns
  const headlineAmount = money(receipt ? totals.amountPaid || totals.total : totals.balanceDue, { whole: true })
  const quote = !receipt ? invoice.quote : undefined
  const headline = receipt
    ? t("headPaidOn", { amount: headlineAmount, date: date(invoice.issueDate) })
    : quote
      ? quote.validUntil
        ? t("headValid", { amount: money(totals.total, { whole: true }), date: date(quote.validUntil) })
        : money(totals.total, { whole: true })
      : invoice.status === "paid"
        ? t("headPaid", { amount: money(totals.total, { whole: true }) })
        : t("headDue", { amount: headlineAmount, date: date(invoice.dueDate) })
  const terms = PAYMENT_TERMS.find((x) => x.value === invoice.paymentTerms)
  const termsText = terms && terms.value !== "custom" ? (terms.value === "due_on_receipt" ? t("dueOnReceipt") : t("net", { n: terms.days ?? 0 })) : null
  const sig = invoice.signature
  const tKey = titleKey(invoice, receipt)
  const headingFamily = ds.headingFont === "same" ? undefined : fontStack(ds.headingFont, language)
  const m = MARGINS[ds.margins]
  const page = PAGE[ds.pageSize] ?? PAGE.a4

  type Meta = { k: LabelKey; v: string; path?: string }
  const meta: Meta[] = quote
    ? [
        { k: quote.kind === "proforma" ? "proformaNumber" : quote.title === "Estimate" ? "estimateNumber" : "quotationNumber", v: invoice.number ? quoteLabel(invoice.number, invoice.revision) : "—" },
        { k: "dateOfIssue", v: date(invoice.issueDate) },
        ...(quote.validUntil ? [{ k: "validUntil" as const, v: date(quote.validUntil) }] : []),
        ...(invoice.poNumber ? [{ k: "poNumber" as const, v: invoice.poNumber, path: "poNumber" }] : []),
        ...(invoice.reference ? [{ k: "reference" as const, v: invoice.reference, path: "reference" }] : []),
      ]
    : [
        { k: "invoiceNumber", v: invoice.number || "—", path: receipt ? undefined : "number" },
        { k: receipt ? "datePaid" : "dateOfIssue", v: date(invoice.issueDate) },
        ...(!receipt ? [{ k: "dateDue" as const, v: date(invoice.dueDate) }] : []),
        ...(!receipt && termsText ? [{ k: "terms" as const, v: termsText }] : []),
        ...(invoice.poNumber ? [{ k: "poNumber" as const, v: invoice.poNumber, path: "poNumber" }] : []),
        ...(invoice.reference ? [{ k: "reference" as const, v: invoice.reference, path: "reference" }] : []),
      ]
  if (invoice.reverseCharge) meta.push({ k: "reverseCharge", v: t("yes") })
  const customFields = invoice.customFields.filter((c) => c.label && c.value)

  const title = (
    <h1
      data-region="details"
      data-edit={`label:${tKey}`}
      className={cn("leading-none font-bold", ds.upperTitle ? "text-[1.7em] tracking-[0.14em] uppercase" : "text-[2.1em] tracking-[-0.02em]")}
      style={{ color: ds.accentTitle ? accent : undefined, fontFamily: headingFamily }}
    >
      {t(tKey)}
    </h1>
  )
  const paidBadge = invoice.status === "paid" && !receipt && (
    <span className="mt-[0.6em] inline-block rounded-[0.3em] border border-[#12805c] px-[0.5em] text-[0.8em] font-bold tracking-[0.1em] text-[#12805c]">{t("wmPaid")}</span>
  )
  const logo = show.logo ? <Logo invoice={invoice} black={black} /> : null
  const metaList = (cls?: string) => (
    <dl data-region="details" className={cn("grid w-fit grid-cols-[auto_auto] gap-x-[1.4em] gap-y-[0.15em] text-[0.92em]", cls)}>
      {meta.map((r) => (
        <Row key={r.k} k={<Lbl t={t} k={r.k} />} v={<span data-edit={r.path}>{r.v}</span>} />
      ))}
    </dl>
  )
  const customList = customFields.length > 0 && (
    <dl data-region="more" className="grid w-fit grid-cols-[auto_auto] gap-x-[1.4em] gap-y-[0.15em] text-[0.92em]">
      {customFields.map((c) => (
        <Row key={c.id} k={<span data-edit={`customFields.${c.id}.label`}>{c.label}</span>} v={<span data-edit={`customFields.${c.id}.value`}>{c.value}</span>} />
      ))}
    </dl>
  )
  const label = (k: LabelKey, cls?: string) => (
    <p data-edit={`label:${k}`} className={cn("mb-[0.3em] text-[0.78em] font-semibold tracking-[0.08em] uppercase", cls)} style={{ color: custom || ds.layout !== "classic" ? accent : undefined }}>
      {t(k)}
    </p>
  )
  const client = (
    <div data-region="client">
      {ds.layout === "classic" ? (
        <p data-edit="label:billTo" className="font-semibold">
          {t("billTo")}
        </p>
      ) : (
        label("billTo")
      )}
      <p data-edit="billTo.name" className={cn(ds.layout !== "classic" && "font-semibold")}>
        {invoice.billTo.name || "—"}
      </p>
      <AddressLines a={invoice.billTo.address} path="billTo.address" />
      {invoice.billTo.gstin && (
        <p>
          GSTIN <span data-edit="billTo.gstin">{invoice.billTo.gstin}</span>
        </p>
      )}
      {invoice.billTo.email && <p data-edit="billTo.email">{invoice.billTo.email}</p>}
      {invoice.billTo.phone && <p data-edit="billTo.phone">{invoice.billTo.phone}</p>}
      {show.placeOfSupply && (
        <p className="mt-[0.4em] text-(--muted)">
          <span data-edit="label:placeOfSupply">{t("placeOfSupply")}</span>: {stateLabel(invoice.placeOfSupply) || "—"}
        </p>
      )}
      {invoice.supplyType === "export" && invoice.lut && (
        <p className="text-(--muted)">
          {t("lut")}: <span data-edit="lut">{invoice.lut}</span>
        </p>
      )}
    </div>
  )
  const shipTo = invoice.shipTo && (
    <div data-region="client">
      {ds.layout === "classic" ? (
        <p data-edit="label:shipTo" className="font-semibold">
          {t("shipTo")}
        </p>
      ) : (
        label("shipTo")
      )}
      <p data-edit="shipTo.name">{invoice.shipTo.name}</p>
      <AddressLines a={invoice.shipTo} path="shipTo" />
    </div>
  )
  const business = (opts: { label?: boolean; big?: boolean } = {}) => (
    <div data-region="business">
      {opts.label && label("from")}
      <p data-edit="from.name" className={cn("font-semibold", opts.big && "text-[1.25em] leading-tight")} style={opts.big ? { fontFamily: headingFamily } : undefined}>
        {invoice.from.name || "Your business"}
      </p>
      {invoice.from.legalName && invoice.from.legalName !== invoice.from.name && (
        <p data-edit="from.legalName" className="text-(--muted)">
          {invoice.from.legalName}
        </p>
      )}
      <AddressLines a={invoice.from.address} path="from.address" />
      {invoice.from.gstin && (
        <p>
          GSTIN <span data-edit="from.gstin">{invoice.from.gstin}</span>
        </p>
      )}
      {invoice.from.pan && !invoice.from.gstin && (
        <p>
          PAN <span data-edit="from.pan">{invoice.from.pan}</span>
        </p>
      )}
      {invoice.from.email && <p data-edit="from.email">{invoice.from.email}</p>}
      {invoice.from.phone && <p data-edit="from.phone">{invoice.from.phone}</p>}
      {invoice.from.website && <p data-edit="from.website">{invoice.from.website}</p>}
    </div>
  )

  /* ------------------------------ header layouts ------------------------------ */
  let head: ReactNode
  if (ds.layout === "split") {
    head = (
      <>
        <header className="flex items-start justify-between gap-[2em]">
          <div className="flex min-w-0 flex-col gap-[0.9em] text-[0.92em]">
            {logo && <div data-region="business">{logo}</div>}
            {business({ big: true })}
          </div>
          <div className="flex shrink-0 flex-col items-end text-end">
            {title}
            {paidBadge}
            <div className="mt-[1em]">{metaList("text-start")}</div>
            {customList && <div className="mt-[0.4em]">{customList}</div>}
          </div>
        </header>
        <div className="mt-[calc(1.8em*var(--sp))] h-[0.14em]" style={{ backgroundColor: accent }} />
        <div className="mt-[calc(1.6em*var(--sp))] grid grid-cols-2 gap-[2em] text-[0.92em]">
          {client}
          {shipTo || <div />}
        </div>
      </>
    )
  } else if (ds.layout === "banner") {
    head = (
      <>
        <header
          data-region="business"
          className="flex items-center justify-between gap-[2em] px-(--px) pt-[calc(2.4em*var(--sp))] pb-[calc(2em*var(--sp))]"
          style={{ backgroundColor: accent, color: onAccent(accent), margin: "calc(var(--pt) * -1) calc(var(--px) * -1) 0" }}
        >
          <div className="min-w-0">
            <h1
              data-region="details"
              data-edit={`label:${tKey}`}
              className={cn("leading-none font-bold", ds.upperTitle ? "text-[1.9em] tracking-[0.14em] uppercase" : "text-[2.4em] tracking-[-0.02em]")}
              style={{ fontFamily: headingFamily }}
            >
              {t(tKey)}
            </h1>
            <p className={cn("mt-[0.5em] text-[0.95em] opacity-85", numeric)}>
              <span data-edit={quote ? undefined : "number"}>{quote ? quoteLabel(invoice.number, invoice.revision) : invoice.number}</span>
            </p>
          </div>
          {show.logo && (
            <span className="shrink-0 rounded-[0.4em] bg-white p-[0.45em]">
              <Logo invoice={invoice} black={false} />
            </span>
          )}
        </header>
        {paidBadge}
        <div data-region="details" className="mt-[calc(1.6em*var(--sp))] grid gap-[0.8em] text-[0.88em]" style={{ gridTemplateColumns: `repeat(${Math.max(3, Math.min(4, meta.length - 1))}, minmax(0, 1fr))` }}>
          {meta.slice(1, 5).map((r) => (
            <div key={r.k} className="rounded-[0.35em] px-[0.8em] py-[0.55em]" style={{ backgroundColor: tint }}>
              <p data-edit={`label:${r.k}`} className="text-[0.82em] text-(--muted)">
                {t(r.k)}
              </p>
              <p data-edit={r.path} className={cn("font-semibold", numeric)}>
                {r.v}
              </p>
            </div>
          ))}
        </div>
        {(meta.length > 5 || customList) && (
          <div className="mt-[0.8em] flex flex-wrap gap-x-[3em] gap-y-[0.6em]">
            {meta.length > 5 && (
              <dl data-region="details" className="grid w-fit grid-cols-[auto_auto] gap-x-[1.4em] gap-y-[0.15em] text-[0.92em]">
                {meta.slice(5).map((r) => (
                  <Row key={r.k} k={<Lbl t={t} k={r.k} />} v={<span data-edit={r.path}>{r.v}</span>} />
                ))}
              </dl>
            )}
            {customList}
          </div>
        )}
        <div className={cn("mt-[calc(2em*var(--sp))] grid gap-[2em] text-[0.92em]", shipTo ? "grid-cols-3" : "grid-cols-2")}>
          {business({ label: true })}
          {client}
          {shipTo}
        </div>
      </>
    )
  } else if (ds.layout === "centered") {
    head = (
      <>
        <header data-region="business" className="flex flex-col items-center text-center">
          {logo}
          <p data-edit="from.name" className={cn("text-[1.9em] leading-tight font-semibold", logo && "mt-[0.5em]")} style={{ fontFamily: headingFamily }}>
            {invoice.from.name || "Your business"}
          </p>
          <h1 data-region="details" data-edit={`label:${tKey}`} className="mt-[0.35em] text-[0.95em] font-semibold tracking-[0.3em] uppercase" style={{ color: accent }}>
            {t(tKey)}
          </h1>
          {paidBadge}
        </header>
        <div data-region="details" className="mt-[calc(1.2em*var(--sp))] border-y-[0.22em] border-double py-[0.55em]" style={{ borderColor: accent }}>
          <div className={cn("flex flex-wrap justify-center gap-x-[2.2em] gap-y-[0.2em] text-[0.88em]", numeric)}>
            {meta.map((r) => (
              <span key={r.k}>
                <span data-edit={`label:${r.k}`} className="text-(--muted)">
                  {t(r.k)}
                </span>{" "}
                <span data-edit={r.path} className="font-semibold">
                  {r.v}
                </span>
              </span>
            ))}
          </div>
        </div>
        {customList && <div className="mt-[0.8em] flex justify-center">{customList}</div>}
        <div className={cn("mt-[calc(2em*var(--sp))] grid gap-[2em] text-[0.92em]", shipTo ? "grid-cols-3" : "grid-cols-2")}>
          <div data-region="business">
            {label("from")}
            <AddressLines a={invoice.from.address} path="from.address" />
            {invoice.from.gstin && (
              <p>
                GSTIN <span data-edit="from.gstin">{invoice.from.gstin}</span>
              </p>
            )}
            {invoice.from.email && <p data-edit="from.email">{invoice.from.email}</p>}
            {invoice.from.phone && <p data-edit="from.phone">{invoice.from.phone}</p>}
            {invoice.from.website && <p data-edit="from.website">{invoice.from.website}</p>}
          </div>
          {client}
          {shipTo}
        </div>
      </>
    )
  } else {
    const left = invoice.from.logo?.position === "left"
    head = (
      <>
        <header data-region="business" className={cn("flex items-start justify-between gap-[2em]", left && "flex-row-reverse")}>
          <div className={cn(left && "text-end")}>
            {title}
            {paidBadge}
          </div>
          {logo}
        </header>
        <div className="mt-[calc(1.6em*var(--sp))] flex flex-wrap gap-x-[3em] gap-y-[0.8em]">
          {metaList()}
          {customList}
        </div>
        <div className={cn("mt-[calc(2.2em*var(--sp))] grid gap-[2em] text-[0.92em]", shipTo ? "grid-cols-3" : "grid-cols-2")}>
          {business()}
          {client}
          {shipTo}
        </div>
      </>
    )
  }

  /* ----------------------------------- table ----------------------------------- */
  const table = ds.table
  const th = cn("pb-[0.5em] font-medium", table === "striped" && "py-[0.55em] first:ps-[0.7em] last:pe-[0.7em]", table === "boxed" && "px-[0.6em] py-[0.5em]")
  const td = cn("pt-[0.8em]", table === "striped" && "pb-[0.6em] first:ps-[0.7em] last:pe-[0.7em] pt-[0.6em]", table === "boxed" && "px-[0.6em] py-[0.55em]", table === "minimal" && "pb-[0.7em]")
  const headStyle: CSSProperties | undefined =
    table === "striped" ? { backgroundColor: accent, color: onAccent(accent) } : table === "boxed" ? { backgroundColor: tint } : table === "lines" ? { borderColor: "var(--strong-rule)" } : undefined

  const footnoteKey: LabelKey | null = quote ? (quote.kind === "quote" ? "quoteFootnote" : "proformaFootnote") : null
  const watermark = ds.watermark.kind === "none" ? "" : ds.watermark.kind === "custom" ? (ds.watermark.text ?? "").trim() : t(ds.watermark.kind === "draft" ? "wmDraft" : ds.watermark.kind === "paid" ? "wmPaid" : "wmCopy")

  return (
    <article
      dir={lang.dir}
      lang={lang.locale}
      className={cn("relative flex flex-col bg-(--paper) px-(--px) pt-(--pt) pb-[2em] leading-[1.5] text-(--ink) select-none", ds.density === "compact" && "leading-[1.4]")}
      style={
        {
          ...pages[black ? "black" : "white"],
          "--paper": paper,
          "--px": `${m.x}em`,
          "--pt": `${m.top}em`,
          "--sp": ds.density === "compact" ? 0.62 : 1,
          ...(!black && custom ? { "--strong-rule": accent } : {}),
          fontSize: `${TEXT_SIZE[ds.textSize] ?? TEXT_SIZE.m}cqw`,
          fontFamily: fontStack(ds.font, language),
          minHeight: fill ? `${page.ratio * 100}cqw` : undefined,
        } as unknown as CSSProperties
      }
    >
      {watermark && (
        <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
          <span className="rotate-[-28deg] text-[8em] font-black tracking-[0.08em] whitespace-nowrap uppercase opacity-[0.07]" style={{ color: accent }}>
            {watermark}
          </span>
        </div>
      )}

      {head}

      {/* amount line */}
      <p data-region="tax" className={cn("mt-[calc(2.2em*var(--sp))] text-[1.55em] font-bold tracking-[-0.01em]", numeric)} style={{ fontFamily: headingFamily, color: custom && ds.accentTitle ? accent : undefined }}>
        {headline}
      </p>

      {!receipt && !quote && invoice.status !== "paid" && ((invoice.payment.showUpiQr && show.qr) || invoice.payment.paymentLink) && (
        <div data-region="payment" className="mt-[0.9em] flex items-center gap-[1.4em]">
          {invoice.payment.showUpiQr && show.qr && invoice.payment.upiId && (
            <div className="flex items-center gap-[0.8em]">
              <QrTile qr={qr} />
              <span className="text-[0.85em] leading-tight">
                <span data-edit="label:scanToPay" className="block font-semibold">
                  {t("scanToPay")}
                </span>
                <span data-edit="payment.upiId" className="text-(--muted)">
                  {invoice.payment.upiId}
                </span>
              </span>
            </div>
          )}
          {invoice.payment.paymentLink && (
            <span data-edit="label:payOnline" className="text-[0.9em] font-medium text-(--link) underline underline-offset-[0.2em]">
              {t("payOnline")}
            </span>
          )}
        </div>
      )}

      {/* items */}
      <table data-region="items" className={cn("mt-[calc(2.4em*var(--sp))] w-full border-collapse text-[0.9em]", table === "boxed" && "border border-(--rule)", numeric)}>
        <thead>
          <tr className={cn("text-[0.85em]", table === "lines" && "border-b-[0.12em] border-(--strong-rule) text-(--muted)", table === "minimal" && "border-b border-(--rule) text-(--muted)")} style={headStyle}>
            <th className={cn(th, "text-start")}>
              <Lbl t={t} k="description" />
            </th>
            {cols.hsn && (
              <th className={cn(th, "w-[5.5em] text-start")}>
                <Lbl t={t} k="hsn" />
              </th>
            )}
            <th className={cn(th, "w-[4.5em] text-end")}>
              <Lbl t={t} k="qty" />
            </th>
            <th className={cn(th, "w-[6.5em] text-end")}>
              <Lbl t={t} k="unitPrice" />
            </th>
            {cols.discount && (
              <th className={cn(th, "w-[5em] text-end")}>
                <Lbl t={t} k="discountShort" />
              </th>
            )}
            {cols.tax && (
              <th className={cn(th, "w-[3.5em] text-end")}>
                <Lbl t={t} k="tax" />
              </th>
            )}
            <th className={cn(th, "w-[7em] text-end")}>
              <Lbl t={t} k="amount" />
            </th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, i) => {
            const line = totals.lines[i]
            const taxLabel = item.taxCategory === "exempt" ? t("exempt") : item.taxCategory === "nil" ? t("nil") : `${item.taxRate}%`
            return (
              <tr
                key={item.id}
                data-item={item.id}
                className={cn("align-top", (table === "minimal" || table === "boxed") && "border-b border-(--rule) last:border-b-0")}
                style={table === "striped" && i % 2 === 1 ? { backgroundColor: tint } : undefined}
              >
                <td className={cn(td, "pe-[1em]")}>
                  <span data-edit={`items.${item.id}.name`}>{item.name || "—"}</span>
                  {show.description && item.description && (
                    <span data-edit={`items.${item.id}.description`} className="block text-[0.88em] whitespace-pre-line text-(--muted)">
                      {item.description}
                    </span>
                  )}
                </td>
                {cols.hsn && (
                  <td className={cn(td, "text-(--muted)")}>
                    <span data-edit={`items.${item.id}.hsnSac`}>{item.hsnSac}</span>
                  </td>
                )}
                <td className={cn(td, "text-end")}>
                  <span data-edit={`items.${item.id}.qty`}>{item.qty}</span>
                  {cols.unit && item.unit && <span className="text-(--muted)"> {item.unit}</span>}
                </td>
                <td className={cn(td, "text-end")}>
                  <span data-edit={`items.${item.id}.rate`}>{money(item.rate)}</span>
                </td>
                {cols.discount && <td className={cn(td, "text-end")}>{line?.lineDiscount ? `−${money(line.lineDiscount)}` : "—"}</td>}
                {cols.tax && <td className={cn(td, "text-end")}>{taxLabel}</td>}
                <td className={cn(td, "text-end")}>{money(line?.base ?? 0)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {/* totals */}
      <div data-region="tax" className={cn("ms-auto mt-[calc(1.8em*var(--sp))] w-[58%] text-[0.9em]", numeric)}>
        <TotalRow label={<Lbl t={t} k="subtotal" />} value={money(totals.subtotal)} />
        {totals.invoiceDiscount > 0 && <TotalRow label={t("discount")} value={`−${money(totals.invoiceDiscount)}`} />}
        {totals.charges.map((c) => (
          <TotalRow key={c.id} label={c.label || t("charge")} value={money(c.amount)} />
        ))}
        {totals.showTotalExclTax && <TotalRow label={t("totalExclTax")} value={money(totals.taxableTotal + totals.chargesTotal)} />}
        {totals.taxRows.map((r) => (
          <TotalRow key={`${r.kind}-${r.rate}`} label={t("taxOn", { tax: r.kind, rate: r.rate, amount: money(r.taxable) })} value={money(r.amount)} />
        ))}
        {totals.mode === "export" && <TotalRow label={t("exportIgst")} value={money(0)} />}
        {totals.tcs > 0 && <TotalRow label={`TCS ${invoice.tcs?.rate}%`} value={money(totals.tcs)} />}
        {invoice.roundOff && totals.roundOff !== 0 && <TotalRow label={<Lbl t={t} k="roundOff" />} value={money(totals.roundOff, { sign: true })} />}
        <TotalRow label={<Lbl t={t} k="total" />} value={money(totals.total)} strong={totals.amountPaid === 0 || !!quote} />
        {totals.amountPaid > 0 && !quote && (
          <>
            <TotalRow label={<Lbl t={t} k="amountPaid" />} value={`−${money(totals.amountPaid)}`} />
            <TotalRow label={<Lbl t={t} k="balanceDue" />} value={money(totals.balanceDue)} strong accent={custom ? accent : undefined} />
          </>
        )}
        {totals.amountPaid === 0 && !receipt && !quote && invoice.status !== "paid" && <TotalRow label={<Lbl t={t} k="amountDue" />} value={money(totals.balanceDue)} strong accent={custom ? accent : undefined} />}
      </div>

      {invoice.showAmountInWords && show.amountInWords && invoice.currency === "INR" && language === "en" && (
        <p data-region="tax" className="mt-[1em] text-end text-[0.85em] text-(--muted)">
          {amountInWords(totals.total)}
        </p>
      )}

      {/* payment details */}
      {quote && invoice.payment.showUpiQr && show.qr && invoice.payment.upiId && (
        <div data-region="payment" className="mt-[calc(2em*var(--sp))] flex items-center gap-[0.8em]">
          <QrTile qr={qr} />
          <span className="text-[0.85em] leading-tight">
            <span className="block font-semibold">{t("upiForPayment")}</span>
            <span data-edit="payment.upiId" className="text-(--muted)">
              {invoice.payment.upiId}
            </span>
          </span>
        </div>
      )}
      {show.paymentDetails && (invoice.payment.showBank || invoice.payment.instructions) && (
        <section data-region="payment" className="mt-[calc(2em*var(--sp))] text-[0.9em]">
          <p data-edit="label:paymentDetails" className="font-semibold" style={{ color: custom ? accent : undefined }}>
            {t("paymentDetails")}
          </p>
          {invoice.payment.showBank && invoice.payment.bank && (
            <dl className="mt-[0.3em] grid w-fit grid-cols-[auto_auto] gap-x-[1.4em]">
              <Row k={t("accountHolder")} v={<span data-edit="payment.bank.holder">{invoice.payment.bank.holder}</span>} />
              <Row k={t("accountNumber")} v={<span data-edit="payment.bank.accountNumber">{invoice.payment.bank.accountNumber}</span>} />
              <Row k={t("ifsc")} v={<span data-edit="payment.bank.ifsc">{invoice.payment.bank.ifsc}</span>} />
              {invoice.payment.bank.bankName && <Row k={t("bank")} v={[invoice.payment.bank.bankName, invoice.payment.bank.branch].filter(Boolean).join(", ")} />}
            </dl>
          )}
          {invoice.payment.instructions && (
            <p data-edit="payment.instructions" className="mt-[0.4em] whitespace-pre-line text-(--muted)">
              {invoice.payment.instructions}
            </p>
          )}
        </section>
      )}

      {/* notes + terms */}
      <div data-region="notes" className="mt-[calc(2em*var(--sp))] space-y-[0.2em] text-[0.9em]">
        {show.reverseCharge && (!quote || invoice.reverseCharge) && (
          <p>
            {t("reverseChargeLine")}: {invoice.reverseCharge ? t("yes") : t("no")}
          </p>
        )}
        {show.notes && invoice.notes && (
          <p data-edit="notes" className="mt-[0.6em] whitespace-pre-line">
            {invoice.notes}
          </p>
        )}
        {show.terms && invoice.terms && (
          <div className="mt-[0.8em]">
            <p data-edit="label:termsConditions" className="font-semibold">
              {t("termsConditions")}
            </p>
            <p data-edit="terms" className="whitespace-pre-line text-(--muted)">
              {invoice.terms}
            </p>
          </div>
        )}
        {footnoteKey && <p className="mt-[0.8em] font-medium">{t(footnoteKey)}</p>}
      </div>

      {/* signature */}
      {sig?.show && show.signature && (
        <div data-region="signature" className="ms-auto mt-[calc(2em*var(--sp))] flex w-[45%] flex-col items-end text-end text-[0.9em]">
          <p>{t("forBusiness", { name: invoice.from.name })}</p>
          <div className="relative my-[0.4em] flex h-[4.5em] items-center justify-end gap-[0.6em]">
            {sig.stampUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- data URL, sized in em
              <img src={sig.stampUrl} alt="" className="h-[4.5em] w-auto opacity-90" />
            )}
            {sig.kind === "type" ? (
              <span className="text-[2.1em] leading-none" style={{ fontFamily: SIGNATURE_FONTS.find((f) => f.id === sig.font)?.cssVar ?? "cursive" }}>
                {sig.typedName}
              </span>
            ) : sig.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- data URL, sized in em
              <img src={sig.imageUrl} alt="Signature" className={cn("h-[4.5em] w-auto", black && "invert")} />
            ) : null}
          </div>
          {(sig.signatoryName || sig.designation) && <p>{[sig.signatoryName, sig.designation].filter(Boolean).join(", ")}</p>}
          <p data-edit="signature.label" className="text-(--muted)">
            {sig.label && sig.label !== "Authorised Signatory" ? sig.label : t("authorisedSignatory")}
          </p>
        </div>
      )}

      {/* page footer (PDFs draw their own, with real page numbers) */}
      {!print && show.footer && (
        <footer data-region="notes" className={cn("flex justify-between gap-[1em] border-t border-(--rule) pt-[1em] text-[0.78em] text-(--muted)", fill ? "mt-auto" : "mt-[3em]")}>
          <span data-edit="footer" className={numeric}>
            {invoice.footer || (quote ? footerText(invoice, totals) : `${invoice.number} · ${headline}`)}
          </span>
          {show.pageNumber && <span className="shrink-0">{t("page", { n: 1, total: 1 })}</span>}
        </footer>
      )}
      {!print && !show.footer && fill && <div className="mt-auto" />}
    </article>
  )
}

/** A label that follows the language and can be renamed in place. */
function Lbl({ t, k }: { t: Translate; k: LabelKey }) {
  return <span data-edit={`label:${k}`}>{t(k)}</span>
}

function Row({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="contents">
      <dt className="font-semibold">{k}</dt>
      <dd className={cn("font-medium", numeric)}>{v}</dd>
    </div>
  )
}

function AddressLines({ a, path }: { a: Address; path: string }) {
  const cityLine = [a.city, [stateLabel(a.stateCode).replace(/ \(\d+\)$/, ""), a.pin].filter(Boolean).join(" ")].filter(Boolean).join(", ")
  return (
    <>
      {a.line1 && <p data-edit={`${path}.line1`}>{a.line1}</p>}
      {a.line2 && <p data-edit={`${path}.line2`}>{a.line2}</p>}
      {cityLine && <p>{cityLine}</p>}
      {a.country && <p data-edit={`${path}.country`}>{a.country}</p>}
    </>
  )
}

function TotalRow({ label, value, strong, accent }: { label: ReactNode; value: string; strong?: boolean; accent?: string }) {
  return (
    <div className={cn("flex justify-between gap-[1em] border-t border-(--rule) py-[0.3em]", strong && "border-(--strong-rule) font-bold")} style={accent ? { color: accent } : undefined}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}

/** The QR always sits on a white tile so it stays scannable on a black page. */
function QrTile({ qr }: { qr: Qr }) {
  return (
    <svg viewBox={`-1.5 -1.5 ${qr.size + 3} ${qr.size + 3}`} shapeRendering="crispEdges" className="size-[4.6em] shrink-0 rounded-[0.2em] bg-white" role="img" aria-label="UPI payment QR code">
      <path d={qr.d} fill="#111" />
    </svg>
  )
}

function Logo({ invoice, black }: { invoice: Invoice; black: boolean }) {
  const logo = invoice.from.logo
  const size = { s: "h-[2.4em]", m: "h-[3.4em]", l: "h-[4.6em]" }[logo?.size ?? "m"]
  if (logo?.url) {
    return (
      <span className={cn("inline-flex shrink-0 items-center", black && logo.lightTile && "rounded-[0.3em] bg-white p-[0.4em]")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- data URL, sized in em */}
        <img src={logo.url} alt={`${invoice.from.name} logo`} className={cn("w-auto max-w-[12em] object-contain", size)} />
      </span>
    )
  }
  const initials =
    invoice.from.name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("") || "PB"
  return (
    <span className={cn("grid size-[2.4em] shrink-0 place-items-center rounded-[0.4em] text-[1.05em] font-bold tracking-[-0.03em]", black ? "bg-white text-[#0b0b0c]" : "bg-[#111318] text-white")}>
      {initials}
    </span>
  )
}
