"use client"

import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import { MinusIcon, MousePointerClickIcon, PlusIcon, ScanIcon, XIcon } from "lucide-react"
import { cn } from "cn"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { InvoiceDocument } from "@/components/landing/invoice-document"
import { PAGE, resolveDesign } from "@/lib/invoice/design"
import { editKind, readPath, writePath, type EditKind } from "@/lib/invoice/paths"
import { DEFAULT_TEMPLATE_ID, templateMeta } from "@/lib/invoice/templates"
import type { SectionId } from "@/lib/invoice/validate"
import { ease } from "@/lib/motion"

import type { EditorApi } from "./use-editor"

const MIN = 0.25
const MAX = 3
const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]
/** Opens at 100% (true size); fit only shrinks the page when the canvas is narrower. Zoom in by hand for more. */
const FIT_MAX = 1
const GUTTER = 40
const HINT_KEY = "pb.editor.inlineHint"

const REGION_TO_SECTION: Record<string, SectionId> = {
  business: "business",
  client: "client",
  details: "details",
  items: "items",
  tax: "tax",
  payment: "payment",
  notes: "notes",
  signature: "signature",
  more: "more",
}

const clamp = (n: number) => Math.min(MAX, Math.max(MIN, n))

type Editing = {
  path: string
  kind: EditKind
  value: string
  placeholder: string
  box: { top: number; left: number; width: number; height: number }
  style: React.CSSProperties
}

/**
 * The invoice on a canvas. Click a region to open it in the panel; double-click
 * text to edit it in place. Zoom with the floating controls, Ctrl/⌘ + scroll,
 * or Shift+1 (fit) / Shift+0 (100%).
 */
