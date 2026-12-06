"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { RefreshCwIcon } from "lucide-react"
import { cn } from "cn"

import { useDashboardUI, type SettingsTab } from "@/components/dashboard/dashboard-ui"
import { Button } from "@/components/ui/button"
import type { SetupStep } from "@/lib/onboarding"

/** Re-reads the page's data from the server without a full reload. */
export function RefreshButton() {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  return (
    <Button variant="outline" className="h-8 gap-1.5 px-3 text-[13px]" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      <RefreshCwIcon className={cn(pending && "animate-spin")} /> <span className="hidden sm:inline">Refresh</span>
    </Button>
  )
}

/** Opens the Settings dialog at a tab, from server-rendered pages. */
export function OpenSettings({ tab, children, className }: { tab: SettingsTab; children: React.ReactNode; className?: string }) {
  const ui = useDashboardUI()
  return (
    <button type="button" onClick={() => ui.openSettings(tab)} className={className}>
      {children}
    </button>
  )
}

/** Opens the workspace setup wizard (at a step), from server-rendered pages. */
export function OpenSetup({ step, children, className }: { step?: SetupStep; children: React.ReactNode; className?: string }) {
  const ui = useDashboardUI()
  return (
    <button type="button" onClick={() => ui.openSetup(step)} className={className}>
      {children}
    </button>
  )
}

/**
 * Opens the setup wizard once, on a new account's first visit to the
 * dashboard. The server decides whether it's due (components/onboarding);
 * this tab remembers it was shown, so navigating back doesn't reopen it.
 */
export function SetupAutoOpen() {
  const ui = useDashboardUI()
  React.useEffect(() => {
    const key = "pb-setup-shown"
    const seen = () => {
      try {
        return !!sessionStorage.getItem(key)
      } catch {
        return false
      }
    }
    if (seen()) return
    // marked when it actually opens, so a cancelled first effect (Strict Mode) doesn't skip it
    const t = setTimeout(() => {
      try {
        sessionStorage.setItem(key, "1")
      } catch {
        // storage blocked: it opens once per visit instead
      }
      ui.openSetup()
    }, 350)
    return () => clearTimeout(t)
  }, [ui])
  return null
}
