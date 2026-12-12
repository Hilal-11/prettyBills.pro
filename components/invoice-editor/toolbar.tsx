"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import {
  CheckIcon,
  ChevronDownIcon,
  CloudCheckIcon,
  CloudOffIcon,
  Columns2Icon,
  CopyIcon,
  DownloadIcon,
  EllipsisIcon,
  FileTextIcon,
  FilesIcon,
  LayoutTemplateIcon,
  LoaderIcon,
  MailIcon,
  Maximize2Icon,
  Minimize2Icon,
  PaletteIcon,
  PanelRightCloseIcon,
  PanelRightIcon,
  PanelRightOpenIcon,
  PrinterIcon,
  Redo2Icon,
  RotateCcwIcon,
  SaveIcon,
  SendIcon,
  Share2Icon,
  TriangleAlertIcon,
  Undo2Icon,
  WalletIcon,
  WifiOffIcon,
} from "lucide-react"
import { FaWhatsapp } from "react-icons/fa6"
import { cn } from "cn"

import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { duplicateAction } from "@/app/(app)/invoices/actions"
import { ProBadge, ProMark } from "@/components/app/premium"
import { InvoiceDocument } from "@/components/landing/invoice-document"
import { localDateToISO, relativeTime } from "@/lib/invoice/format"
import { ease } from "@/lib/motion"
import { emailInPlan } from "@/lib/pricing"
import { QuoteStatusBadge } from "@/components/quotes/quote-status"
import { quoteLabel } from "@/lib/billing/quotes"
import { invoicesChanged } from "@/lib/client/workspace"

import { downloadPdf, printPdf, shareLink, whatsappUrl } from "./actions"
import { useToast } from "./toast"
import type { EditorApi, QuoteState, View } from "./use-editor"

const ctl = "h-8 text-[13px]"

/** Quotes › Drafts / Sent / Accepted… (the list's tab for this status). */
function quoteCrumb(ed: EditorApi) {
  const kind = ed.mode === "proforma" ? "proforma" : "quote"
  const base = kind === "proforma" ? "/quotes?kind=proforma" : "/quotes"
  const join = (tab: string) => `${base}${base.includes("?") ? "&" : "?"}tab=${tab}`
  const d = ed.quote?.display ?? "draft"
  const tab = d === "draft" ? ["Drafts", "draft"] : d === "accepted" ? ["Accepted", "accepted"] : d === "declined" ? ["Declined", "declined"] : d === "converted" ? ["Converted", "converted"] : d === "void" ? ["Void", "void"] : d === "expired" ? ["Expired", "expired"] : ["Open", "open"]
  return { root: { label: kind === "proforma" ? "Proforma" : "Quotes", href: base }, tab: { label: tab[0], href: join(tab[1]) } }
}

function crumbFor(status: string) {
  if (status === "draft") return { label: "Drafts", href: "/invoices?view=draft" }
  if (status === "paid") return { label: "Paid", href: "/invoices?view=paid" }
  return { label: "Sent", href: "/invoices?view=sent" }
}

