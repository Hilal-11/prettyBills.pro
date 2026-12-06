"use client"

import Link from "next/link"

import { useOptionalDashboardUI } from "@/components/dashboard/dashboard-ui"

/** "See plans": the upgrade dialog for signed-in people in the app; /pricing for guests (they sign up there). */
export function UpgradeButton({ signedIn, className, children }: { signedIn: boolean; className?: string; children: React.ReactNode }) {
  const ui = useOptionalDashboardUI()
  if (!signedIn || !ui)
    return (
      <Link href="/pricing" className={className}>
        {children}
      </Link>
    )
  return (
    <button type="button" onClick={() => ui.openUpgrade()} className={className}>
      {children}
    </button>
  )
}
