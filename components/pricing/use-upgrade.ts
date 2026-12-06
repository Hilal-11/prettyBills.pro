"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { useOptionalDashboardUI } from "@/components/dashboard/dashboard-ui"
import { upgradeHref } from "@/lib/pricing"

import type { UpgradeFeature } from "./upgrade-dialog"

/**
 * "Show me Pro": the upgrade dialog where you are (inside the app), or
 * /pricing from pages outside it. `from` is where /pricing sends you back to.
 */
export function useUpgrade() {
  const ui = useOptionalDashboardUI()
  const router = useRouter()
  return React.useCallback(
    (feature: UpgradeFeature = "plan", from?: string) => {
      if (ui) ui.openUpgrade(feature)
      else router.push(upgradeHref("email", from))
    },
    [ui, router]
  )
}
