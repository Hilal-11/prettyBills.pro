"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckIcon, FileTextIcon, PlusIcon, ScrollTextIcon, SearchIcon, StampIcon, UserRoundPlusIcon } from "lucide-react"
import { cn } from "cn"

import { Field, WizardActions, WizardDialog, WizardStep, WizardTop } from "@/components/app/wizard"
import { Combobox } from "@/components/invoice-editor/fields"
import { ClientChip } from "@/components/invoices/client-chip"
import { Input } from "@/components/ui/input"
import { useClientsLite, type ClientLite } from "@/lib/client/workspace-me"
import { saveClientRemote } from "@/lib/client/workspace"
import { STATES, stateName } from "@/lib/invoice/config"
import { uid } from "@/lib/invoice/format"
import { TEMPLATES } from "@/lib/invoice/templates"
import { RX } from "@/lib/invoice/validate"
import { isEmail, stateFromGstin } from "@/lib/onboarding"

const stateOptions = STATES.map((s) => ({ value: s.code, label: `${s.name} (${s.code})`, keywords: [s.code] }))
const inputCls = "h-10 rounded-lg text-[13px] md:text-[13px]"

const KINDS = [
  { id: "invoice", title: "Tax invoice", note: "Bill for work done or goods sold", icon: FileTextIcon },
  { id: "quote", title: "Quote", note: "Price it first; turn it into an invoice when they say yes", icon: ScrollTextIcon },
  { id: "proforma", title: "Proforma invoice", note: "Ask for an advance before you start", icon: StampIcon },
] as const
type Kind = (typeof KINDS)[number]["id"]

type Pick = { kind: "existing"; client: ClientLite } | { kind: "new" } | null

/**
 * "New invoice", set up before the editor opens: who it's for (a saved
 * client, a new one saved on the spot, or later), then what it is (invoice,
 * quote or proforma) and the design. The editor then starts filled in.
 */