/** Number, status and save state. Floats over the canvas on wide screens; a plain bar on narrow ones. */
export function CanvasBar({ ed, floating = true }: { ed: EditorApi; floating?: boolean }) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2",
        floating ? "absolute top-3 left-3 z-10 h-10 max-w-[calc(100%-6rem)] rounded-xl border bg-background/90 pr-1.5 pl-2 shadow-sm backdrop-blur" : "h-12 shrink-0 border-b px-3"
      )}
    >
      <SidebarTrigger className="-ml-0.5 text-foreground/70" />
      <Separator orientation="vertical" className="h-4 data-vertical:self-center" />
      <Breadcrumb className="min-w-0">
        <BreadcrumbList className="flex-nowrap text-[13px]">
          {!ed.guest && ed.isQuote && (
            <>
              <BreadcrumbItem className="hidden 2xl:inline-flex">
                <BreadcrumbLink render={<Link href={quoteCrumb(ed).root.href} />}>{quoteCrumb(ed).root.label}</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden 2xl:inline-flex" />
            </>
          )}
          {!ed.guest && !ed.isQuote && (
            <>
              <BreadcrumbItem className="hidden 2xl:inline-flex">
                <BreadcrumbLink render={<Link href={crumbFor(ed.invoice.status).href} />}>{crumbFor(ed.invoice.status).label}</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden 2xl:inline-flex" />
            </>
          )}
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage className="truncate font-semibold tabular-nums">
              {ed.isQuote ? (ed.invoice.number ? quoteLabel(ed.invoice.number, ed.invoice.revision) : ed.mode === "proforma" ? "New proforma" : "New quote") : ed.invoice.number || "Untitled"}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {ed.isQuote ? <QuoteStatusBadge display={ed.quote?.display ?? "draft"} className="hidden sm:inline-flex" /> : <StatusPill ed={ed} />}
      {ed.guest ? <GuestIndicator ed={ed} /> : <SaveIndicator ed={ed} />}
      <div className="hidden items-center sm:flex">
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Undo (Ctrl+Z)" disabled={!ed.canUndo} onClick={ed.undo} className="text-foreground/75" />}>
            <Undo2Icon />
          </TooltipTrigger>
          <TooltipContent>Undo · Ctrl+Z</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Redo (Ctrl+Shift+Z)" disabled={!ed.canRedo} onClick={ed.redo} className="text-foreground/75" />}>
            <Redo2Icon />
          </TooltipTrigger>
          <TooltipContent>Redo · Ctrl+Shift+Z</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

/** Top-right of the canvas while the panel is hidden: PDF, send, and reopen the panel. */
export function CanvasActions({ ed, onSend }: { ed: EditorApi; onSend: () => void }) {
  if (ed.view !== "preview") return null
  return (
    <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
      <PdfButton ed={ed} />
      <Button className={cn(ctl, "px-3 shadow-sm")} onClick={onSend}>
        <SendIcon /> <span className="hidden md:inline">{sendWord(ed)}</span>
      </Button>
      <Tooltip>
        <TooltipTrigger render={<Button variant="outline" size="icon-sm" className="size-8 bg-background shadow-sm" aria-label="Show panel" onClick={() => ed.setView("both")} />}>
          <PanelRightOpenIcon />
        </TooltipTrigger>
        <TooltipContent>Show panel · Alt+3</TooltipContent>
      </Tooltip>
    </div>
  )
}

/**
 * The panel's header: the essential actions first (save, send, PDF, share),
 * everything else in the overflow menu, then panel controls.
 */
export function PanelHeader({ ed, wide, onSend, onSaveDraft }: { ed: EditorApi; wide: boolean; onSend: () => void; onSaveDraft: () => void }) {
  const locked = !emailInPlan(ed.plan)
  const canSend = !ed.isQuote || !ed.quote || ed.quote.status === "draft" || ed.quote.status === "sent"
  const sendLabel = ed.isQuote && ed.quote?.status === "sent" ? "Send again" : "Send"
  return (
    <div className="flex h-12 min-w-0 shrink-0 items-center gap-1.5 overflow-hidden border-b px-3">
      {!ed.locked && (
        <Button variant="outline" className={cn(ctl, "px-2.5")} onClick={onSaveDraft} aria-label="Save draft" title="Save draft · Ctrl+S">
          <SaveIcon className="@md/panel:hidden" />
          <span className="hidden @md/panel:inline">Save draft</span>
        </Button>
      )}
      <Button className={cn(ctl, "px-3")} onClick={onSend} disabled={!canSend} title={locked ? "Emailing is a Pro feature" : sendWord(ed)} aria-label={locked ? `${sendWord(ed)} (Pro)` : sendWord(ed)}>
        <SendIcon /> {sendLabel}
        {locked && <ProMark />}
      </Button>
      <PdfButton ed={ed} compact />
      <ShareMenu ed={ed} onEmail={onSend} locked={locked} compact />
      <MoreMenu ed={ed} wide={wide} />

      {wide && (
        <div className="ml-auto flex shrink-0 items-center">
          <Tooltip>
            <TooltipTrigger render={<Button variant="ghost" size="icon-sm" className="text-foreground/70" aria-label="Hide panel" onClick={() => ed.setView("preview")} />}>
              <PanelRightCloseIcon />
            </TooltipTrigger>
            <TooltipContent>Hide panel · Alt+2</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={<Button variant="ghost" size="icon-sm" className="text-foreground/70" aria-label={ed.view === "form" ? "Show the invoice beside the form" : "Expand the panel"} onClick={() => ed.setView(ed.view === "form" ? "both" : "form")} />}
            >
              {ed.view === "form" ? <Minimize2Icon /> : <Maximize2Icon />}
            </TooltipTrigger>
            <TooltipContent>{ed.view === "form" ? "Side by side · Alt+3" : "Expand panel · Alt+1"}</TooltipContent>
          </Tooltip>
        </div>
      )}
    </div>
  )
}

