"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { produce } from "immer"

import { idb } from "@/lib/client/idb"
import { KEYS, readLocal, writeLocal } from "@/lib/client/local"
import { clearGuestWork, peekGuestWork, registerGuestWork } from "@/lib/client/handoff"
import { claimLocalData } from "@/lib/client/owner"
import { LIMITS } from "@/lib/invoice/config"
import { EMPTY_SETTINGS, type PaymentResult, type PlanSummary, type WorkspaceSettings } from "@/lib/data/types"
import { formatINR } from "@/lib/billing/money"
import { dataChanged } from "@/lib/client/sync"
import { fetchWorkspace, importLocalData, invoicesChanged, onPlanChanged, onSettingsChanged, saveClientRemote, saveItemRemote, saveSettingsRemote } from "@/lib/client/workspace"
import { createBlankInvoice, createInvoice, partyFromClient, SEED_BUSINESS, SEED_CATALOG, SEED_CLIENTS, type CatalogItem, type Client } from "@/lib/invoice/defaults"
import { localDateToISO, nextInvoiceNumber, uid } from "@/lib/invoice/format"
import { computeInvoiceTotals } from "@/lib/invoice/totals"
import type { Invoice, QuoteKind, QuoteTitle } from "@/lib/invoice/types"
import { defaultMeta } from "@/lib/billing/quotes"
import type { QuoteResult, QuoteSummary } from "@/lib/server/db/quotes"
import { validateInvoice, type SectionId } from "@/lib/invoice/validate"
import { createClient } from "@/lib/supabase/client"

export type View = "form" | "preview" | "both"
/** The edit panel's tabs: what the invoice says, and how it looks. */
export type PanelTab = "content" | "design"
export type SaveStatus = "idle" | "saving" | "saved" | "offline" | "error" | "guest"
/** Why a guest is being asked to log in; changes the prompt's wording. */
export type AccountReason = "save" | "send" | "share" | "default"

type History = { past: Invoice[]; present: Invoice; future: Invoice[]; lastKey?: string; lastAt: number }

// Deterministic placeholder for the first render (no Date/random during prerender).
const PLACEHOLDER = createInvoice({ id: "placeholder", today: "2026-11-01", counter: 15 })

/**
 * What to open: an existing invoice, or a new one (optionally with a template
 * or client picked). With `kind` (new) or `quoteId` (saved), the same editor
 * works on a quote or proforma invoice instead.
 */
export type EditorOptions = {
  invoiceId?: string
  templateId?: string
  clientId?: string
  kind?: QuoteKind
  quoteId?: string
  quoteDefaults?: { title: Exclude<QuoteTitle, "Proforma Invoice">; validityDays: number }
}

/** A quote's server state (status, revision, response…) beside its document. */
export type QuoteState = Pick<
  QuoteSummary,
  "id" | "kind" | "number" | "revision" | "status" | "display" | "sentAt" | "viewedAt" | "respondedAt" | "responseAction" | "responseBy" | "responseName" | "responseComment" | "publicToken" | "linkActive" | "convertedToType" | "convertedToId" | "convertedPaise" | "validUntil"
>

/** Settings defaults applied to a fresh invoice. */
function applyDefaults(inv: Invoice, settings: WorkspaceSettings): Invoice {
  return {
    ...inv,
    payment: settings.payment ? { ...inv.payment, ...settings.payment, amountPaid: 0 } : inv.payment,
    terms: settings.terms ?? inv.terms,
    signature: settings.signature ?? inv.signature,
  }
}

function withClient(inv: Invoice, client: Client | undefined): Invoice {
  if (!client) return inv
  return { ...inv, clientId: client.id, billTo: partyFromClient(client), placeOfSupply: client.address.stateCode || inv.placeOfSupply }
}

