"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckIcon, ImageUpIcon, InfoIcon, LoaderIcon, LockIcon, Trash2Icon, UserPlusIcon, XIcon } from "lucide-react"
import { cn } from "cn"

import { ChoiceChip, Field, WizardActions, WizardDialog, WizardStep, WizardTop } from "@/components/app/wizard"
import { Combobox } from "@/components/invoice-editor/fields"
import { useToast } from "@/components/invoice-editor/toast"
import { Input } from "@/components/ui/input"
import type { SetupPrefill } from "@/app/api/workspace/setup/route"
import { dataChanged } from "@/lib/client/sync"
import { useWorkspaceMe } from "@/lib/client/workspace-me"
import { IFSC_BANKS, STATES } from "@/lib/invoice/config"
import { RX } from "@/lib/invoice/validate"
import { AVATARS, AVATAR_IDS, BUSINESS_TYPES, MAX_INVITES, ROLES, SETUP_STEPS, USES, isEmail, stateFromGstin, type AvatarId, type BusinessType, type Invite, type Role, type SetupStep, type Use } from "@/lib/onboarding"
import { inr, PLANS, priceOf, yearlyPerMonth, type PaidPlanId } from "@/lib/pricing"
import { PRO_LINES } from "@/components/pricing/content"
import { createClient } from "@/lib/supabase/client"

import { BusinessPreview, PaymentPreview, PlanPreview, TeamPreview, WorkPreview } from "./setup-previews"
import { WorkspaceAvatar } from "./workspace-avatar"

const stateOptions = STATES.map((s) => ({ value: s.code, label: `${s.name} (${s.code})`, keywords: [s.code] }))
const inputCls = "h-10 rounded-lg text-[13px] md:text-[13px]"
const FREE_LINES = ["Unlimited GST invoices and quotes", "Share by link and WhatsApp", "Payments, receipts and balances", "Your logo, UPI QR and bank details"]
const PRO_LIVE = PRO_LINES.filter((l) => !l.soon).map((l) => l.label)

type Bank = { holder: string; accountNumber: string; ifsc: string; bankName: string; accountType: "savings" | "current" }
const NO_BANK: Bank = { holder: "", accountNumber: "", ifsc: "", bankName: "", accountType: "current" }