export function Preview({ ed, interactive = true, className, overlay }: { ed: EditorApi; interactive?: boolean; className?: string; overlay?: React.ReactNode }) {
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const pageRef = React.useRef<HTMLDivElement>(null)
  const [fit, setFit] = React.useState(true)
  const [manual, setManual] = React.useState(1)
  const [available, setAvailable] = React.useState(0)
  const [editing, setEditing] = React.useState<Editing | null>(null)
  const [hint, setHint] = React.useState(false)
  const clickTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const anchor = React.useRef<{ x: number; y: number; ratio: number } | null>(null)

  const meta = templateMeta(ed.invoice.templateId)
  const receipt = meta.size === "80mm"
  const folio = (ed.invoice.templateId || DEFAULT_TEMPLATE_ID) === DEFAULT_TEMPLATE_ID
  const pageWidth = receipt ? 420 : folio ? (PAGE[resolveDesign(ed.invoice).pageSize] ?? PAGE.a4).width : PAGE.a4.width
  const fitScale = available ? clamp(Math.min(FIT_MAX, (available - GUTTER * 2) / pageWidth)) : 1
  const scale = fit ? fitScale : manual
  const editable = interactive && !ed.locked

  // canvas width, for fit-to-width
  React.useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setAvailable(el.clientWidth))
    ro.observe(el)
    setAvailable(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  React.useEffect(() => {
    if (!interactive) return
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is client-only
      setHint(localStorage.getItem(HINT_KEY) !== "1")
    } catch {}
  }, [interactive])

  const zoomTo = React.useCallback(
    (next: number, at?: { x: number; y: number }) => {
      const el = scrollRef.current
      const target = clamp(next)
      if (el) {
        // keep the point under the cursor (or the centre) where it is
        const x = at?.x ?? el.clientWidth / 2
        const y = at?.y ?? el.clientHeight / 2
        anchor.current = { x, y, ratio: target / scale }
      }
      setFit(false)
      setManual(target)
    },
    [scale]
  )

  React.useLayoutEffect(() => {
    const el = scrollRef.current
    const a = anchor.current
    if (!el || !a) return
    anchor.current = null
    el.scrollLeft = (el.scrollLeft + a.x) * a.ratio - a.x
    el.scrollTop = (el.scrollTop + a.y) * a.ratio - a.y
  }, [scale])

  const step = React.useCallback(
    (dir: 1 | -1) => {
      const next = dir > 0 ? STEPS.find((s) => s > scale + 0.001) : [...STEPS].reverse().find((s) => s < scale - 0.001)
      zoomTo(next ?? (dir > 0 ? MAX : MIN))
    },
    [scale, zoomTo]
  )

  // Ctrl/⌘ + wheel (and trackpad pinch) zooms the canvas, not the page
  React.useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomTo(scale * Math.exp(-e.deltaY * 0.0022), { x: e.clientX - r.left, y: e.clientY - r.top })
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [scale, zoomTo])

  // Shift+1 fit, Shift+0 100%, Ctrl/⌘ +/- while the pointer is over the canvas
  const hovered = React.useRef(false)
  React.useEffect(() => {
    if (!interactive) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.code === "Digit1" || e.code === "Digit0")) {
        e.preventDefault()
        if (e.code === "Digit1") setFit(true)
        else zoomTo(1)
      } else if ((e.ctrlKey || e.metaKey) && hovered.current && (e.key === "=" || e.key === "+" || e.key === "-")) {
        e.preventDefault()
        step(e.key === "-" ? -1 : 1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [interactive, step, zoomTo])

  /* ------------------------------ click & edit ----------------------------- */

  function onClick(e: React.MouseEvent) {
    if (!interactive || editing) return
    const target = e.target as HTMLElement
    const el = target.closest<HTMLElement>("[data-region]")
    if (!el) return
    const section = REGION_TO_SECTION[el.dataset.region ?? ""]
    if (!section) return
    const itemId = target.closest<HTMLElement>("[data-item]")?.dataset.item
    // wait: a second click makes it a double-click (edit in place) instead
    if (clickTimer.current) clearTimeout(clickTimer.current)
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null
      if (ed.view === "preview") ed.setView("both")
      ed.focusSection(section, itemId ? `items.${itemId}.name` : undefined)
    }, 260)
  }

  const open = React.useCallback(
    (el: HTMLElement) => {
      const page = pageRef.current
      const path = el.dataset.edit
      if (!page || !path) return false
      const p = page.getBoundingClientRect()
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const paper = getComputedStyle(el.closest("article") ?? page).backgroundColor
      const kind = editKind(path)
      const align = alignmentOf(el)
      const pad = 6
      const width = Math.min(kind === "multiline" ? Math.max(r.width + pad * 2, 220) : Math.max(r.width + 28, 96), p.width - 8)
      let left = align === "right" ? r.right - p.left - width + pad : align === "center" ? r.left - p.left - (width - r.width) / 2 : r.left - p.left - pad
      left = Math.max(4, Math.min(left, p.width - width - 4))
      setEditing({
        path,
        kind,
        value: readPath(ed.invoice, path),
        placeholder: el.textContent?.trim() ?? "",
        box: { top: r.top - p.top - 3, left, width, height: r.height + 6 },
        style: {
          fontFamily: cs.fontFamily,
          fontSize: cs.fontSize,
          fontWeight: cs.fontWeight as React.CSSProperties["fontWeight"],
          lineHeight: cs.lineHeight,
          letterSpacing: cs.letterSpacing,
          textTransform: cs.textTransform as React.CSSProperties["textTransform"],
          color: cs.color,
          backgroundColor: paper,
          direction: cs.direction as React.CSSProperties["direction"],
          textAlign: align,
        },
      })
      return true
    },
    [ed.invoice]
  )

  function onDoubleClick(e: React.MouseEvent) {
    if (clickTimer.current) {
      clearTimeout(clickTimer.current)
      clickTimer.current = null
    }
    if (!editable) return
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-edit]")
    if (!el || !open(el)) return
    e.preventDefault()
    window.getSelection()?.removeAllRanges()
    if (hint) {
      setHint(false)
      try {
        localStorage.setItem(HINT_KEY, "1")
      } catch {}
    }
  }

  const commit = React.useCallback(
    (value: string, move?: 1 | -1) => {
      const current = editing
      setEditing(null)
      if (!current) return
      if (value !== current.value) ed.update((d) => void writePath(d, current.path, value), `inline:${current.path}`)
      if (!move) return
      // Tab / Shift+Tab: on to the next editable text once the page re-renders
      requestAnimationFrame(() => {
        const nodes = Array.from(pageRef.current?.querySelectorAll<HTMLElement>("[data-edit]") ?? [])
        const i = nodes.findIndex((n) => n.dataset.edit === current.path)
        const next = nodes[i + move]
        if (next) open(next)
      })
    },
    [editing, ed, open]
  )

  // zooming or switching template closes the editor (its box no longer lines up)
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the overlay is positioned for the old layout
    setEditing(null)
  }, [scale, ed.invoice.templateId])

  return (
    <div
      className={cn("relative h-full min-h-0 overflow-hidden", className)}
      onPointerEnter={() => (hovered.current = true)}
      onPointerLeave={() => (hovered.current = false)}
    >
      <div
        ref={scrollRef}
        className="absolute inset-0 overflow-auto overscroll-contain bg-[#f5f5f5] bg-[radial-gradient(circle,rgb(0_0_0/0.08)_1px,transparent_1.2px)] bg-size-[18px_18px] dark:bg-[#0a0a0a] dark:bg-[radial-gradient(circle,rgb(255_255_255/0.08)_1px,transparent_1.2px)]"
      >
        <div className="flex min-h-full w-max min-w-full justify-center pt-16 pb-28" style={{ paddingInline: GUTTER }}>
          <div ref={pageRef} className="relative shrink-0" style={{ width: pageWidth * scale }}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`${ed.invoice.templateId}-${ed.invoice.pageColor}`}
                initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -6, filter: "blur(6px)" }}
                transition={{ duration: 0.35, ease }}
                onClick={onClick}
                onDoubleClick={onDoubleClick}
                data-highlight={ed.highlight ?? undefined}
                className={cn(
                  "overflow-hidden rounded-[3px] shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_1px_2px_rgb(0_0_0/0.06),0_24px_60px_-20px_rgb(0_0_0/0.35)]",
                  interactive && "pb-linkable",
                  editable && "pb-editable",
                  editing && "pb-editing"
                )}
              >
                <InvoiceDocument invoice={ed.invoice} fill />
              </motion.div>
            </AnimatePresence>
            {editing && <InlineEditor key={editing.path} editing={editing} onCommit={commit} onCancel={() => setEditing(null)} />}
          </div>
        </div>
      </div>

      {overlay}

      <ZoomControls
        below={ed.view === "preview" && interactive}
        scale={scale}
        fit={fit}
        onIn={() => step(1)}
        onOut={() => step(-1)}
        onFit={() => setFit(true)}
        onReset={() => zoomTo(1)}
        info={`${meta.name} · ${receipt ? "80 mm" : folio && resolveDesign(ed.invoice).pageSize === "letter" ? "Letter" : "A4"}`}
      />

      <AnimatePresence>
        {hint && editable && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.25, ease }}
            className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-background/90 py-1.5 pr-1.5 pl-3 text-xs text-foreground/80 shadow-lg backdrop-blur"
          >
            <MousePointerClickIcon className="size-3.5 text-brand" />
            <span>
              <b className="font-semibold text-foreground">Double-click</b> any text on the invoice to edit it
            </span>
            <button
              type="button"
              aria-label="Dismiss tip"
              onClick={() => {
                setHint(false)
                try {
                  localStorage.setItem(HINT_KEY, "1")
                } catch {}
              }}
              className="grid size-5 place-items-center rounded-full text-foreground/60 hover:bg-muted hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* -------------------------------- in-place editor -------------------------------- */