export function useEditor(opts: EditorOptions = {}) {
  const router = useRouter()
  // read once: the boot decides what to open; later URL changes don't reload the editor
  const [boot] = React.useState(opts)
  /** Working on a quote or proforma (stored in the quotes table) rather than an invoice. */
  const isQuote = !!(boot.kind || boot.quoteId)
  const [quote, setQuoteState] = React.useState<QuoteState | null>(null)
  const quoteRef = React.useRef<QuoteState | null>(null)
  /** The first save's idempotency key: a retried create returns the same quote. */
  const [quoteKey] = React.useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`))
  const [ready, setReady] = React.useState(false)
  const [hist, setHist] = React.useState<History>({ past: [], present: PLACEHOLDER, future: [], lastAt: 0 })
  const invoice = hist.present

  const [save, setSave] = React.useState<{ status: SaveStatus; savedAt?: number; error?: string }>({ status: "idle" })
  const [serverDirty, setServerDirty] = React.useState(false)
  const [takenNumbers, setTakenNumbers] = React.useState<string[]>([])
  const [clients, setClients] = React.useState<Client[]>(SEED_CLIENTS)
  const [catalog, setCatalog] = React.useState<CatalogItem[]>(SEED_CATALOG)
  const [confirmAccount, setConfirmAccount] = React.useState<string | undefined>(undefined)
  const [touched, setTouched] = React.useState<Set<string>>(new Set())
  const [showAllErrors, setShowAllErrors] = React.useState(false)
  const [open, setOpen] = React.useState<Set<SectionId>>(new Set(["items"]))
  const [highlight, setHighlightState] = React.useState<SectionId | null>(null)
  const [view, setViewState] = React.useState<View>("both")
  const [panelTab, setPanelTab] = React.useState<PanelTab>("design")
  const [revisionBumped, setRevisionBumped] = React.useState(false)
  // Guests (signed out) get the full editor, kept in memory only: nothing is
  // written to this browser or the server.
  const [guest, setGuest] = React.useState(false)
  const guestRef = React.useRef(false)
  const [adopted, setAdopted] = React.useState(false)
  const [restored, setRestored] = React.useState(false)
  const [accountPrompt, setAccountPrompt] = React.useState<AccountReason | null>(null)
  /** Signed-in defaults: business, payment, terms and signature. */
  const [defaults, setDefaults] = React.useState<WorkspaceSettings>(EMPTY_SETTINGS)
  /** Signed-in: the plan and this month's email use (emailing is Pro). Guests: null. */
  const [plan, setPlan] = React.useState<PlanSummary | null>(null)
  /** The invoice in the URL doesn't exist (or isn't yours). */
  const [notFound, setNotFound] = React.useState(false)
  /** Not saved yet: the URL moves from /create to /invoices/<id> (or /quotes/<id>/edit) on the first save. */
  const isNew = React.useRef(!opts.invoiceId && !opts.quoteId)
  const homeOf = React.useCallback((id: string) => (isQuote ? `/quotes/${id}/edit` : `/invoices/${id}`), [isQuote])
  /** Loaded with edits the server hasn't seen (a guest's work, or an offline draft): save once ready. */
  const bootDirty = React.useRef(false)
  const sectionRefs = React.useRef(new Map<SectionId, HTMLElement>())
  const highlightTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  /* ------------------------------ load ------------------------------ */
  React.useEffect(() => {
    let cancelled = false
    ;(async () => {
      const { invoiceId, templateId, clientId, kind, quoteId, quoteDefaults } = boot
      const { data: auth } = await createClient().auth.getSession()
      // work a guest brought along when they chose to log in (or came back from the login page)
      const handoff = invoiceId || kind || quoteId ? null : peekGuestWork()
      const today = localDateToISO(new Date())
      const savedView = readLocal<View>(KEYS.view, "both")

      if (!auth.session && (kind || quoteId)) {
        // quotes are saved documents: they need an account
        router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
        return
      }
      if (!auth.session) {
        if (cancelled) return
        // cleared only by a run that uses it (dev StrictMode runs this effect twice)
        if (handoff) clearGuestWork()
        guestRef.current = true
        setGuest(true)
        const sample = createInvoice({ id: uid("inv"), today, counter: 1, business: SEED_BUSINESS })
        setHist({ past: [], present: handoff?.invoice ?? { ...sample, templateId: templateId || sample.templateId }, future: [], lastAt: 0 })
        if (handoff) {
          setClients(handoff.clients.length ? handoff.clients : SEED_CLIENTS)
          setCatalog(handoff.catalog.length ? handoff.catalog : SEED_CATALOG)
          setRestored(true)
        }
        setViewState(savedView)
        setSave({ status: "guest" })
        setReady(true)
        return
      }

      // unsynced drafts in this browser belong to the signed-in account; another account's are cleared first
      await claimLocalData(auth.session!.user.id)
      const fetched = await fetchWorkspace()
      const ws = fetched ? await importLocalData(fetched) : null
      const settings = ws?.settings ?? EMPTY_SETTINGS
      const numbers = ws?.numbers ?? []
      const number = nextInvoiceNumber(numbers.map((x) => x.number), today)
      const fresh = (id: string) => ({ ...applyDefaults(createBlankInvoice({ id, today, counter: 1, business: settings.business ?? undefined }), settings), number })

      let loaded: Invoice | null = null
      let dirty = false
      if (quoteId) {
        const res = await fetch(`/api/quotes/${encodeURIComponent(quoteId)}`).catch(() => null)
        const body = res?.ok ? ((await res.json()) as { invoice: Invoice; quote: QuoteState }) : null
        if (!body) {
          if (cancelled) return
          setNotFound(true)
          setReady(true)
          return
        }
        // offline edits only count while it's still a draft
        const pending = body.quote.status === "draft" ? await idb.get<Invoice>(`invoice:${quoteId}`) : null
        if (pending && pending.id === quoteId) {
          loaded = { ...pending, number: body.invoice.number, revision: body.invoice.revision, publicToken: body.invoice.publicToken, sentAt: body.invoice.sentAt, linkActive: body.invoice.linkActive }
          dirty = true
        } else loaded = body.invoice
        quoteRef.current = body.quote
        setQuoteState(body.quote)
      } else if (kind) {
        const blank = createBlankInvoice({ id: uid(kind === "quote" ? "qt" : "pi"), today, counter: 1, business: settings.business ?? undefined })
        loaded = withClient(
          { ...applyDefaults(blank, settings), number: "", templateId: templateId || blank.templateId, quote: defaultMeta(kind, { title: quoteDefaults?.title, issueDate: today, validityDays: quoteDefaults?.validityDays }) },
          ws?.clients.find((c) => c.id === clientId)
        )
      } else if (handoff) {
        const work = handoff.invoice
        // a guest numbers from 001; don't collide with numbers this account already used
        loaded = numbers.some((x) => x.number === work.number && x.id !== work.id) ? { ...work, number: fresh(work.id).number } : work
        dirty = true
      } else if (invoiceId) {
        // edits that never reached the server (offline, closed tab) win over the server copy
        const pending = await idb.get<Invoice>(`invoice:${invoiceId}`)
        const res = await fetch(`/api/invoices/${encodeURIComponent(invoiceId)}`).catch(() => null)
        const server = res?.ok ? ((await res.json()) as { invoice: Invoice }).invoice : null
        if (pending) {
          loaded = server ? { ...pending, status: server.status, publicToken: server.publicToken, sentAt: server.sentAt, linkActive: server.linkActive } : pending
          dirty = true
        } else loaded = server
        // a draft made from a quote has no number yet: it takes the next one in the invoice series
        if (loaded && loaded.status === "draft" && !loaded.number.trim()) {
          loaded = { ...loaded, number }
          dirty = true
        }
        if (!loaded) {
          if (cancelled) return
          setNotFound(true)
          setReady(true)
          return
        }
      } else {
        const blank = fresh(uid("inv"))
        loaded = withClient({ ...blank, templateId: templateId || blank.templateId }, ws?.clients.find((c) => c.id === clientId))
      }
      if (cancelled) return
      if (handoff) clearGuestWork()
      const opened = loaded
      bootDirty.current = dirty
      setHist({ past: [], present: opened, future: [], lastAt: 0 })
      setTakenNumbers(numbers.filter((x) => x.id !== opened.id).map((x) => x.number))
      setClients(ws?.clients ?? [])
      setCatalog(ws?.items ?? [])
      setDefaults(settings)
      setPlan(ws?.plan ?? null)
      setViewState(savedView)
      setSave(dirty ? { status: "saving" } : isNew.current ? { status: "idle" } : { status: "saved", savedAt: Date.now() })
      setServerDirty(dirty)
      setAdopted(!!handoff)
      setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [boot, router])

  /* ----------------------------- editing ---------------------------- */
  const update = React.useCallback(
    (recipe: (draft: Invoice) => void, key?: string) => {
      setHist((h) => {
        const next = produce(h.present, recipe)
        if (next === h.present) return h
        const now = Date.now()
        const coalesce = key && key === h.lastKey && now - h.lastAt < 1200
        return {
          past: coalesce ? h.past : [...h.past, h.present].slice(-LIMITS.historySteps),
          present: next,
          future: [],
          lastKey: key,
          lastAt: now,
        }
      })
    },
    []
  )

  const undo = React.useCallback(() => {
    setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], lastAt: 0 } : h))
  }, [])
  const redo = React.useCallback(() => {
    setHist((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), lastAt: 0 } : h))
  }, [])

  // Editing a sent invoice creates a revised version (once per session).
  React.useEffect(() => {
    if (isQuote || !ready || !invoice.sentAt || revisionBumped || hist.past.length === 0) return
    setRevisionBumped(true)
    update((d) => {
      d.revision = (d.revision ?? 1) + 1
    })
  }, [isQuote, ready, invoice.sentAt, revisionBumped, hist.past.length, update])

  /* ---------------------------- autosave ---------------------------- */
  const latest = React.useRef(invoice)
  React.useEffect(() => {
    latest.current = invoice
  }, [invoice])

  const saveNow = React.useCallback(async (inv: Invoice) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSave((s) => ({ ...s, status: "offline" }))
      return
    }
    setSave((s) => ({ ...s, status: "saving" }))
    if (isQuote) {
      try {
        const res = await fetch(`/api/quotes/${inv.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ invoice: inv, kind: inv.quote?.kind ?? "quote", key: quoteKey }) })
        if (res.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(homeOf(inv.id))}`)
          return
        }
        const body = (await res.json().catch(() => ({}))) as { error?: string; quote?: QuoteResult }
        if (!res.ok || !body.quote) throw Object.assign(new Error(body.error ?? `Error ${res.status}`), { http: true })
        const q = body.quote
        setSave({ status: "saved", savedAt: Date.now() })
        dataChanged("quote")
        setServerDirty(false)
        if (latest.current === inv) void idb.del(`invoice:${inv.id}`)
        // the number comes from the QT / PI series on the first save
        if (q.number !== inv.number || q.revision !== inv.revision) setHist((h) => ({ ...h, present: { ...h.present, number: q.number, revision: q.revision } }))
        setQuoteState((prev) => {
          const next = { ...(prev ?? ({} as QuoteState)), ...q, validUntil: inv.quote?.validUntil ?? null, display: prev?.display ?? "draft" } as QuoteState
          quoteRef.current = next
          return next
        })
        if (isNew.current) {
          isNew.current = false
          window.history.replaceState(null, "", homeOf(inv.id))
        }
      } catch (error) {
        const http = (error as { http?: boolean }).http
        setSave((s) => ({ ...s, status: http ? "error" : "offline", error: (error as Error).message }))
      }
      return
    }
    try {
      const res = await fetch(`/api/invoices/${inv.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ invoice: inv }) })
      if (res.status === 401) {
        // session ended: the draft is already in IndexedDB, so log in and pick up where you left off
        router.replace(`/login?next=${encodeURIComponent(`/invoices/${inv.id}`)}`)
        return
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string; status?: Invoice["status"]; amountPaid?: number }
      if (!res.ok) throw Object.assign(new Error(body.error ?? `Error ${res.status}`), { http: true })
      setSave({ status: "saved", savedAt: Date.now() })
      setServerDirty(false)
      // totals and status feed the dashboard and lists: drop their cached copies
      dataChanged("invoice")
      // the server is up to date: drop the offline copy, unless there are newer edits
      if (latest.current === inv) void idb.del(`invoice:${inv.id}`)
      // paid / part paid and the amount received come from recorded payments, on the server
      const stored = body.status
      const received = typeof body.amountPaid === "number" ? body.amountPaid : undefined
      if ((stored && stored !== inv.status) || (received !== undefined && received !== inv.payment.amountPaid))
        setHist((h) => ({ ...h, present: { ...h.present, ...(stored ? { status: stored } : {}), ...(received !== undefined ? { payment: { ...h.present.payment, amountPaid: received } } : {}) } }))
      if (isNew.current) {
        // saved for the first time: give it its own address, so a reload opens it again
        isNew.current = false
        window.history.replaceState(null, "", `/invoices/${inv.id}`)
        invoicesChanged()
      } else if (stored && stored !== inv.status) invoicesChanged()
    } catch (error) {
      const http = (error as { http?: boolean }).http
      setSave((s) => ({ ...s, status: http ? "error" : "offline", error: (error as Error).message }))
    }
  }, [router, isQuote, quoteKey, homeOf])

  // a guest's invoice that just arrived, or offline edits: save them right away
  React.useEffect(() => {
    if (!ready || !bootDirty.current) return
    bootDirty.current = false
    void idb.set(`invoice:${invoice.id}`, invoice)
    void saveNow(invoice)
  }, [ready, invoice, saveNow])

  const firstRun = React.useRef(true)
  React.useEffect(() => {
    if (!ready || guest || notFound) return
    // a sent (or answered) quote changes only through Revise
    if (isQuote && quoteRef.current && quoteRef.current.status !== "draft") return
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    setServerDirty(true)
    const local = setTimeout(() => void idb.set(`invoice:${invoice.id}`, invoice), 250)
    // payments already recorded set a floor under the total: don't send a save the server will refuse
    const received = invoice.payment.amountPaid
    if (received > 0 && computeInvoiceTotals(invoice).total < received) {
      setSave((s) => ({ ...s, status: "error", error: `Total can't be less than the ${formatINR(received)} already received.` }))
      return () => clearTimeout(local)
    }
    const remote = setTimeout(() => void saveNow(invoice), 800)
    return () => {
      clearTimeout(local)
      clearTimeout(remote)
    }
  }, [invoice, ready, guest, notFound, saveNow, isQuote])

  React.useEffect(() => {
    const online = () => serverDirty && void saveNow(latest.current)
    const offline = () => setSave((s) => ({ ...s, status: "offline" }))
    window.addEventListener("online", online)
    window.addEventListener("offline", offline)
    return () => {
      window.removeEventListener("online", online)
      window.removeEventListener("offline", offline)
    }
  }, [serverDirty, saveNow])

  // guests: warn before closing the tab once they've typed something, since nothing is kept
  const unsaved = guest ? hist.past.length > 0 || restored : serverDirty
  React.useEffect(() => {
    if (!unsaved) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [unsaved])

  // what a guest hands over if they choose to log in (only once they've changed something)
  const snapshot = React.useRef({ invoice, clients, catalog, edited: false })
  React.useEffect(() => {
    snapshot.current = { invoice, clients, catalog, edited: hist.past.length > 0 || restored }
  }, [invoice, clients, catalog, hist.past.length, restored])
  React.useEffect(() => {
    if (!guest) return
    return registerGuestWork(() => snapshot.current)
  }, [guest])

  const askAccount = React.useCallback((reason: AccountReason = "default") => setAccountPrompt(reason), [])
  const closeAccountPrompt = React.useCallback(() => setAccountPrompt(null), [])

  const retrySave = React.useCallback(() => {
    if (!guestRef.current) void saveNow(latest.current)
  }, [saveNow])

  /** Saves edits the server hasn't seen yet, before leaving the editor (e.g. for /pricing). */
  const flush = React.useCallback(async () => {
    if (!guestRef.current && serverDirty) await saveNow(latest.current)
  }, [serverDirty, saveNow])

  /* ----------------------------- payments ----------------------------- */
  const [recordOpen, setRecordOpenState] = React.useState(false)
  const [paymentsVersion, setPaymentsVersion] = React.useState(0)
  /** Opening saves pending edits first, so the payment is checked against the latest total. */
  const setRecordOpen = React.useCallback(
    (open: boolean) => {
      if (!open) return setRecordOpenState(false)
      void flush().finally(() => setRecordOpenState(true))
    },
    [flush]
  )
  /** A payment was recorded, edited or deleted: reflect the server's numbers without an undo step. */
  const applyPayment = React.useCallback((r: PaymentResult) => {
    setHist((h) => ({ ...h, present: { ...h.present, status: r.invoice.status, payment: { ...h.present.payment, amountPaid: r.invoice.amountPaid } } }))
    setPaymentsVersion((v) => v + 1)
    invoicesChanged()
  }, [])

  /** One more email sent this month. */
  const countEmail = React.useCallback(() => setPlan((p) => p && { ...p, emails: { ...p.emails, used: p.emails.used + 1 } }), [])

  /* -------------------------- derived values ------------------------ */
  const totals = React.useMemo(() => computeInvoiceTotals(invoice), [invoice])
  const validation = React.useMemo(() => validateInvoice(invoice, { takenNumbers, confirmAccount }), [invoice, takenNumbers, confirmAccount])

  const touch = React.useCallback((path: string) => setTouched((t) => (t.has(path) ? t : new Set(t).add(path))), [])
  const errorFor = React.useCallback(
    (path: string) => (showAllErrors || touched.has(path) ? validation.errors[path] : undefined),
    [showAllErrors, touched, validation.errors]
  )

  /* ------------------------ sections & linking ---------------------- */
  const registerSection = React.useCallback((id: SectionId, el: HTMLElement | null) => {
    if (el) sectionRefs.current.set(id, el)
    else sectionRefs.current.delete(id)
  }, [])

  const toggleSection = React.useCallback((id: SectionId, value?: boolean) => {
    setOpen((o) => {
      const n = new Set(o)
      if (value ?? !n.has(id)) n.add(id)
      else n.delete(id)
      return n
    })
  }, [])

  /** Open a section (keeping Items), scroll to it and focus a field. */
  const focusSection = React.useCallback((id: SectionId, field?: string) => {
    setPanelTab("content")
    setOpen(new Set<SectionId>(["items", id]))
    requestAnimationFrame(() =>
      setTimeout(() => {
        const el = sectionRefs.current.get(id)
        if (!el) return
        el.scrollIntoView({ behavior: "smooth", block: "start" })
        const target =
          (field && el.querySelector<HTMLElement>(`[data-field="${CSS.escape(field)}"]`)) ||
          el.querySelector<HTMLElement>("input:not([type=hidden]):not([disabled]), textarea, button[role=combobox], [data-field]")
        target?.focus({ preventScroll: true })
      }, 220)
    )
  }, [])

  const setHighlight = React.useCallback((id: SectionId | null) => {
    if (highlightTimer.current) clearTimeout(highlightTimer.current)
    setHighlightState(id)
    if (id) highlightTimer.current = setTimeout(() => setHighlightState(null), 1200)
  }, [])

  const setView = React.useCallback((v: View) => {
    setViewState(v)
    writeLocal(KEYS.view, v)
  }, [])

  /* ------------------------- clients & catalog ---------------------- */
  const saveClient = React.useCallback((c: Client) => {
    setClients((all) => (all.some((x) => x.id === c.id) ? all.map((x) => (x.id === c.id ? c : x)) : [...all, c]))
    if (!guestRef.current) saveClientRemote(c).catch((e) => console.warn("[editor] client not saved:", (e as Error).message))
  }, [])

  const saveCatalogItem = React.useCallback((item: CatalogItem) => {
    setCatalog((all) => [...all.filter((x) => x.name.toLowerCase() !== item.name.toLowerCase()), item])
    if (!guestRef.current) saveItemRemote(item).catch((e) => console.warn("[editor] item not saved:", (e as Error).message))
  }, [])

  // defaults changed in Settings while the editor is open
  React.useEffect(() => onSettingsChanged((patch) => setDefaults((d) => ({ ...d, ...patch }))), [])

  // upgraded in place (from the Send button): pick up Pro without a reload
  React.useEffect(
    () =>
      onPlanChanged(() => {
        fetchWorkspace()
          .then((ws) => ws && setPlan(ws.plan ?? null))
          .catch(() => {})
      }),
    []
  )

  /**
   * "Save as my default" for business, payment, terms or signature. The
   * checkboxes call this on every change, so writes are batched.
   */
  const pendingDefaults = React.useRef<Partial<WorkspaceSettings>>({})
  const defaultsTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveDefaults = React.useCallback((patch: Partial<WorkspaceSettings>) => {
    if (guestRef.current) return
    setDefaults((d) => ({ ...d, ...patch }))
    pendingDefaults.current = { ...pendingDefaults.current, ...patch }
    if (defaultsTimer.current) clearTimeout(defaultsTimer.current)
    defaultsTimer.current = setTimeout(() => {
      const batch = pendingDefaults.current
      pendingDefaults.current = {}
      saveSettingsRemote(batch).catch((e) => console.warn("[editor] defaults not saved:", (e as Error).message))
    }, 700)
  }, [])

  /** Reflect server-owned fields (token, status) without an undo step. */
  const applyServer = React.useCallback((patch: Partial<Invoice>) => {
    setHist((h) => ({ ...h, present: { ...h.present, ...patch } }))
  }, [])

  const markSent = React.useCallback((patch: Partial<Invoice>) => {
    applyServer(patch)
    setServerDirty(false)
    setSave({ status: "saved", savedAt: Date.now() })
    if (isNew.current) {
      isNew.current = false
      window.history.replaceState(null, "", homeOf(latest.current.id))
    }
    invoicesChanged()
  }, [applyServer, homeOf])

  /** A quote write (send, revise, accept…) came back: reflect it without an undo step. */
  const setQuote = React.useCallback((q: Partial<QuoteState>) => {
    dataChanged("quote")
    setQuoteState((prev) => {
      const next = { ...(prev ?? ({} as QuoteState)), ...q } as QuoteState
      quoteRef.current = next
      return next
    })
    if (q.number || q.revision || q.publicToken !== undefined) {
      setHist((h) => ({
        ...h,
        present: {
          ...h.present,
          ...(q.number ? { number: q.number } : {}),
          ...(q.revision ? { revision: q.revision } : {}),
          ...(q.publicToken !== undefined ? { publicToken: q.publicToken ?? undefined } : {}),
          ...(q.linkActive !== undefined ? { linkActive: q.linkActive } : {}),
          ...(q.sentAt !== undefined ? { sentAt: q.sentAt ?? undefined } : {}),
        },
      }))
    }
    setServerDirty(false)
  }, [])

  const kind: QuoteKind | null = isQuote ? (invoice.quote?.kind ?? boot.kind ?? "quote") : null

  return {
    ready,
    /** "invoice", or the kind of pre-sale document being edited. */
    mode: (kind ?? "invoice") as "invoice" | QuoteKind,
    isQuote,
    quote,
    setQuote,
    /** Sent or answered quotes are read-only until revised. */
    locked: isQuote && !!quote && quote.status !== "draft",
    /** Sent with the first save so a retried create returns the same quote. */
    quoteKey,
    invoice,
    totals,
    validation,
    update,
    undo,
    redo,
    canUndo: hist.past.length > 0,
    canRedo: hist.future.length > 0,
    save,
    retrySave,
    flush,
    plan,
    countEmail,
    recordOpen,
    setRecordOpen,
    applyPayment,
    paymentsVersion,
    takenNumbers,
    clients,
    saveClient,
    catalog,
    saveCatalogItem,
    defaults,
    saveDefaults,
    notFound,
    confirmAccount,
    setConfirmAccount,
    touch,
    errorFor,
    setShowAllErrors,
    open,
    toggleSection,
    focusSection,
    registerSection,
    highlight,
    setHighlight,
    view,
    setView,
    panelTab,
    setPanelTab,
    markSent,
    applyServer,
    /** Signed out: everything stays in memory and is gone on reload. */
    guest,
    /** A guest's invoice was just carried into this account. */
    adopted,
    /** Guest work came back from a trip to the login page. */
    restored,
    accountPrompt,
    askAccount,
    closeAccountPrompt,
  }
}

export type EditorApi = ReturnType<typeof useEditor>