async function post(step: string, data: Record<string, unknown> = {}) {
  const res = await fetch("/api/workspace/setup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step, data }) }).catch(() => null)
  if (!res) throw new Error("You seem to be offline. Try again in a moment.")
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Couldn't save. Try again.")
}

/** A logo file → a data URL at most 400px across (PNG, or WebP/JPEG if that's too big). */
async function shrinkLogo(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error("Use a PNG, JPEG, WebP or GIF image.")
  if (file.size > 5 * 1024 * 1024) throw new Error("That image is over 5 MB. Try a smaller one.")
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 400 / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  for (const [type, q] of [["image/png", undefined], ["image/webp", 0.9], ["image/jpeg", 0.85]] as const) {
    const url = canvas.toDataURL(type, q)
    if (url.length <= 380_000 && url.startsWith(`data:${type}`)) return url
  }
  throw new Error("That image is too detailed to use as a logo. Try a simpler one.")
}

/**
 * First-run workspace setup, five steps, each saved as you go:
 *  1 Business  name, GSTIN, state and logo → every new invoice (Settings → Business)
 *  2 Work      what you do and what you'll use PrettyBills for
 *  3 Payment   UPI ID and bank → the "Pay to" block on every new invoice
 *  4 Team      invites, kept until Team members ships (nothing is sent)
 *  5 Plan      stay on Free, or go to checkout for Pro
 * Closing early is remembered, so it doesn't reopen by itself.
 */
export function SetupDialog({ open, onOpenChange, startAt = "business", onCheckout }: { open: boolean; onOpenChange: (open: boolean) => void; startAt?: SetupStep; onCheckout: (plan: PaidPlanId) => void }) {
  const router = useRouter()
  const toast = useToast()
  const me = useWorkspaceMe()
  const isPro = me?.plan === "Pro"

  const [loaded, setLoaded] = React.useState<"loading" | "ready" | "error">("loading")
  const [step, setStep] = React.useState(SETUP_STEPS.indexOf(startAt))
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const [name, setName] = React.useState("")
  const [gstin, setGstin] = React.useState("")
  const [stateCode, setStateCode] = React.useState("")
  const [logo, setLogo] = React.useState<string | null>(null)
  const [logoTouched, setLogoTouched] = React.useState(false)
  const [avatar, setAvatar] = React.useState<AvatarId>("brand")
  const [businessType, setBusinessType] = React.useState<BusinessType | undefined>()
  const [uses, setUses] = React.useState<Use[]>([])
  const [upiId, setUpiId] = React.useState("")
  const [bankOpen, setBankOpen] = React.useState(false)
  const [bank, setBank] = React.useState<Bank>(NO_BANK)
  const [invites, setInvites] = React.useState<Invite[]>([])
  const [inviteEmail, setInviteEmail] = React.useState("")
  const [inviteRole, setInviteRole] = React.useState<Role>("member")
  const [billing, setBilling] = React.useState<PaidPlanId>("pro_yearly")
  const [plan, setPlan] = React.useState<"free" | "pro">("free")
  const done = React.useRef(false)
  const fileRef = React.useRef<HTMLInputElement>(null)
  const emailRef = React.useRef<HTMLInputElement>(null)

  // load what's saved when it opens, so nothing is asked twice
  const [lastOpen, setLastOpen] = React.useState(false)
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setStep(SETUP_STEPS.indexOf(startAt))
      setError(null)
      setLoaded("loading")
    }
  }
  React.useEffect(() => {
    if (!open) return
    done.current = false
    let cancelled = false
    fetch("/api/workspace/setup")
      .then((r) => (r.ok ? (r.json() as Promise<SetupPrefill>) : Promise.reject(new Error())))
      .then((p) => {
        if (cancelled) return
        setName(p.business.name)
        setGstin(p.business.gstin)
        setStateCode(p.business.stateCode)
        setLogo(p.business.logo)
        setLogoTouched(false)
        setAvatar(p.setup.avatar ?? AVATAR_IDS[Math.floor(Math.random() * AVATAR_IDS.length)]!)
        setBusinessType(p.setup.businessType)
        setUses(p.setup.uses ?? ["invoices"])
        setUpiId(p.payment.upiId)
        setBank(p.payment.bank ? { ...NO_BANK, ...p.payment.bank } : NO_BANK)
        setBankOpen(!!p.payment.bank)
        setInvites(p.setup.invites ?? [])
        setLoaded("ready")
      })
      .catch(() => !cancelled && setLoaded("error"))
    return () => {
      cancelled = true
    }
  }, [open])

  const id = SETUP_STEPS[step]!
  const total = SETUP_STEPS.length
  const gstinOk = !gstin || RX.gstin.test(gstin)
  const upiOk = !upiId || RX.upi.test(upiId)
  const bankBlank = !bank.holder && !bank.accountNumber && !bank.ifsc
  const bankOk = !bankOpen || bankBlank || (!!bank.holder.trim() && /^[0-9]{9,18}$/.test(bank.accountNumber) && RX.ifsc.test(bank.ifsc))

  const close = () => {
    if (!done.current && loaded === "ready") void post("dismiss").catch(() => {})
    onOpenChange(false)
  }
  const next = () => {
    setError(null)
    setStep((s) => Math.min(total - 1, s + 1))
  }
  const back = step > 0 ? () => (setError(null), setStep((s) => s - 1)) : undefined

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const saveBusiness = () =>
    run(async () => {
      if (!name.trim()) throw new Error("Add your business name.")
      if (!gstinOk) throw new Error("That GSTIN doesn't look right. It has 15 characters, like 27AABCM4321P1Z7.")
      await post("business", { name, gstin, stateCode, avatar, ...(logoTouched ? { logo } : {}) })
      dataChanged("settings")
      next()
    })
  const saveWork = () =>
    run(async () => {
      await post("work", { businessType, uses })
      next()
    })
  const savePayment = () =>
    run(async () => {
      if (!upiOk) throw new Error("That UPI ID doesn't look right. It looks like name@bank.")
      if (!bankOk) throw new Error("Finish the bank details, or clear them to skip.")
      await post("payment", { upiId, bank: bankOpen && !bankBlank ? bank : null })
      dataChanged("settings")
      next()
    })
  const saveTeam = () =>
    run(async () => {
      await post("team", { invites })
      next()
    })
  const finish = () =>
    run(async () => {
      await post("finish")
      done.current = true
      // the session token carries the setup record: refresh it so the server sees "done" at once
      await createClient().auth.refreshSession().catch(() => {})
      dataChanged("settings")
      router.refresh()
      onOpenChange(false)
      if (plan === "pro" && !isPro) onCheckout(billing)
      else toast({ title: "Your workspace is ready", description: name.trim() ? `New invoices start with ${name.trim()}'s details.` : undefined, tone: "success", duration: 4000 })
    })

  function addInvite(e?: React.FormEvent) {
    e?.preventDefault()
    const email = inviteEmail.trim().toLowerCase()
    if (!isEmail(email)) return setError("Enter a valid email address.")
    if (me?.viewer.email && email === me.viewer.email.toLowerCase()) return setError("That's you. You're already in.")
    if (invites.some((i) => i.email === email)) return setError("They're already on the list.")
    if (invites.length >= MAX_INVITES) return setError(`Up to ${MAX_INVITES} people for now.`)
    setInvites([...invites, { email, role: inviteRole }])
    setInviteEmail("")
    setError(null)
  }

  async function pickLogo(file: File | undefined) {
    if (!file) return
    try {
      setLogo(await shrinkLogo(file))
      setLogoTouched(true)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that image.")
    }
  }

  const proPrice = inr(priceOf(billing))
  const per = billing === "pro_yearly" ? "/ year" : "/ month"

  const preview =
    id === "business" ? (
      <BusinessPreview name={name} gstin={gstinOk ? gstin : ""} stateCode={stateCode} logo={logo} avatar={avatar} />
    ) : id === "work" ? (
      <WorkPreview businessType={businessType} uses={uses} />
    ) : id === "payment" ? (
      <PaymentPreview upiId={upiOk ? upiId : ""} bank={bankOpen ? bank : null} />
    ) : id === "team" ? (
      <TeamPreview name={name} logo={logo} avatar={avatar} invites={invites} />
    ) : plan === "pro" || isPro ? (
      <PlanPreview title={name.trim() || "Your workspace"} price={proPrice} per={per} lines={PRO_LIVE} pro />
    ) : (
      <PlanPreview title={name.trim() || "Your workspace"} price="₹0" per="forever" lines={FREE_LINES} pro={false} />
    )

  return (
    <WizardDialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())} preview={loaded === "ready" ? preview : null} previewKey={loaded === "ready" ? id : "loading"}>
      <WizardTop step={step} total={total} onBack={loaded === "ready" ? back : undefined} onClose={close} closeLabel="Close setup" />

      {loaded !== "ready" ? (
        <div className="grid flex-1 place-items-center px-10 text-center">
          {loaded === "loading" ? (
            <LoaderIcon className="size-5 animate-spin text-muted-foreground" aria-label="Loading" />
          ) : (
            <div className="grid justify-items-center gap-3">
              <p className="text-[13px] text-muted-foreground">Couldn&apos;t load your workspace. Check your connection and try again.</p>
              <button type="button" className="text-[13px] font-medium text-brand hover:underline" onClick={() => (setLastOpen(false), setLoaded("loading"))}>
                Try again
              </button>
            </div>
          )}
        </div>
      ) : id === "business" ? (
        <>
          <WizardStep stepKey={id} title="Set up your business" description="This goes on every invoice you make. You can change it any time in Settings.">
            <div className="grid gap-5">
              <div className="flex items-center gap-4">
                <WorkspaceAvatar name={name || "P"} logo={logo} avatar={avatar} size={64} className="shadow-sm" />
                <div className="grid min-w-0 gap-2">
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Workspace colour">
                    {AVATAR_IDS.map((a) => (
                      <button
                        key={a}
                        type="button"
                        role="radio"
                        aria-checked={!logo && avatar === a}
                        aria-label={`Colour ${a}`}
                        onClick={() => {
                          setAvatar(a)
                          if (logo) {
                            setLogo(null)
                            setLogoTouched(true)
                          }
                        }}
                        className={cn("size-6 rounded-md ring-offset-2 ring-offset-background transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring", !logo && avatar === a && "ring-2 ring-foreground")}
                        style={{ background: AVATARS[a] }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex h-7 items-center gap-1.5 rounded-md border bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted">
                      <ImageUpIcon className="size-3.5" /> {logo ? "Change logo" : "Upload logo"}
                    </button>
                    {logo && (
                      <button type="button" onClick={() => (setLogo(null), setLogoTouched(true))} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                        <Trash2Icon className="size-3.5" /> Remove
                      </button>
                    )}
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => void pickLogo(e.target.files?.[0]).finally(() => (e.target.value = ""))} />
                  </div>
                  <p className="text-xs text-muted-foreground">The logo prints on invoices. The colour is just for the app.</p>
                </div>
              </div>

              <Field label="Business name" htmlFor="setup-name">
                <Input id="setup-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kashmir Crafts" maxLength={120} className={inputCls} autoComplete="organization" />
              </Field>
              <Field label="GSTIN" htmlFor="setup-gstin" optional error={gstinOk ? null : "15 characters, like 27AABCM4321P1Z7"} hint="Not registered for GST? Leave it empty: invoices become a bill of supply.">
                <Input
                  id="setup-gstin"
                  value={gstin}
                  onChange={(e) => {
                    const v = e.target.value.toUpperCase().replace(/\s/g, "").slice(0, 15)
                    setGstin(v)
                    const s = stateFromGstin(v)
                    if (s) setStateCode(s)
                  }}
                  placeholder="27AABCM4321P1Z7"
                  className={cn(inputCls, "font-mono uppercase tracking-wide")}
                  aria-invalid={!gstinOk || undefined}
                />
              </Field>
              <Field label="State" hint={stateFromGstin(gstin) ? <span className="inline-flex items-center gap-1"><LockIcon className="size-3" /> From your GSTIN</span> : "Decides CGST + SGST or IGST on each invoice."}>
                <Combobox field="setup.state" value={stateCode} options={stateOptions} disabled={!!stateFromGstin(gstin)} placeholder="Choose state" searchPlaceholder="Search states or codes" onChange={setStateCode} />
              </Field>
            </div>
          </WizardStep>
          <WizardActions error={error} primary={{ label: "Continue", onClick: () => void saveBusiness(), disabled: !name.trim(), busy }} />
        </>
      ) : id === "work" ? (
        <>
          <WizardStep stepKey={id} title="What kind of business is it?" description="Pick one, then what you'll use PrettyBills for. It shapes what we suggest next.">
            <div className="grid gap-6">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Business type">
                {BUSINESS_TYPES.map((t) => (
                  <ChoiceChip key={t.id} on={businessType === t.id} onClick={() => setBusinessType(businessType === t.id ? undefined : t.id)}>
                    {t.label}
                  </ChoiceChip>
                ))}
              </div>
              <div className="grid gap-2.5">
                <p className="text-[13px] font-medium">I&apos;ll use it for</p>
                <div className="flex flex-wrap gap-2">
                  {USES.map((u, i) => (
                    <ChoiceChip key={u.id} on={uses.includes(u.id)} dot={AVATARS[AVATAR_IDS[i % AVATAR_IDS.length]!]} onClick={() => setUses(uses.includes(u.id) ? uses.filter((x) => x !== u.id) : [...uses, u.id])}>
                      {u.label}
                    </ChoiceChip>
                  ))}
                </div>
              </div>
            </div>
          </WizardStep>
          <WizardActions error={error} primary={{ label: "Continue", onClick: () => void saveWork(), busy }} secondary={{ label: "Skip for now", onClick: next, disabled: busy }} />
        </>
      ) : id === "payment" ? (
        <>
          <WizardStep stepKey={id} title="How do clients pay you?" description="Your UPI QR and bank details print on every invoice, so clients can pay straight away.">
            <div className="grid gap-5">
              <Field label="UPI ID" htmlFor="setup-upi" optional error={upiOk ? null : "Looks like name@bank"} hint="Clients scan the QR on the invoice, with the amount filled in.">
                <Input id="setup-upi" value={upiId} onChange={(e) => setUpiId(e.target.value.trim())} placeholder="yourname@okhdfcbank" className={inputCls} autoComplete="off" aria-invalid={!upiOk || undefined} />
              </Field>
              {!bankOpen ? (
                <button type="button" onClick={() => setBankOpen(true)} className="justify-self-start text-[13px] font-medium text-brand hover:underline dark:text-[#6da2ff]">
                  + Add bank details for NEFT / IMPS
                </button>
              ) : (
                <div className="grid gap-3 rounded-xl border p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-medium">Bank account</p>
                    <button type="button" onClick={() => (setBank(NO_BANK), setBankOpen(false))} className="text-xs text-muted-foreground hover:text-foreground">
                      Remove
                    </button>
                  </div>
                  <Input value={bank.holder} onChange={(e) => setBank({ ...bank, holder: e.target.value })} placeholder="Account holder name" aria-label="Account holder name" className={inputCls} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input value={bank.accountNumber} inputMode="numeric" onChange={(e) => setBank({ ...bank, accountNumber: e.target.value.replace(/\D/g, "").slice(0, 18) })} placeholder="Account number" aria-label="Account number" className={cn(inputCls, "tabular-nums")} />
                    <Input
                      value={bank.ifsc}
                      onChange={(e) => {
                        const ifsc = e.target.value.toUpperCase().replace(/\s/g, "").slice(0, 11)
                        setBank({ ...bank, ifsc, bankName: bank.bankName || IFSC_BANKS[ifsc.slice(0, 4)] || "" })
                      }}
                      placeholder="IFSC, e.g. HDFC0001234"
                      aria-label="IFSC"
                      className={cn(inputCls, "font-mono uppercase")}
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <Input value={bank.bankName} onChange={(e) => setBank({ ...bank, bankName: e.target.value })} placeholder="Bank name" aria-label="Bank name" className={cn(inputCls, "flex-1")} />
                    <div role="radiogroup" aria-label="Account type" className="flex h-10 shrink-0 rounded-lg border p-0.5">
                      {(["current", "savings"] as const).map((t) => (
                        <button key={t} type="button" role="radio" aria-checked={bank.accountType === t} onClick={() => setBank({ ...bank, accountType: t })} className={cn("rounded-md px-2.5 text-xs capitalize", bank.accountType === t ? "bg-muted font-medium" : "text-muted-foreground")}>
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                  {!bankOk && <p className="text-xs text-destructive">Needs the holder&apos;s name, a 9–18 digit account number and an 11-character IFSC.</p>}
                </div>
              )}
            </div>
          </WizardStep>
          <WizardActions error={error} primary={{ label: "Continue", onClick: () => void savePayment(), disabled: !upiOk || !bankOk, busy }} secondary={{ label: "Skip for now", onClick: next, disabled: busy }} />
        </>
      ) : id === "team" ? (
        <>
          <WizardStep stepKey={id} title="Invite your team" description="Add the people who'll work in this workspace with you, like a partner, staff or your CA.">
            <div className="grid gap-5">
              <form onSubmit={addInvite} className="flex gap-2">
                <Input ref={emailRef} type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="name@company.com" aria-label="Email" className={cn(inputCls, "min-w-0 flex-1")} />
                <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as Role)} aria-label="Role" className="h-10 rounded-lg border bg-background px-2 text-[13px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                  {ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <button type="submit" className="inline-flex h-10 items-center gap-1.5 rounded-lg border bg-background px-3 text-[13px] font-medium hover:bg-muted">
                  <UserPlusIcon className="size-3.5" /> Add
                </button>
              </form>
              <p className="-mt-3 text-xs text-muted-foreground">{ROLES.find((r) => r.id === inviteRole)?.note}</p>

              {invites.length > 0 ? (
                <ul className="divide-y rounded-xl border">
                  {invites.map((inv, i) => (
                    <li key={inv.email} className="flex items-center gap-3 px-3 py-2">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.25)]" style={{ background: AVATARS[AVATAR_IDS[(i * 2 + 1) % AVATAR_IDS.length]!] }}>
                        {inv.email[0]!.toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px]">{inv.email}</span>
                      <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{ROLES.find((r) => r.id === inv.role)?.label}</span>
                      <button type="button" aria-label={`Remove ${inv.email}`} onClick={() => setInvites(invites.filter((x) => x.email !== inv.email))} className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                        <XIcon className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="grid gap-2">
                  <p className="text-xs text-muted-foreground">Quick add</p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: "Your CA / accountant", role: "accountant" as const },
                      { label: "A business partner", role: "admin" as const },
                      { label: "Someone on your staff", role: "member" as const },
                    ].map((s) => (
                      <ChoiceChip key={s.label} on={false} onClick={() => (setInviteRole(s.role), emailRef.current?.focus())}>
                        {s.label}
                      </ChoiceChip>
                    ))}
                  </div>
                </div>
              )}

              <p className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                <InfoIcon className="mt-0.5 size-3.5 shrink-0" />
                Team access is on its way. We&apos;ll keep this list and send the invites the day it&apos;s ready. Nothing is emailed today.
              </p>
            </div>
          </WizardStep>
          <WizardActions error={error} primary={{ label: invites.length ? `Save ${invites.length} invite${invites.length === 1 ? "" : "s"}` : "Continue", onClick: () => void saveTeam(), busy }} secondary={{ label: "Skip for now", onClick: next, disabled: busy }} />
        </>
      ) : (
        <>
          <WizardStep stepKey={id} title={isPro ? "You're on Pro" : "Choose a plan"} description={isPro ? "Thanks for backing PrettyBills. Emailing invoices and receipts is on." : "Everything for making and sharing invoices is free. Pro adds emailing from PrettyBills."}>
            {isPro ? (
              <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <CheckIcon className="size-4 text-emerald-600" /> Your plan is already set.
              </p>
            ) : (
              <div className="grid gap-4">
                <div role="radiogroup" aria-label="Billing period" className="inline-flex justify-self-start rounded-lg border bg-muted/50 p-0.5">
                  {(["pro_monthly", "pro_yearly"] as const).map((p) => (
                    <button key={p} type="button" role="radio" aria-checked={billing === p} onClick={() => setBilling(p)} className={cn("h-7 rounded-md px-3 text-xs transition-colors", billing === p ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground")}>
                      {p === "pro_yearly" ? `Yearly${PLANS.pro_yearly.savingsLabel ? ` · ${PLANS.pro_yearly.savingsLabel.toLowerCase()}` : ""}` : "Monthly"}
                    </button>
                  ))}
                </div>
                <div role="radiogroup" aria-label="Plan" className="grid gap-2.5">
                  <PlanOption on={plan === "free"} onClick={() => setPlan("free")} title="Free" note="Unlimited invoices, quotes, payments and receipts" price="₹0" />
                  <PlanOption
                    on={plan === "pro"}
                    onClick={() => setPlan("pro")}
                    title="Pro"
                    badge="Popular"
                    note="Email invoices and receipts with the PDF attached"
                    price={proPrice}
                    sub={billing === "pro_yearly" ? `≈ ₹${yearlyPerMonth()} / month` : "per month"}
                  />
                </div>
              </div>
            )}
          </WizardStep>
          <WizardActions
            error={error}
            primary={{ label: isPro || plan === "free" ? "Finish setup" : `Continue to payment · ${proPrice}`, onClick: () => void finish(), busy }}
            secondary={!isPro && plan === "pro" ? { label: "Start on Free instead", onClick: () => setPlan("free"), disabled: busy } : undefined}
          />
        </>
      )}
    </WizardDialog>
  )
}

function PlanOption({ on, onClick, title, note, price, sub, badge }: { on: boolean; onClick: () => void; title: string; note: string; price: string; sub?: string; badge?: string }) {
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
          {badge && <span className="rounded bg-brand/10 px-1.5 py-px text-[10px] font-medium text-brand dark:text-[#6da2ff]">{badge}</span>}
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
