"use client"

import { motion } from "motion/react"
import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { useTheme, type ThemeMode } from "@/hooks/use-theme"

/** Light/dark switch. Icons spin-swap via CSS; the page cross-fades where View Transitions exist. */
export function ThemeToggle({ className }: { className?: string }) {
  const { toggle } = useTheme()
  return (
    <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label="Toggle theme" className={cn("relative", className)}>
      <SunIcon className="scale-100 rotate-0 transition-transform duration-300 dark:scale-0 dark:-rotate-90" />
      <MoonIcon className="absolute scale-0 rotate-90 transition-transform duration-300 dark:scale-100 dark:rotate-0" />
    </Button>
  )
}

const MODES: [ThemeMode, LucideIcon, string][] = [
  ["system", MonitorIcon, "System"],
  ["light", SunIcon, "Light"],
  ["dark", MoonIcon, "Dark"],
]

/** System / light / dark, as a small segmented control; the highlight slides to the chosen one. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { mode, setMode } = useTheme()
  return (
    <div role="radiogroup" aria-label="Theme" className={cn("flex items-center gap-0.5 rounded-full border bg-muted/40 p-0.5", className)}>
      {MODES.map(([m, Icon, label]) => {
        const on = mode === m
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            onClick={() => setMode(m)}
            className="relative grid size-7 place-items-center rounded-full text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:text-foreground"
          >
            {on && <motion.span layoutId="footer-theme" className="absolute inset-0 rounded-full bg-background shadow-xs ring-1 ring-border" transition={{ type: "spring", bounce: 0.15, duration: 0.4 }} />}
            <Icon className="relative size-3.5" />
          </button>
        )
      })}
    </div>
  )
}
