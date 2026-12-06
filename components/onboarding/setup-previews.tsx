import { CheckIcon, PlusIcon } from "lucide-react"
import { cn } from "cn"

import { stateName } from "@/lib/invoice/config"
import { AVATARS, AVATAR_IDS, BUSINESS_TYPES, USES, initialOf, type AvatarId, type Invite } from "@/lib/onboarding"

import { WorkspaceAvatar } from "./workspace-avatar"

/**
 * What each setup step changes, drawn live on the left of the wizard: the
 * workspace and invoice header, what you do, how you get paid, who's joining
 * and the plan. Decorative (aria-hidden by the wizard), so it can be dense.
 */

const card = "w-full max-w-[340px] rounded-2xl border bg-background shadow-[0_24px_60px_-28px_rgb(0_0_0/0.35)]"
const bar = (w: string, cls = "") => <span className={cn("block h-2 rounded-full bg-muted", cls)} style={{ width: w }} />

export function BusinessPreview({ name, gstin, stateCode, logo, avatar }: { name: string; gstin: string; stateCode: string; logo: string | null; avatar: AvatarId }) {
  const shown = name.trim() || "Your business"
  return (
    <div className="grid w-full max-w-[360px] gap-4">
      <div className={cn(card, "flex overflow-hidden")}>
        <div className="grid w-[46%] content-start gap-3 border-r p-3">
          <div className="flex min-w-0 items-center gap-2">
            <WorkspaceAvatar name={shown} logo={logo} avatar={avatar} size={26} />
            <span className={cn("truncate text-[13px] font-semibold", !name.trim() && "text-muted-foreground")}>{shown}</span>
          </div>
          <span className="h-6 rounded-md border bg-muted/40" />
          {["70%", "55%", "62%", "48%"].map((w) => (
            <span key={w} className="flex items-center gap-2">
              <span className="size-3 rounded-[4px] bg-muted" />
              {bar(w)}
            </span>
          ))}
        </div>
        <div className="grid flex-1 content-start gap-2 p-3">
          {bar("60%", "h-2.5")}
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="flex items-center gap-2 border-b pb-2 last:border-0">
              <span className="size-3 rounded-full" style={{ background: AVATARS[AVATAR_IDS[(i * 3) % AVATAR_IDS.length]!] }} />
              {bar(`${80 - i * 9}%`)}
            </span>
          ))}
        </div>
      </div>

      <div className={cn(card, "grid gap-3 p-4")}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Tax invoice</p>
            <p className={cn("mt-1 truncate text-[15px] font-semibold", !name.trim() && "text-muted-foreground")}>{shown}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
              {gstin ? `GSTIN ${gstin}` : "GSTIN —"}
              {stateCode ? ` · ${stateName(stateCode)}` : ""}
            </p>
          </div>
          <WorkspaceAvatar name={shown} logo={logo} avatar={avatar} size={38} />
        </div>
        <div className="grid gap-1.5 border-t pt-3">
          {bar("72%")}
          {bar("54%")}
        </div>
      </div>
    </div>
  )
}

export function WorkPreview({ businessType, uses }: { businessType?: string; uses: string[] }) {
  const type = BUSINESS_TYPES.find((t) => t.id === businessType)
  return (
    <div className="flex max-w-[380px] flex-wrap justify-center gap-2">
      {type && (
        <span className="inline-flex h-9 items-center gap-2 rounded-full border border-brand/40 bg-background px-3.5 text-[13px] font-medium shadow-sm">
          <span className="size-3 rounded-full" style={{ background: AVATARS.brand }} />
          {type.label}
        </span>
      )}
      {USES.map((u, i) => {
        const on = uses.includes(u.id)
        return (
          <span
            key={u.id}
            className={cn("inline-flex h-9 items-center gap-2 rounded-full border bg-background px-3.5 text-[13px] shadow-sm transition-[opacity,transform] duration-300", on ? "opacity-100" : "opacity-35", i % 2 ? "translate-y-1" : "-translate-y-0.5")}
          >
            <span className="size-3 rounded-full" style={{ background: AVATARS[AVATAR_IDS[i % AVATAR_IDS.length]!] }} />
            {u.label}
            {on && <CheckIcon className="size-3 text-brand" />}
          </span>
        )
      })}
    </div>
  )
}

