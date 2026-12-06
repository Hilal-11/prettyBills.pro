import { Skeleton } from "@/components/ui/skeleton"

/**
 * Placeholder with the editor's layout while it loads. A plain component (no
 * "use client"), so server pages can use it as a Suspense fallback.
 */
export function WorkspaceSkeleton() {
  return (
    <div className="grid h-full flex-1 grid-cols-1 lg:grid-cols-[62fr_38fr]" aria-busy="true" aria-label="Loading invoice">
      <div className="relative hidden bg-[#f5f5f5] px-10 pt-16 lg:block dark:bg-[#0a0a0a]">
        <Skeleton className="absolute top-3 left-3 h-10 w-72 rounded-xl" />
        <Skeleton className="mx-auto aspect-[1/1.41] w-full max-w-[720px] rounded-[3px]" />
      </div>
      <div className="flex flex-col lg:border-l">
        <div className="flex h-12 items-center gap-2 border-b px-3">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 w-16" />
          <Skeleton className="ml-auto h-8 w-16" />
        </div>
        <div className="border-b px-3 py-2">
          <Skeleton className="h-8 w-full" />
        </div>
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </div>
  )
}