function MoreMenu({ ed, wide }: { ed: EditorApi; wide: boolean }) {
  const toast = useToast()
  const run = (kind: "print" | "colorless") =>
    void (kind === "print" ? printPdf(ed.invoice) : downloadPdf(ed.invoice, { colorless: true })).catch((e: Error) => toast({ title: "Couldn't create the PDF", description: e.message, tone: "error" }))
  const canRecord = !ed.guest && ["sent", "viewed", "partially_paid"].includes(ed.invoice.status) && ed.totals.balanceDue > 0
  const router = useRouter()
  const [duplicating, setDuplicating] = React.useState(false)
  // a saved invoice only: a new one has nothing on the server to copy yet
  const canDuplicate = !ed.guest && !ed.isQuote && ed.save.status !== "idle" && ed.save.status !== "guest"
  const duplicate = async () => {
    setDuplicating(true)
    // pending edits first, so the copy has them too
    const r = await ed
      .flush()
      .then(() => duplicateAction(ed.invoice.id))
      .catch(() => ({ ok: false as const, error: "You seem to be offline. Try again." }))
    setDuplicating(false)
    if (!r.ok) return toast({ title: "Couldn't duplicate", description: r.error, tone: "error" })
    invoicesChanged()
    router.push(`/invoices/${r.id}`)
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="size-8 text-foreground/75" aria-label="More actions" />}>
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        {canRecord && (
          <>
            <DropdownMenuItem onClick={() => ed.setRecordOpen(true)}>
              <WalletIcon /> Record payment
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onClick={() => run("print")}>
          <PrinterIcon /> Print
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => run("colorless")} disabled={ed.invoice.pageColor === "white"}>
          <FileTextIcon /> Download without colour
        </DropdownMenuItem>
        {canDuplicate && (
          <DropdownMenuItem onClick={() => void duplicate()} disabled={duplicating}>
            {duplicating ? <LoaderIcon className="animate-spin" /> : <FilesIcon />} Duplicate as new draft
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => ed.setPanelTab("design")}>
          <PaletteIcon /> Design & templates
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/templates" />}>
          <LayoutTemplateIcon /> Browse templates
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={ed.undo} disabled={!ed.canUndo}>
          <Undo2Icon /> Undo
          <DropdownMenuShortcut>Ctrl+Z</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={ed.redo} disabled={!ed.canRedo}>
          <Redo2Icon /> Redo
          <DropdownMenuShortcut>Ctrl+Y</DropdownMenuShortcut>
        </DropdownMenuItem>
        {wide && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>View</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={ed.view} onValueChange={(v) => ed.setView(v as View)}>
                {VIEWS.map((v) => (
                  <DropdownMenuRadioItem key={v.value} value={v.value} className="gap-2">
                    <v.icon className="size-3.5" /> {v.label}
                    <DropdownMenuShortcut>{v.key}</DropdownMenuShortcut>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const sendWord = (ed: EditorApi) => (ed.mode === "quote" ? "Send quote" : ed.mode === "proforma" ? "Send proforma" : "Send invoice")

/* ------------------------------ status ------------------------------ */

function StatusPill({ ed }: { ed: EditorApi }) {
  const [today, setToday] = React.useState<string | null>(null)
  // eslint-disable-next-line react-hooks/set-state-in-effect -- today is client-only (no Date during prerender)
  React.useEffect(() => setToday(localDateToISO(new Date())), [])
  let s: string = ed.invoice.status
  if ((s === "sent" || s === "viewed") && today && ed.invoice.dueDate < today && ed.totals.balanceDue > 0) s = "overdue"
  const style: Record<string, [string, string]> = {
    draft: ["Draft", "bg-brand"],
    sent: ["Sent", "bg-sky-500"],
    viewed: ["Viewed", "bg-violet-500"],
    partially_paid: ["Part paid", "bg-teal-500"],
    paid: ["Paid", "bg-emerald-500"],
    overdue: ["Overdue", "bg-red-500"],
    void: ["Void", "bg-zinc-500"],
  }
  const [label, dot] = style[s] ?? style.draft
  return (
    <span className="ml-1 hidden shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium text-foreground/85 sm:inline-flex">
      <span className={cn("size-1.5 rounded-full", dot)} />
      {label}
    </span>
  )
}

function SaveIndicator({ ed }: { ed: EditorApi }) {
  const { status, savedAt } = ed.save
  const [now, setNow] = React.useState(0)
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clock for the relative time tooltip
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(t)
  }, [savedAt])
  const content =
    status === "saving" ? (
      <>
        <LoaderIcon className="size-3 animate-spin" /> Saving…
      </>
    ) : status === "offline" ? (
      <>
        <WifiOffIcon className="size-3.5" /> Offline – changes kept locally
      </>
    ) : status === "error" ? (
      <>
        <TriangleAlertIcon className="size-3.5 text-destructive" /> Couldn&apos;t save
        <button type="button" onClick={ed.retrySave} className="ml-1 inline-flex items-center gap-0.5 font-semibold text-foreground underline-offset-2 hover:underline">
          <RotateCcwIcon className="size-3" /> Retry
        </button>
      </>
    ) : (
      <>
        <CloudCheckIcon className="size-3.5" /> Saved
      </>
    )
  return (
    <span className="hidden items-center gap-1 text-[11px] text-foreground/70 md:inline-flex" aria-live="polite" title={savedAt && now ? `Saved ${relativeTime(savedAt, now)}` : undefined}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={status} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18, ease }} className="inline-flex items-center gap-1 whitespace-nowrap">
          {content}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Guests: nothing is saved. One click explains why and offers a free account. */
function GuestIndicator({ ed }: { ed: EditorApi }) {
  return (
    <button
      type="button"
      onClick={() => ed.askAccount("save")}
      title="You're a guest, so this invoice isn't saved. Log in to keep it."
      className="group ml-0.5 hidden shrink-0 items-center gap-1.5 rounded-full border border-dashed border-foreground/20 py-0.5 pr-2 pl-1.5 text-[11px] whitespace-nowrap text-foreground/70 transition-colors hover:border-brand/50 hover:text-foreground md:inline-flex"
    >
      <CloudOffIcon className="size-3.5" />
      Not saved
      <span className="font-semibold text-brand group-hover:underline dark:text-[#6da2ff]">Log in</span>
    </button>
  )
}

/* ----------------------------- template ----------------------------- */

export function MiniThumb({ invoice, slug, className }: { invoice: EditorApi["invoice"]; slug: string; className?: string }) {
  return (
    <span className={cn("block shrink-0 overflow-hidden rounded-[3px] bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.12)]", className)} aria-hidden>
      <InvoiceDocument invoice={invoice} template={slug} fill decorative />
    </span>
  )
}

const VIEWS: { value: View; label: string; icon: typeof FileTextIcon; key: string }[] = [
  { value: "form", label: "Form", icon: PanelRightIcon, key: "Alt+1" },
  { value: "preview", label: "Preview", icon: FileTextIcon, key: "Alt+2" },
  { value: "both", label: "Both", icon: Columns2Icon, key: "Alt+3" },
]

/* ------------------------------ actions ----------------------------- */

function PdfButton({ ed, compact }: { ed: EditorApi; compact?: boolean }) {
  const toast = useToast()
  const [busy, setBusy] = React.useState(false)
  const run = async (kind: "download" | "print" | "colorless") => {
    setBusy(true)
    try {
      if (kind === "print") await printPdf(ed.invoice)
      else await downloadPdf(ed.invoice, { colorless: kind === "colorless" })
    } catch (error) {
      toast({ title: "Couldn't create the PDF", description: (error as Error).message, tone: "error", duration: 8000, action: { label: "Retry", onClick: () => void run(kind) } })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex">
      <Button variant="outline" className={cn(ctl, "rounded-r-none border-r-0 bg-background px-2.5")} disabled={busy} onClick={() => void run("download")} aria-label="Download PDF" title="Download PDF">
        {busy ? <LoaderIcon className="animate-spin" /> : <DownloadIcon />}
        <span className={cn(compact ? "hidden @xl/panel:inline" : "hidden sm:inline")}>PDF</span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon-sm" className="h-8 w-7 rounded-l-none bg-background" aria-label="More PDF options" disabled={busy} />}>
          <ChevronDownIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuItem onClick={() => void run("download")}>
            <DownloadIcon /> Download PDF
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void run("print")}>
            <PrinterIcon /> Print
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void run("colorless")} disabled={ed.invoice.pageColor === "white"}>
            <FileTextIcon /> Download without colour
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function ShareMenu({ ed, onEmail, locked, compact }: { ed: EditorApi; onEmail: () => void; locked: boolean; compact?: boolean }) {
  const toast = useToast()
  const [busy, setBusy] = React.useState(false)

  async function withLink<T>(fn: (url: string) => T, via: "link" | "whatsapp" = "link") {
    // links need the invoice stored online, which needs an account
    if (ed.guest) return ed.askAccount("share")
    setBusy(true)
    try {
      const res = await shareLink(ed.invoice, undefined, { quoteKey: ed.quoteKey, via })
      if (res.token !== ed.invoice.publicToken) ed.applyServer({ publicToken: res.token })
      // sharing a draft quote sends it
      if (ed.isQuote && res.quote) ed.setQuote({ ...(res.quote as Partial<QuoteState>), display: ed.quote?.display === "draft" || !ed.quote ? "sent" : ed.quote.display })
      return fn(res.url)
    } catch (error) {
      toast({ title: "Couldn't create the link", description: (error as Error).message, tone: "error" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className={cn(ctl, "px-2.5")} disabled={busy} aria-label="Share" title="Share" />}>
        {busy ? <LoaderIcon className="animate-spin" /> : <Share2Icon />}
        <span className={cn(compact ? "hidden @lg/panel:inline" : "hidden sm:inline")}>Share</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuItem
          onClick={() =>
            void withLink(async (url) => {
              await navigator.clipboard.writeText(url).catch(() => {})
              toast({ title: "Link copied", description: url, tone: "success" })
            })
          }
        >
          <CopyIcon /> Copy link
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            if (ed.guest) return ed.askAccount("share")
            const win = window.open("about:blank", "_blank")
            void withLink((url) => {
              const wa = whatsappUrl(ed.invoice, ed.totals, url)
              if (win) win.location.href = wa
              else window.open(wa, "_blank", "noopener")
            }, "whatsapp")
          }}
        >
          <FaWhatsapp className="text-emerald-600 dark:text-emerald-400" /> WhatsApp
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEmail}>
          <MailIcon /> Email
          {locked && <ProBadge className="ml-auto" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            void downloadPdf(ed.invoice).catch((e: Error) => toast({ title: "Couldn't create the PDF", description: e.message, tone: "error" }))
          }
        >
          <DownloadIcon /> Download PDF
        </DropdownMenuItem>
        {!ed.guest && <DropdownMenuSeparator />}
        {!ed.guest && (
        <DropdownMenuCheckboxItem
          checked={ed.invoice.linkActive}
          onCheckedChange={(v) => {
            ed.update((d) => void (d.linkActive = !!v))
            void shareLink({ ...ed.invoice, linkActive: !!v }, !!v)
              .then(() => toast({ title: v ? "Public link turned on" : "Public link turned off", tone: "success" }))
              .catch(() => toast({ title: "Couldn't update the link", tone: "error" }))
          }}
        >
          Link active
        </DropdownMenuCheckboxItem>
        )}
        {ed.invoice.publicToken && (
          <DropdownMenuItem render={<a href={`/${ed.isQuote ? "q" : "i"}/${ed.invoice.publicToken}`} target="_blank" rel="noopener" />}>
            <CheckIcon className="opacity-0" /> Open public page
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
