"use client"

import * as React from "react"
import Link from "next/link"
import { cn } from "cn"

import { WizardActions, WizardDialog, WizardStep, WizardTop } from "@/components/app/wizard"
import { PlanPreview } from "@/components/onboarding/setup-previews"
import { useWorkspaceMe } from "@/lib/client/workspace-me"
import { inr, PLANS, priceOf, yearlyPerMonth, type PaidPlanId } from "@/lib/pricing"

import { CheckoutDialog } from "./checkout-dialog"
import { PRO_LINES } from "./content"

export type UpgradeFeature = "email" | "receipt-email" | "plan"

const COPY: Record<UpgradeFeature, { title: string; body: string }> = {
  email: {
    title: "Email invoices from PrettyBills",
    body: "Pro sends the invoice to your client with the PDF attached and a link to open it online. Downloading and sharing by link or WhatsApp stay free.",
  },
  "receipt-email": {
    title: "Email receipts as you record payments",
    body: "Pro emails a numbered receipt to your client the moment you record a payment. Receipts by link and WhatsApp stay free.",
  },
  plan: {
    title: "Choose a plan",
    body: "Everything for making and sharing invoices is free. Pro adds emailing from PrettyBills, so the invoice lands in your client's inbox.",
  },
}

const PRO_LIVE = PRO_LINES.filter((l) => !l.soon).map((l) => l.label)

/**
 * "This is a Pro feature", answered where it was asked: what Pro adds for the
 * thing you just tried, monthly or yearly, Free or Pro, then Razorpay
 * checkout in place. Nobody is sent away from their invoice to /pricing.
 */
export function UpgradeDialog({ open, onOpenChange, feature = "plan", onCheckout }: { open: boolean; onOpenChange: (open: boolean) => void; feature?: UpgradeFeature; onCheckout: (plan: PaidPlanId) => void }) {
  const me = useWorkspaceMe()
  const [billing, setBilling] = React.useState<PaidPlanId>("pro_yearly")
  const [choice, setChoice] = React.useState<"free" | "pro">("pro")
  const [lastOpen, setLastOpen] = React.useState(false)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) setChoice("pro")
  }
  const copy = COPY[feature]
  const price = inr(priceOf(billing))
  const yearly = billing === "pro_yearly"

  return (
    <WizardDialog
      open={open}
      onOpenChange={onOpenChange}
      previewKey={choice}
      preview={
        choice === "pro" ? (
          <PlanPreview title={me?.business?.name ?? me?.viewer.name ?? "Your workspace"} price={price} per={yearly ? "/ year" : "/ month"} lines={PRO_LIVE} pro />
        ) : (
          <PlanPreview title={me?.business?.name ?? me?.viewer.name ?? "Your workspace"} price="₹0" per="forever" lines={["Unlimited invoices and quotes", "Share by link and WhatsApp", "Payments, receipts and balances"]} pro={false} />
        )
      }
    >
      <WizardTop step={0} total={0} onClose={() => onOpenChange(false)} />
      <WizardStep stepKey={feature} title={copy.title} description={copy.body}>
        <div className="grid gap-4">
          <div role="radiogroup" aria-label="Billing period" className="inline-flex justify-self-start rounded-lg border bg-muted/50 p-0.5">
            {(["pro_monthly", "pro_yearly"] as const).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={billing === p} onClick={() => setBilling(p)} className={cn("h-7 rounded-md px-3 text-xs transition-colors", billing === p ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}>
                {p === "pro_yearly" ? `Yearly${PLANS.pro_yearly.savingsLabel ? ` · ${PLANS.pro_yearly.savingsLabel.toLowerCase()}` : ""}` : "Monthly"}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Plan" className="grid gap-2.5">
            <Option on={choice === "free"} onClick={() => setChoice("free")} title="Free" tag="Current plan" note="Make, download and share unlimited invoices" price="₹0" />
            <Option on={choice === "pro"} onClick={() => setChoice("pro")} title="Pro" tag="Popular" brand note="Email invoices and receipts, PDF attached, up to 1,000 a month" price={price} sub={yearly ? `≈ ₹${yearlyPerMonth()} / month` : "per month"} />
          </div>
          <p className="text-xs text-muted-foreground">
            Cancel any time; you keep Pro until the end of what you&apos;ve paid for.{" "}
            <Link href="/pricing" onClick={() => onOpenChange(false)} className="font-medium text-foreground underline-offset-2 hover:underline">
              Compare plans
            </Link>
          </p>
        </div>
      </WizardStep>
      <WizardActions
        primary={
          choice === "pro"
            ? { label: `Continue to payment · ${price}`, onClick: () => (onOpenChange(false), onCheckout(billing)) }
            : { label: "Stay on Free", onClick: () => onOpenChange(false) }
        }
      />
    </WizardDialog>
  )
}

function Option({ on, onClick, title, tag, brand, note, price, sub }: { on: boolean; onClick: () => void; title: string; tag?: string; brand?: boolean; note: string; price: string; sub?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={cn("flex items-start gap-3 rounded-xl border p-4 text-left transition-[border-color,background-color,box-shadow] outline-none focus-visible:ring-3 focus-visible:ring-ring/50", on ? "border-brand/60 bg-brand/[0.04] shadow-[0_0_0_1px_var(--color-brand)] dark:bg-brand/10" : "hover:border-foreground/20")}
    >
      <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", on && "border-brand bg-brand")}>{on && <span className="size-1.5 rounded-full bg-white" />}</span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="flex items-center gap-2 text-[13px] font-semibold">
          {title}
          {tag && <span className={cn("rounded px-1.5 py-px text-[10px] font-medium", brand ? "bg-brand/10 text-brand dark:text-[#6da2ff]" : "bg-muted text-muted-foreground")}>{tag}</span>}
        </span>
        <span className="text-xs text-muted-foreground">{note}</span>
      </span>
      <span className="grid shrink-0 justify-items-end">
        <span className="text-[13px] font-semibold tabular-nums">{price}</span>
        {sub && <span className="text-[11px] text-muted-foreground">{sub}</span>}
      </span>
    </button>
  )
}

/** Razorpay checkout for the signed-in person (the same dialog /pricing uses). */
export function CheckoutHost({ open, onOpenChange, plan }: { open: boolean; onOpenChange: (open: boolean) => void; plan: PaidPlanId }) {
  const me = useWorkspaceMe()
  return <CheckoutDialog open={open} onOpenChange={onOpenChange} initialPlan={plan} viewer={me ? { name: me.viewer.name, email: me.viewer.email } : null} />
}