/** A QR-looking grid from the UPI ID (decorative: the real code is drawn on the invoice). */
function FauxQr({ seed }: { seed: string }) {
  let h = 2166136261
  for (const ch of seed || "upi") h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const n = 21
  const cells: [number, number][] = []
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const finder = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7)
      if (finder) continue
      h = Math.imul(h ^ (x * 31 + y), 2246822519) >>> 0
      if (h % 100 < 46) cells.push([x, y])
    }
  const finders = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ]
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="size-24 rounded-md bg-white p-1.5 text-neutral-900" shapeRendering="crispEdges">
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" />
      ))}
      {finders.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x! + 0.5} y={y! + 0.5} width="6" height="6" fill="none" stroke="currentColor" />
          <rect x={x! + 2} y={y! + 2} width="3" height="3" fill="currentColor" />
        </g>
      ))}
    </svg>
  )
}

export function PaymentPreview({ upiId, bank }: { upiId: string; bank: { holder: string; accountNumber: string; ifsc: string; bankName: string } | null }) {
  const masked = bank?.accountNumber ? `•••• ${bank.accountNumber.slice(-4)}` : "•••• ••••"
  return (
    <div className={cn(card, "grid gap-4 p-5")}>
      <div className="flex items-baseline justify-between border-b pb-3">
        <span className="text-[12px] text-muted-foreground">Total due</span>
        <span className="text-[22px] font-semibold tracking-[-0.02em] tabular-nums">₹12,500.00</span>
      </div>
      <div className="flex gap-4">
        <div className={cn("grid justify-items-center gap-1.5 transition-opacity", !upiId && "opacity-40")}>
          <FauxQr seed={upiId} />
          <span className="text-[10px] text-muted-foreground">Scan to pay by UPI</span>
        </div>
        <div className="grid min-w-0 content-start gap-2 text-[12px]">
          <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Pay to</p>
          <p className={cn("truncate font-medium", !upiId && "text-muted-foreground")}>{upiId || "yourname@bank"}</p>
          <div className={cn("grid gap-0.5 border-t pt-2 transition-opacity", !bank?.accountNumber && "opacity-40")}>
            <span className="truncate font-medium">{bank?.holder || "Account holder"}</span>
            <span className="text-muted-foreground tabular-nums">{masked}</span>
            <span className="text-muted-foreground tabular-nums">
              {bank?.ifsc || "IFSC"}
              {bank?.bankName ? ` · ${bank.bankName}` : ""}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function TeamPreview({ name, logo, avatar, invites }: { name: string; logo: string | null; avatar: AvatarId; invites: Invite[] }) {
  const slots = 6
  const r = 118
  return (
    <div className="relative size-[300px]">
      <span className="absolute inset-0 rounded-full border border-dashed" />
      <span className="absolute inset-[64px] rounded-full border" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <WorkspaceAvatar name={name || "P"} logo={logo} avatar={avatar} size={76} className="shadow-lg" />
      </div>
      {Array.from({ length: slots }).map((_, i) => {
        const a = (i / slots) * Math.PI * 2 - Math.PI / 2
        const inv = invites[i]
        return (
          <span
            key={i}
            className={cn(
              "absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[13px] font-semibold transition-all duration-300",
              inv ? "text-white shadow-md ring-2 ring-background [text-shadow:0_1px_2px_rgb(0_0_0/0.25)]" : "border border-dashed bg-background text-muted-foreground"
            )}
            style={{ left: 150 + Math.cos(a) * r, top: 150 + Math.sin(a) * r, background: inv ? AVATARS[AVATAR_IDS[(i * 2 + 1) % AVATAR_IDS.length]!] : undefined }}
            title={inv?.email}
          >
            {inv ? initialOf(inv.email) : <PlusIcon className="size-3.5" />}
          </span>
        )
      })}
    </div>
  )
}

export function PlanPreview({ title, price, per, lines, pro }: { title: string; price: string; per: string; lines: string[]; pro: boolean }) {
  return (
    <div className="relative w-full max-w-[330px]">
      <span className="absolute inset-x-5 -bottom-3 h-10 rounded-2xl border bg-background/60" />
      <span className="absolute inset-x-2.5 -bottom-1.5 h-10 rounded-2xl border bg-background/80" />
      <div className={cn(card, "relative grid gap-4 p-6")}>
        <div className="flex items-center justify-between">
          <span className="text-[13px] text-muted-foreground">{title}</span>
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", pro ? "bg-amber-400 text-amber-950" : "bg-muted text-muted-foreground")}>{pro ? "Pro" : "Free"}</span>
        </div>
        <p className="flex items-baseline gap-1.5">
          <span className="text-[34px] leading-none font-semibold tracking-[-0.03em] tabular-nums">{price}</span>
          <span className="text-[13px] text-muted-foreground">{per}</span>
        </p>
        <ul className="grid gap-2">
          {lines.map((l) => (
            <li key={l} className="flex items-start gap-2 text-[13px]">
              <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <CheckIcon className="size-2.5" />
              </span>
              {l}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