/** Where text sits physically (for anchoring the editor), from the nearest block's text-align. */
function alignmentOf(el: HTMLElement): "left" | "right" | "center" {
  for (let n: HTMLElement | null = el; n && n.tagName !== "ARTICLE"; n = n.parentElement) {
    const cs = getComputedStyle(n)
    if (cs.display === "inline") continue
    const a = cs.textAlign
    const rtl = cs.direction === "rtl"
    if (a === "center") return "center"
    if (a === "right" || (a === "end" && !rtl) || ((a === "start" || a === "-webkit-auto") && rtl)) return "right"
    return "left"
  }
  return "left"
}

function InlineEditor({ editing, onCommit, onCancel }: { editing: Editing; onCommit: (value: string, move?: 1 | -1) => void; onCancel: () => void }) {
  const [value, setValue] = React.useState(editing.value)
  const ref = React.useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const done = React.useRef(false)
  const multiline = editing.kind === "multiline"
  const numeric = editing.kind === "number" || editing.kind === "money"

  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus({ preventScroll: true })
    el.select()
    if (multiline) {
      el.style.height = "auto"
      el.style.height = `${Math.max(el.scrollHeight, editing.box.height)}px`
    }
  }, [multiline, editing.box.height])

  const finish = (move?: 1 | -1) => {
    if (done.current) return
    done.current = true
    onCommit(value, move)
  }

  const shared = {
    ref,
    value,
    placeholder: editing.placeholder,
    "aria-label": "Edit text",
    spellCheck: !numeric,
    inputMode: numeric ? ("decimal" as const) : undefined,
    onBlur: () => finish(),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        done.current = true
        onCancel()
      } else if (e.key === "Tab") {
        e.preventDefault()
        finish(e.shiftKey ? -1 : 1)
      } else if (e.key === "Enter" && (!multiline || e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        finish()
      }
    },
    style: { ...editing.style, width: editing.box.width, minHeight: editing.box.height },
    className:
      "m-0 block resize-none rounded-[3px] border-0 px-[5px] py-[2px] shadow-[0_0_0_2px_var(--brand),0_8px_24px_-6px_rgb(0_0_0/0.35)] outline-none selection:bg-brand/25 placeholder:opacity-40",
  }

  return (
    <div className="absolute z-20" style={{ top: editing.box.top, left: editing.box.left }}>
      {multiline ? (
        <textarea
          {...shared}
          rows={1}
          onChange={(e) => {
            setValue(e.target.value)
            e.target.style.height = "auto"
            e.target.style.height = `${e.target.scrollHeight}px`
          }}
        />
      ) : (
        <input {...shared} onChange={(e) => setValue(e.target.value)} />
      )}
      <span className="pointer-events-none absolute top-full left-0 mt-1.5 rounded bg-foreground px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap text-background shadow">
        {multiline ? "Ctrl+Enter to save" : "Enter to save"} · Esc to cancel · Tab for next
      </span>
    </div>
  )
}

