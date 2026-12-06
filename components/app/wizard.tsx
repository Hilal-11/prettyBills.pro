"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { ChevronLeftIcon, LoaderIcon, TriangleAlertIcon, XIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"

/**
 * The two-pane dialog behind workspace setup, the upgrade prompt and "New
 * invoice": a live preview on the left (hidden on phones) and the step on
 * the right, with progress, back and close at the top and the actions pinned
 * to the bottom. Steps and previews cross-fade as they change.
 */
export function WizardDialog({
  open,
  onOpenChange,
  preview,
  previewKey,
  children,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  preview: React.ReactNode
  /** changes when the preview should cross-fade (usually the step) */
  previewKey?: React.Key
  children: React.ReactNode
  className?: string
}) {
  const reduce = useReducedMotion()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn("flex h-[min(640px,calc(100svh-2rem))] max-w-[calc(100%-1.5rem)] gap-0 overflow-hidden p-0 sm:max-w-[min(980px,calc(100%-3rem))]", className)}
      >
        <div aria-hidden className="relative hidden w-[46%] shrink-0 overflow-hidden border-r bg-muted/40 md:block dark:bg-muted/20">
          <div className="pointer-events-none absolute -top-24 -left-24 size-80 rounded-full bg-brand/10 blur-3xl dark:bg-brand/15" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px] opacity-80 [mask-image:radial-gradient(75%_70%_at_50%_50%,black,transparent)]" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={previewKey}
              initial={reduce ? false : { opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? undefined : { opacity: 0, y: -6, scale: 0.985 }}
              transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
              className="relative grid h-full place-items-center p-8 lg:p-10"
            >
              {preview}
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </DialogContent>
    </Dialog>
  )
}

/** Progress segments, "2/5", back and close. `total` 0 hides the progress. */
export function WizardTop({ step, total, onBack, onClose, closeLabel = "Close" }: { step: number; total: number; onBack?: () => void; onClose: () => void; closeLabel?: string }) {
  return (
    <div className="flex h-14 shrink-0 items-center gap-3 px-5 sm:px-6">
      {onBack ? (
        <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back" className="-ml-2 text-muted-foreground">
          <ChevronLeftIcon />
        </Button>
      ) : (
        total > 0 && <span className="w-5" />
      )}
      {total > 0 && (
        <>
          <div className="flex flex-1 gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1} aria-label={`Step ${step + 1} of ${total}`}>
            {Array.from({ length: total }).map((_, i) => (
              <span key={i} className="relative h-1 flex-1 overflow-hidden rounded-full bg-muted">
                <motion.span className="absolute inset-0 origin-left rounded-full bg-brand" initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }} />
              </span>
            ))}
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {step + 1}/{total}
          </span>
        </>
      )}
      <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label={closeLabel} className="-mr-2 ml-auto text-muted-foreground">
        <XIcon />
      </Button>
    </div>
  )
}

/** The step: title, a line under it, then the fields (scrolls if it must). */
export function WizardStep({ stepKey, title, description, children }: { stepKey: React.Key; title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={stepKey}
        initial={reduce ? false : { opacity: 0, x: 10 }}
        animate={{ opacity: 1, x: 0 }}
        exit={reduce ? undefined : { opacity: 0, x: -10 }}
        transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
        className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-6 sm:px-10 sm:pt-8"
      >
        <DialogTitle className="text-[19px] font-semibold tracking-[-0.01em]">{title}</DialogTitle>
        {description && <DialogDescription className="mt-1 text-[13px] leading-relaxed">{description}</DialogDescription>}
        <div className="mt-6">{children}</div>
      </motion.div>
    </AnimatePresence>
  )
}

/** The main action (full width), an optional quiet one under it, and any error above. */
export function WizardActions({
  primary,
  secondary,
  error,
}: {
  primary: { label: React.ReactNode; onClick: () => void; disabled?: boolean; busy?: boolean }
  secondary?: { label: React.ReactNode; onClick: () => void; disabled?: boolean }
  error?: string | null
}) {
  return (
    <div className="grid shrink-0 gap-2 px-5 pb-5 sm:px-10 sm:pb-7">
      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2 text-[13px] text-destructive">
          <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" /> {error}
        </p>
      )}
      <Button className="h-10 rounded-lg text-[13px] font-semibold" onClick={primary.onClick} disabled={primary.disabled || primary.busy}>
        {primary.busy && <LoaderIcon className="animate-spin" />}
        {primary.label}
      </Button>
      {secondary && (
        <Button variant="ghost" className="h-9 text-[13px] text-muted-foreground hover:text-foreground" onClick={secondary.onClick} disabled={secondary.disabled}>
          {secondary.label}
        </Button>
      )}
    </div>
  )
}

/** A pill you can switch on and off (multi-select) or pick (single). */
export function ChoiceChip({ on, onClick, children, dot }: { on: boolean; onClick: () => void; children: React.ReactNode; dot?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-[color,background-color,border-color,scale] outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]",
        on ? "border-brand/50 bg-brand/8 text-foreground dark:bg-brand/15" : "text-muted-foreground hover:border-foreground/20 hover:text-foreground"
      )}
    >
      {dot && <span aria-hidden className="size-2.5 rounded-full" style={{ background: dot }} />}
      {children}
    </button>
  )
}

/** Field label + control + hint/error, the same everywhere in these dialogs. */
export function Field({ label, htmlFor, hint, error, optional, children }: { label: string; htmlFor?: string; hint?: React.ReactNode; error?: string | null; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-medium">
        {label}
        {optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
      </label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
