import Link from "next/link"
import { cn } from "cn"

import { AGEING, type AgeingKey } from "@/lib/billing/balances"
import { formatINR } from "@/lib/billing/money"

/** Lightest for not-yet-due, darkest for 90+: the later, the louder. */
export const AGE_COLOR: Record<AgeingKey, string> = {
  current: "bg-[#f4c4a8] dark:bg-[#f0b796]",
  d30: "bg-[#ec8b5c]",
  d60: "bg-[#d9590f]",
  d90: "bg-[#a8400b]",
  d90p: "bg-[#6e2608] dark:bg-[#8a3410]",
}

export const AGE_LABEL: Record<AgeingKey, string> = { current: "Current", d30: "1–30 days", d60: "31–60 days", d90: "61–90 days", d90p: "90+ days" }

/**
 * "Receivables by age": one stacked bar, then the five buckets with their
 * amounts. Each bucket can link somewhere (Balances filters by it); the
 * active one stays bright while the rest fade.
 */
export function AgeingBar({
  ageing,
  title = "Receivables by age",
  hrefFor,
  active,
  className,
}: {
  ageing: Record<AgeingKey, { amount: number; count: number }>
  title?: string
  hrefFor?: (key: AgeingKey) => string
  active?: AgeingKey | null
  className?: string
}) {
  const total = AGEING.reduce((s, a) => s + ageing[a.key].amount, 0)
  return (
    <section aria-label={title} className={cn("shrink-0 border-b px-4 py-3", className)}>
      <h2 className="text-xs text-muted-foreground">{title}</h2>
      <div className="mt-2.5 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={AGEING.map((a) => `${AGE_LABEL[a.key]} ${formatINR(ageing[a.key].amount, { decimals: false })}`).join(", ")}>
        {total > 0 &&
          AGEING.filter((a) => ageing[a.key].amount > 0).map((a) => (
            <span
              key={a.key}
              style={{ width: `${(ageing[a.key].amount / total) * 100}%` }}
              className={cn("h-full min-w-1 transition-opacity first:rounded-l-full last:rounded-r-full", AGE_COLOR[a.key], active && active !== a.key && "opacity-30")}
            />
          ))}
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5">
        {AGEING.map((a) => {
          const b = ageing[a.key]
          const body = (
            <>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className={cn("size-2 rounded-[2px]", AGE_COLOR[a.key])} />
                {AGE_LABEL[a.key]}
                {b.count > 0 && <span className="text-[11px] text-muted-foreground/70 tabular-nums">· {b.count}</span>}
              </span>
              <span className={cn("text-[15px] font-semibold tabular-nums", !b.amount && "text-muted-foreground/60")}>{formatINR(b.amount, { decimals: false })}</span>
            </>
          )
          const on = active === a.key
          return (
            <li key={a.key} className={cn("min-w-0", active && !on && "opacity-55")}>
              {hrefFor ? (
                <Link
                  href={hrefFor(a.key)}
                  scroll={false}
                  aria-current={on ? "true" : undefined}
                  title={on ? "Show every age" : `Only ${AGE_LABEL[a.key].toLowerCase()}`}
                  className={cn("-mx-1.5 grid rounded-md px-1.5 py-0.5 transition-colors hover:bg-muted/60", on && "bg-muted/70 ring-1 ring-border")}
                >
                  {body}
                </Link>
              ) : (
                <span className="grid">{body}</span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