/* ---------------------------------- zoom controls --------------------------------- */

function ZoomControls({ scale, fit, below, onIn, onOut, onFit, onReset, info }: { scale: number; fit: boolean; below?: boolean; onIn: () => void; onOut: () => void; onFit: () => void; onReset: () => void; info: string }) {
  const btn = "grid size-8 place-items-center rounded-lg text-foreground/75 transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40"
  return (
    <div className={cn("absolute right-3 z-10 flex flex-col items-center gap-0.5 rounded-xl border bg-background/90 p-1 shadow-lg backdrop-blur", below ? "top-14" : "top-3")}>
      <Tooltip>
        <TooltipTrigger render={<button type="button" className={btn} aria-label="Zoom in" disabled={scale >= MAX} onClick={onIn} />}>
          <PlusIcon className="size-4" />
        </TooltipTrigger>
        <TooltipContent side="left">Zoom in · Ctrl + scroll</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger render={<button type="button" onClick={onReset} className="h-6 w-8 rounded-md text-[10px] font-semibold text-foreground/70 tabular-nums hover:bg-muted hover:text-foreground" aria-label="Reset zoom to 100%" />}>
          {Math.round(scale * 100)}%
        </TooltipTrigger>
        <TooltipContent side="left">
          {info} · Reset to 100% (Shift+0)
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger render={<button type="button" className={btn} aria-label="Zoom out" disabled={scale <= MIN} onClick={onOut} />}>
          <MinusIcon className="size-4" />
        </TooltipTrigger>
        <TooltipContent side="left">Zoom out</TooltipContent>
      </Tooltip>
      <div className="my-0.5 h-px w-5 bg-border" />
      <Tooltip>
        <TooltipTrigger render={<button type="button" className={cn(btn, fit && "bg-muted text-foreground")} aria-label="Fit to width" aria-pressed={fit} onClick={onFit} />}>
          <ScanIcon className="size-4" />
        </TooltipTrigger>
        <TooltipContent side="left">Fit to width · Shift+1</TooltipContent>
      </Tooltip>
    </div>
  )
}
