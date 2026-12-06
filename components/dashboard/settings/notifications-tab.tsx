"use client"

import * as React from "react"
import { motion } from "motion/react"
import { BellIcon, MailIcon, MonitorIcon } from "lucide-react"
import { cn } from "cn"

import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { fetchNotificationSettings, saveNotificationSettings, type NotificationSettings } from "@/lib/client/notifications"
import { DEFAULT_PREFS, GROUPS, KINDS, kindsIn, type EmailTiming, type NotificationKind, type NotificationPrefs } from "@/lib/notifications/kinds"
import { spring } from "@/lib/motion"

import { GuestCard, Group, SavedTick, TabHeader, useSavedFlash } from "./ui"
import type { Account } from "./use-account"

export function NotificationsTab({ account }: { account: Account }) {
  return (
    <>
      <TabHeader title="Notifications" description="Choose what you hear about: in the app (the bell) and by email." />
      {account.status === "user" ? (
        <Loader />
      ) : account.status === "guest" ? (
        <GuestCard icon={BellIcon} title="Know when clients open your invoices" body="Log in and you'll hear when an invoice is opened, a quote is accepted or declined, and when payments fall due." />
      ) : (
        <Skeleton className="h-72 w-full rounded-lg" />
      )}
    </>
  )
}

function Loader() {
  const [state, setState] = React.useState<{ status: "loading" } | { status: "error" } | { status: "ready"; settings: NotificationSettings }>({ status: "loading" })
  React.useEffect(() => {
    let live = true
    fetchNotificationSettings().then((s) => live && setState(s ? { status: "ready", settings: s } : { status: "error" }))
    return () => {
      live = false
    }
  }, [])
  if (state.status === "loading")
    return (
      <div className="grid gap-6">
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-56 w-full rounded-lg" />
      </div>
    )
  if (state.status === "error") return <p className="rounded-lg border bg-background px-4 py-6 text-center text-[13px] text-muted-foreground">Couldn&apos;t load your notification settings. Check your connection and open Settings again.</p>
  return <Editor initial={state.settings} />
}

const TIMINGS: { value: EmailTiming; label: string }[] = [
  { value: "instant", label: "As it happens" },
  { value: "daily", label: "Daily summary" },
  { value: "off", label: "Off" },
]

/** Every change saves at once (a moment later, so quick flips are one request). */
function Editor({ initial }: { initial: NotificationSettings }) {
  const [prefs, setPrefs] = React.useState<NotificationPrefs>(initial.prefs)
  const [saved, flash] = useSavedFlash()
  const [error, setError] = React.useState<string | null>(null)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = React.useRef(prefs)

  const update = (next: NotificationPrefs) => {
    setPrefs(next)
    latest.current = next
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      try {
        await saveNotificationSettings(latest.current)
        setError(null)
        flash()
      } catch (e) {
        setError((e as Error).message)
      }
    }, 350)
  }
  React.useEffect(
    () => () => {
      // closing settings mid-wait still saves
      if (timer.current) {
        clearTimeout(timer.current)
        void saveNotificationSettings(latest.current).catch(() => {})
      }
    },
    []
  )

  const setKind = (k: NotificationKind, patch: Partial<{ app: boolean; email: boolean }>) => update({ ...prefs, kinds: { ...prefs.kinds, [k]: { ...prefs.kinds[k], ...patch } } })
  const emailOff = prefs.email === "off"
  const isDefault = JSON.stringify(prefs) === JSON.stringify(DEFAULT_PREFS)

  return (
    <>
      <Group
        title="Email"
        description={
          <>
            Sent to <span className="font-medium text-foreground">{initial.email || "your account email"}</span>, the address you log in with.
          </>
        }
      >
        <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid gap-0.5">
            <p className="text-[13px] font-medium">When to email you</p>
            <p className="text-xs text-muted-foreground">
              {prefs.email === "instant" ? "Right away for client activity; due dates arrive with the 9 AM check." : prefs.email === "daily" ? "One email around 9 AM with everything you haven't seen in the app." : "No emails. You'll still see everything in the app."}
            </p>
          </div>
          <div role="radiogroup" aria-label="When to email you" className="inline-flex shrink-0 self-start rounded-lg border bg-muted/50 p-0.5 sm:self-auto">
            {TIMINGS.map((t) => {
              const on = prefs.email === t.value
              return (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => update({ ...prefs, email: t.value })}
                  className={cn("relative isolate rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50", on ? "text-foreground" : "text-foreground/60 hover:text-foreground")}
                >
                  {on && <motion.span layoutId="notify-timing" transition={spring} className="absolute inset-0 -z-10 rounded-md border bg-background shadow-xs" />}
                  {t.label}
                </button>
              )
            })}
          </div>
        </div>
        {!initial.emailReady && <p className="bg-amber-500/8 px-4 py-2 text-xs text-amber-700 dark:text-amber-400">Email isn&apos;t set up on this server yet, so only in-app notifications will arrive.</p>}
      </Group>

      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold">What you hear about</p>
        <span className="flex items-center gap-3">
          <SavedTick show={saved} />
          {!isDefault && (
            <button type="button" onClick={() => update(DEFAULT_PREFS)} className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
              Reset to defaults
            </button>
          )}
        </span>
      </div>
      {error && <p className="mb-2 text-xs text-destructive">{error}</p>}

      {GROUPS.map((g) => (
        <Group key={g.id} className="mb-4">
          <div className="flex items-center gap-3 bg-muted/30 px-4 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">{g.label}</p>
              <p className="text-[11px] text-muted-foreground">{g.hint}</p>
            </div>
            <ColumnHead icon={MonitorIcon} label="In app" />
            <ColumnHead icon={MailIcon} label="Email" />
          </div>
          {kindsIn(g.id).map((k) => (
            <div key={k} className="flex items-center gap-3 px-4 py-3">
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="text-[13px] font-medium">{KINDS[k].label}</p>
                <p className="text-xs text-muted-foreground">{KINDS[k].hint}</p>
              </div>
              <Cell>
                <Switch checked={prefs.kinds[k].app} onCheckedChange={(v) => setKind(k, { app: v })} aria-label={`${KINDS[k].label}: in app`} />
              </Cell>
              <Cell>
                <Switch checked={prefs.kinds[k].email && !emailOff} disabled={emailOff} onCheckedChange={(v) => setKind(k, { email: v })} aria-label={`${KINDS[k].label}: email`} />
              </Cell>
            </div>
          ))}
        </Group>
      ))}
    </>
  )
}

function ColumnHead({ icon: Icon, label }: { icon: typeof MailIcon; label: string }) {
  return (
    <span className="flex w-14 shrink-0 flex-col items-center gap-0.5 text-[10px] font-medium text-muted-foreground uppercase">
      <Icon className="size-3.5" />
      {label}
    </span>
  )
}

function Cell({ children }: { children: React.ReactNode }) {
  return <span className="flex w-14 shrink-0 justify-center">{children}</span>
}
