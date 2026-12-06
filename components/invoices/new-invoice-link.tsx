"use client"

import * as React from "react"
import Link from "next/link"

import { useOptionalDashboardUI } from "@/components/dashboard/dashboard-ui"
import { useUserScope } from "@/lib/client/scope"

/**
 * A "New invoice" link. Signed in, a plain click opens the New invoice dialog
 * (customer, document, design) first; guests, new-tab clicks and pages
 * outside the app still go straight to /create.
 */
export function NewInvoiceLink({ clientId, className, children, onOpen, ...props }: Omit<React.ComponentProps<typeof Link>, "href"> & { clientId?: string; onOpen?: () => void }) {
  const ui = useOptionalDashboardUI()
  const uid = useUserScope()
  return (
    <Link
      href={clientId ? `/create?client=${encodeURIComponent(clientId)}` : "/create"}
      className={className}
      {...props}
      onClick={(e) => {
        props.onClick?.(e)
        if (e.defaultPrevented || !ui || !uid || uid === "guest" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        e.preventDefault()
        onOpen?.()
        ui.openNewInvoice({ clientId })
      }}
    >
      {children}
    </Link>
  )
}
