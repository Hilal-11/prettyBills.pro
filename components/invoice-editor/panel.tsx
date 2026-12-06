"use client"

import * as React from "react"
import { motion } from "motion/react"
import { ChevronUpIcon, InfoIcon, PaletteIcon, PencilLineIcon } from "lucide-react"
import { cn } from "cn"

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatMoney } from "@/lib/invoice/totals"
import { spring, stagger, rise } from "@/lib/motion"

import { CreatedFrom, QuoteBanner, QuoteDetailsSection } from "@/components/quotes/editor-parts"

import { DesignPanel } from "./design-panel"
import { PaymentsCard } from "./payments-card"
import { BusinessSection } from "./sections/business"
import { ClientSection } from "./sections/client"
import { DetailsSection } from "./sections/details"
import { ItemsSection } from "./sections/items"
import { MoreSection } from "./sections/more"
import { NotesSection } from "./sections/notes"
import { PaymentSection } from "./sections/payment"
import { SignatureSection } from "./sections/signature"
import { TaxSection } from "./sections/tax"
import { PanelHeader } from "./toolbar"
import type { EditorApi, PanelTab } from "./use-editor"

/**
 * The edit panel: actions on top, then Content (what the invoice says) and
 * Design (how it looks), and the totals at the bottom. `desktop` shows the
 * panel controls; `expanded` is the form-only view.
 */
export function EditPanel({ ed, onSend, onSaveDraft, desktop = false, expanded = false }: { ed: EditorApi; onSend: () => void; onSaveDraft: () => void; desktop?: boolean; expanded?: boolean }) {
  const design = ed.panelTab === "design"
  return (
    <div className="@container/panel flex h-full min-h-0 min-w-0 flex-col bg-background">
      <PanelHeader ed={ed} wide={desktop} onSend={onSend} onSaveDraft={onSaveDraft} />
      <PanelTabs value={ed.panelTab} onChange={ed.setPanelTab} />
      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]">
        <div className={cn("mx-auto px-4 pt-1 pb-6", expanded ? "max-w-[760px]" : "")}>
          {design ? (
            <div className="mt-3">
              <DesignPanel ed={ed} />
            </div>
          ) : (
          <>
          {ed.isQuote ? <QuoteBanner ed={ed} /> : ed.invoice.source ? <CreatedFrom source={ed.invoice.source} /> : null}

          {!ed.isQuote && ed.invoice.sentAt && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-brand/30 bg-brand/10 px-3 py-2 text-xs text-brand-deep dark:text-[#8fb5ff]">
              <InfoIcon className="mt-px size-3.5 shrink-0" />
              <span>
                This invoice was sent. Changes will create a revised version
                {ed.invoice.revision > 1 ? ` (revision ${ed.invoice.revision})` : ""}.
              </span>
            </div>
          )}

          {ed.invoice.payment.amountPaid > 0 && ed.totals.total < ed.invoice.payment.amountPaid && (
            <div role="alert" className="mt-3 rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs text-destructive">
              Total can&apos;t be less than the {formatMoney(ed.invoice.payment.amountPaid)} already received. Changes aren&apos;t saved until it is, or delete a payment first.
            </div>
          )}

          {!ed.isQuote && <PaymentsCard ed={ed} />}

          {/* a sent or answered quote is read-only until it's revised */}
          <motion.div initial="hidden" animate="show" variants={stagger} inert={ed.locked} aria-disabled={ed.locked || undefined} className={cn("mt-3 space-y-2.5 transition-opacity", ed.locked && "opacity-60 select-none")}>
            {[BusinessSection, ClientSection, ed.isQuote ? QuoteDetailsSection : DetailsSection, ItemsSection, TaxSection, PaymentSection, NotesSection, SignatureSection, MoreSection].map((S, i) => (
              <motion.div key={i} variants={rise}>
                <S ed={ed} />
              </motion.div>
            ))}
          </motion.div>
          </>
          )}
        </div>
      </div>

      <StickyFooter ed={ed} />
    </div>
  )
}

function PanelTabs({ value, onChange }: { value: PanelTab; onChange: (v: PanelTab) => void }) {
  const tabs: { value: PanelTab; label: string; icon: typeof PaletteIcon }[] = [
    { value: "design", label: "Design", icon: PaletteIcon },
    { value: "content", label: "Content", icon: PencilLineIcon },
  ]
  return (
    <div role="tablist" aria-label="Panel" className="flex shrink-0 gap-1 border-b px-3 py-2">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "relative isolate flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            value === t.value ? "text-foreground" : "text-foreground/60 hover:bg-muted/60 hover:text-foreground"
          )}
        >
          {value === t.value && <motion.span layoutId="panel-tab" transition={spring} className="absolute inset-0 -z-10 rounded-lg border bg-muted shadow-xs" />}
          <t.icon className="size-3.5" /> {t.label}
        </button>
      ))}
    </div>
  )
}

function StickyFooter({ ed }: { ed: EditorApi }) {
  const t = ed.totals
  return (
    <div className="flex shrink-0 items-center gap-3 border-t bg-background/95 px-4 py-2.5 backdrop-blur">
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="group flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1 text-left text-[13px] tabular-nums transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
            />
          }
        >
          <span className="min-w-0 truncate text-foreground/75">
            Subtotal {formatMoney(t.subtotal)} · Tax {formatMoney(t.taxTotal)} · <span className="font-semibold text-foreground">Total {formatMoney(t.total, { whole: true })}</span>
          </span>
          <ChevronUpIcon className="size-3.5 shrink-0 text-foreground/50 transition-transform group-data-popup-open:rotate-180" />
        </PopoverTrigger>
        <PopoverContent side="top" align="start" className="w-80 text-[13px] tabular-nums">
          <dl className="space-y-1">
            <Line k="Subtotal" v={formatMoney(t.subtotal)} />
            {t.invoiceDiscount > 0 && <Line k="Discount" v={`−${formatMoney(t.invoiceDiscount)}`} />}
            {t.charges.map((c) => (
              <Line key={c.id} k={c.label || "Charge"} v={formatMoney(c.amount)} />
            ))}
            {t.taxRows.map((r) => (
              <Line key={`${r.kind}${r.rate}`} k={`${r.kind} ${r.rate}% on ${formatMoney(r.taxable)}`} v={formatMoney(r.amount)} />
            ))}
            {t.tcs > 0 && <Line k="TCS" v={formatMoney(t.tcs)} />}
            {t.roundOff !== 0 && <Line k="Round off" v={formatMoney(t.roundOff, { sign: true })} />}
            <Line k="Total" v={formatMoney(t.total)} strong />
            {t.amountPaid > 0 && (
              <>
                <Line k="Amount paid" v={`−${formatMoney(t.amountPaid)}`} />
                <Line k="Balance due" v={formatMoney(t.balanceDue)} strong />
              </>
            )}
          </dl>
        </PopoverContent>
      </Popover>
    </div>
  )
}

function Line({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong ? "border-t pt-1 font-semibold" : "text-foreground/80")}>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  )
}