export function NewInvoiceDialog({ open, onOpenChange, clientId }: { open: boolean; onOpenChange: (open: boolean) => void; clientId?: string }) {
  const router = useRouter()
  const clients = useClientsLite(open)
  const [step, setStep] = React.useState(0)
  const [q, setQ] = React.useState("")
  // undefined until a choice is made, so a customer passed in (from their page) shows as picked once the list loads
  const [chosen, setPick] = React.useState<Pick | undefined>(undefined)
  const [draft, setDraft] = React.useState({ name: "", email: "", gstin: "", stateCode: "" })
  const [kind, setKind] = React.useState<Kind>("invoice")
  const [template, setTemplate] = React.useState<string>("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const [lastOpen, setLastOpen] = React.useState(false)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setStep(0)
      setQ("")
      setPick(undefined)
      setDraft({ name: "", email: "", gstin: "", stateCode: "" })
      setKind("invoice")
      setTemplate("")
      setError(null)
    }
  }
  const preset = clientId ? clients.data?.find((x) => x.id === clientId) : undefined
  const pick: Pick = chosen === undefined ? (preset ? { kind: "existing", client: preset } : null) : chosen

  const list = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const all = [...(clients.data ?? [])].sort((a, b) => a.name.localeCompare(b.name))
    return needle ? all.filter((c) => [c.name, c.gstin, c.email, c.city].some((v) => v?.toLowerCase().includes(needle))) : all
  }, [clients.data, q])

  const gstinOk = !draft.gstin || RX.gstin.test(draft.gstin)
  const emailOk = !draft.email || isEmail(draft.email)
  const draftOk = !!draft.name.trim() && gstinOk && emailOk

  const billTo =
    pick?.kind === "existing"
      ? { name: pick.client.name, sub: pick.client.gstin ? `GSTIN ${pick.client.gstin}` : [pick.client.city, stateName(pick.client.stateCode)].filter(Boolean).join(", ") }
      : pick?.kind === "new" && draft.name.trim()
        ? { name: draft.name.trim(), sub: draft.gstin && gstinOk ? `GSTIN ${draft.gstin}` : stateName(draft.stateCode) }
        : null
  const kindMeta = KINDS.find((k) => k.id === kind)!
  const tpl = TEMPLATES.find((t) => t.slug === template)

  async function toDetails() {
    setError(null)
    if (pick?.kind === "new") {
      if (!draftOk) return setError("Add their name, and check the email and GSTIN.")
      setBusy(true)
      try {
        const id = uid("client")
        await saveClientRemote({ id, name: draft.name.trim(), email: draft.email.trim() || undefined, gstin: draft.gstin || undefined, address: { line1: "", city: "", stateCode: draft.stateCode, country: "India" } })
        setPick({ kind: "existing", client: { id, name: draft.name.trim(), email: draft.email.trim() || null, gstin: draft.gstin || null, stateCode: draft.stateCode, city: "" } })
      } catch (e) {
        setBusy(false)
        return setError(e instanceof Error ? e.message : "Couldn't save the customer. Try again.")
      }
      setBusy(false)
    }
    setStep(1)
  }

  function openEditor() {
    const p = new URLSearchParams()
    if (pick?.kind === "existing") p.set("client", pick.client.id)
    if (template) p.set("template", template)
    p.set("n", Date.now().toString(36))
    if (kind !== "invoice") p.set("kind", kind)
    onOpenChange(false)
    router.push(kind === "invoice" ? `/create?${p}` : `/quotes/new?${p}`)
  }

  const preview = (
    <div className="w-full max-w-[340px] rounded-2xl border bg-background p-5 shadow-[0_24px_60px_-28px_rgb(0_0_0/0.35)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[17px] font-semibold tracking-[-0.01em]">{kindMeta.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{tpl ? `${tpl.name} design` : "Your usual design"}</p>
        </div>
        <span className="grid size-10 place-items-center rounded-lg border border-dashed text-muted-foreground">{tpl ? <tpl.icon className="size-4" /> : <kindMeta.icon className="size-4" />}</span>
      </div>
      <div className="mt-5 grid gap-1.5">
        <p className="text-xs text-muted-foreground">Bill to</p>
        {billTo ? (
          <>
            <p className="flex items-center gap-2 text-[13px] font-medium">
              <ClientChip name={billTo.name} />
              <span className="truncate">{billTo.name}</span>
            </p>
            {billTo.sub && <p className="truncate text-xs text-muted-foreground tabular-nums">{billTo.sub}</p>}
          </>
        ) : (
          <span className="h-6 w-40 rounded-md bg-muted" />
        )}
      </div>
      <div className="mt-5 grid gap-2 border-t pt-4">
        {[["62%", "18%"], ["48%", "22%"]].map(([a, b]) => (
          <span key={a} className="flex justify-between">
            <span className="h-2.5 rounded-full bg-muted" style={{ width: a }} />
            <span className="h-2.5 rounded-full bg-muted" style={{ width: b }} />
          </span>
        ))}
      </div>
      <div className="mt-4 flex items-baseline justify-between border-t pt-4">
        <span className="text-xs text-muted-foreground">Total</span>
        <span className="text-[20px] font-semibold tabular-nums">₹0.00</span>
      </div>
    </div>
  )

  return (
    <WizardDialog open={open} onOpenChange={onOpenChange} preview={preview} previewKey="invoice">
      <WizardTop step={step} total={2} onBack={step > 0 ? () => setStep(0) : undefined} onClose={() => onOpenChange(false)} />
      {step === 0 ? (
        <>
          <WizardStep stepKey="client" title="Who's it for?" description="Pick a customer, or add a new one. Their details fill in on the invoice.">
            <div className="grid gap-3">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customers" aria-label="Search customers" className={cn(inputCls, "pl-8")} autoFocus />
              </div>
              <div role="radiogroup" aria-label="Customer" className="grid max-h-[248px] gap-1 overflow-y-auto rounded-xl border p-1">
                {clients.isPending ? (
                  Array.from({ length: 4 }).map((_, i) => <span key={i} className="h-11 animate-pulse rounded-lg bg-muted/60" />)
                ) : list.length ? (
                  list.map((c) => {
                    const on = pick?.kind === "existing" && pick.client.id === c.id
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setPick({ kind: "existing", client: c })}
                        onDoubleClick={() => (setPick({ kind: "existing", client: c }), setStep(1))}
                        className={cn("flex items-center gap-3 rounded-lg px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50", on ? "bg-brand/8 dark:bg-brand/15" : "hover:bg-muted/60")}
                      >
                        <ClientChip name={c.name} />
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate text-[13px] font-medium">{c.name}</span>
                          <span className="truncate text-xs text-muted-foreground tabular-nums">{c.gstin ?? ([c.city, stateName(c.stateCode)].filter(Boolean).join(", ") || c.email || "No GSTIN")}</span>
                        </span>
                        {on && <CheckIcon className="size-4 shrink-0 text-brand" />}
                      </button>
                    )
                  })
                ) : (
                  <p className="px-3 py-4 text-center text-xs text-muted-foreground">{q ? `No customer matches "${q}".` : "No saved customers yet."}</p>
                )}
                <button
                  type="button"
                  role="radio"
                  aria-checked={pick?.kind === "new"}
                  onClick={() => (setPick({ kind: "new" }), setDraft((d) => ({ ...d, name: d.name || q })))}
                  className={cn("flex items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50", pick?.kind === "new" ? "bg-brand/8 dark:bg-brand/15" : "text-brand hover:bg-muted/60 dark:text-[#6da2ff]")}
                >
                  <span className="grid size-6 place-items-center rounded-md border border-dashed">
                    <PlusIcon className="size-3.5" />
                  </span>
                  {q && !list.length ? `Add "${q}" as a new customer` : "Add a new customer"}
                </button>
              </div>

              {pick?.kind === "new" && (
                <div className="grid gap-3 rounded-xl border p-4">
                  <p className="flex items-center gap-1.5 text-[13px] font-medium">
                    <UserRoundPlusIcon className="size-3.5" /> New customer
                  </p>
                  <Field label="Name" htmlFor="ni-name">
                    <Input id="ni-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Business or person" className={inputCls} autoFocus />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Email" htmlFor="ni-email" optional error={emailOk ? null : "Check the email"}>
                      <Input id="ni-email" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} placeholder="accounts@client.com" className={inputCls} />
                    </Field>
                    <Field label="GSTIN" htmlFor="ni-gstin" optional error={gstinOk ? null : "15 characters"}>
                      <Input
                        id="ni-gstin"
                        value={draft.gstin}
                        onChange={(e) => {
                          const v = e.target.value.toUpperCase().replace(/\s/g, "").slice(0, 15)
                          const s = stateFromGstin(v)
                          setDraft({ ...draft, gstin: v, stateCode: s || draft.stateCode })
                        }}
                        placeholder="29AAGCL1234M1Z2"
                        className={cn(inputCls, "font-mono uppercase")}
                      />
                    </Field>
                  </div>
                  <Field label="State" hint="Sets CGST + SGST or IGST.">
                    <Combobox field="new-invoice.state" value={draft.stateCode} options={stateOptions} disabled={!!stateFromGstin(draft.gstin)} placeholder="Choose state" searchPlaceholder="Search states or codes" onChange={(v) => setDraft({ ...draft, stateCode: v })} />
                  </Field>
                </div>
              )}
            </div>
          </WizardStep>
          <WizardActions
            error={error}
            primary={{ label: pick?.kind === "new" ? "Save customer and continue" : "Continue", onClick: () => void toDetails(), disabled: !pick || (pick.kind === "new" && !draftOk), busy }}
            secondary={{ label: "Skip, I'll add them on the invoice", onClick: () => (setPick(null), setStep(1)), disabled: busy }}
          />
        </>
      ) : (
        <>
          <WizardStep stepKey="details" title="What are you making?" description={billTo ? `For ${billTo.name}. You can change anything in the editor.` : "You can add the customer in the editor."}>
            <div className="grid gap-6">
              <div role="radiogroup" aria-label="Document" className="grid gap-2">
                {KINDS.map((k) => {
                  const on = kind === k.id
                  return (
                    <button
                      key={k.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setKind(k.id)}
                      className={cn("flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-[border-color,background-color,box-shadow] outline-none focus-visible:ring-3 focus-visible:ring-ring/50", on ? "border-brand/60 bg-brand/[0.04] shadow-[0_0_0_1px_var(--color-brand)] dark:bg-brand/10" : "hover:border-foreground/20")}
                    >
                      <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg border", on && "border-brand/40 text-brand dark:text-[#6da2ff]")}>
                        <k.icon className="size-4" />
                      </span>
                      <span className="grid min-w-0 flex-1">
                        <span className="text-[13px] font-semibold">{k.title}</span>
                        <span className="text-xs text-muted-foreground">{k.note}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="grid gap-2">
                <p className="text-[13px] font-medium">Design</p>
                <div role="radiogroup" aria-label="Design" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {[{ slug: "", name: "Your usual", category: "Last one you used" as string, icon: CheckIcon }, ...TEMPLATES].map((t) => {
                    const on = template === t.slug
                    return (
                      <button
                        key={t.slug || "usual"}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setTemplate(t.slug)}
                        className={cn("flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50", on ? "border-brand/60 bg-brand/[0.04] dark:bg-brand/10" : "hover:border-foreground/20")}
                      >
                        <t.icon className={cn("size-3.5 shrink-0", on ? "text-brand dark:text-[#6da2ff]" : "text-muted-foreground")} />
                        <span className="grid min-w-0">
                          <span className="truncate text-xs font-medium">{t.name}</span>
                          <span className="truncate text-[11px] text-muted-foreground">{t.category}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </WizardStep>
          <WizardActions primary={{ label: `Open the ${kind === "invoice" ? "invoice" : kind === "quote" ? "quote" : "proforma"}`, onClick: openEditor }} />
        </>
      )}
    </WizardDialog>
  )
}
