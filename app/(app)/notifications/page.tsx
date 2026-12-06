import { Suspense } from "react"
import type { Metadata } from "next"

import { PageShell } from "@/components/app/page-shell"
import { NotificationsPage, NotificationsPageSkeleton } from "@/components/notifications/notifications-page"

export const metadata: Metadata = { title: "Notifications" }

/**
 * Everything the bell shows, with filters and history. The list loads in the
 * browser (the same cache as the bell, so marking read updates both).
 */
export default function Page() {
  return (
    <PageShell crumbs={[{ label: "Notifications" }]}>
      <Suspense fallback={<NotificationsPageSkeleton />}>
        <NotificationsPage />
      </Suspense>
    </PageShell>
  )
}
