import { cn } from "cn"

/**
 * The hero backdrop: a half circle of pixel grain hanging from the top
 * centre, with soft rays fanning out of it. All of it is built once, here,
 * from a fixed seed (same markup on every render, no client JS):
 *
 *  - a faint grid of 3px squares (the "paper"),
 *  - scattered darker squares (grain), in four strengths,
 *  - rays: denser squares showing only through a conic mask,
 *  - the whole thing masked to a half circle that fades at its rim.
 *
 * Squares use currentColor, so it follows the theme (dark squares on light,
 * light on dark).
 */

const CELL = 4 // grid pitch, px
const PX = 3 // square size, px
const TILE = 40 // cells per tile side → a 160px tile

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const square = (x: number, y: number) => `M${x * CELL} ${y * CELL}h${PX}v${PX}h-${PX}z`

/** Grain: one path per strength, so the tile stays a few KB. */
const GRAIN: { d: string; opacity: number }[] = (() => {
  const rand = mulberry32(20261206)
  const paths = ["", "", "", ""]
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const r = rand()
      const level = r < 0.6 ? -1 : r < 0.82 ? 0 : r < 0.93 ? 1 : r < 0.985 ? 2 : 3
      if (level >= 0) paths[level] += square(x, y)
    }
  return paths.map((d, i) => ({ d, opacity: [0.035, 0.06, 0.1, 0.16][i] }))
})()

/**
 * Rays: soft-edged wedges all the way round, so they can turn without a gap
 * (only the lower half ever shows). Same stops for both ray layers.
 */
const RAY_STOPS: string = (() => {
  const rand = mulberry32(7)
  const stops: string[] = ["transparent 0deg"]
  let a = 0
  while (a < 350) {
    const gap = 3.5 + rand() * 6
    const half = Math.min(gap / 2 - 0.4, 0.5 + rand() * 2.4)
    const at = a + gap / 2
    const strength = (0.35 + rand() * 0.65).toFixed(2)
    stops.push(`transparent ${(at - half).toFixed(2)}deg`, `rgb(0 0 0 / ${strength}) ${at.toFixed(2)}deg`, `transparent ${(at + half).toFixed(2)}deg`)
    a += gap
  }
  stops.push("transparent 360deg")
  return stops.join(", ")
})()

/** Pixel rays: the angle is animated (--rf-angle, see globals.css), so the squares stay on the grid while the wedges sweep. */
const RAYS = `conic-gradient(from var(--rf-angle, 0deg) at 50% 0%, ${RAY_STOPS})`
/** Glow: centred in a square that spins on the GPU. */
const BEAMS = `conic-gradient(from 0deg at 50% 50%, ${RAY_STOPS})`

// Both layers turn once every 160s (globals.css: rf-sweep, rf-spin): slow enough to read as drifting light.

/** A half circle: the element is twice as wide as it is tall, so farthest-side = its half width. */
const HALF_CIRCLE = "radial-gradient(circle farthest-side at 50% 0%, black 0%, black 52%, rgb(0 0 0 / 0.6) 80%, transparent 100%)"

/** The rays also fade with distance from where they start. */
const RAY_FADE = "radial-gradient(circle farthest-side at 50% 0%, black 0%, rgb(0 0 0 / 0.75) 45%, transparent 95%)"

const W = 1120
const H = W / 2

export function RayField({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute top-0 left-1/2 max-w-none origin-top -translate-x-1/2 text-foreground max-sm:scale-[0.6]", className)}
      style={{ width: W, height: H, maskImage: HALF_CIRCLE, WebkitMaskImage: HALF_CIRCLE }}
    >
      <svg className="absolute inset-0 size-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="rf-grid" width={CELL} height={CELL} patternUnits="userSpaceOnUse">
            <rect width={PX} height={PX} fill="currentColor" opacity="0.028" />
          </pattern>
          <pattern id="rf-grain" width={TILE * CELL} height={TILE * CELL} patternUnits="userSpaceOnUse">
            {GRAIN.map((g, i) => (
              <path key={i} d={g.d} fill="currentColor" opacity={g.opacity} />
            ))}
          </pattern>
          <pattern id="rf-solid" width={CELL} height={CELL} patternUnits="userSpaceOnUse">
            <rect width={PX} height={PX} fill="currentColor" opacity="0.16" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#rf-grid)" />
        <rect width="100%" height="100%" fill="url(#rf-grain)" />
      </svg>

      {/* soft beams under the pixel rays: the same wedges, blurred */}
      <div className="absolute inset-0 opacity-[0.07] dark:opacity-[0.09]" style={{ maskImage: RAY_FADE, WebkitMaskImage: RAY_FADE }}>
        <div className="absolute left-0 bg-current blur-[10px] will-change-transform motion-safe:animate-[rf-spin_160s_linear_infinite]" style={{ top: -H, width: W, height: W, maskImage: BEAMS, WebkitMaskImage: BEAMS }} />
      </div>

      {/* the rays: solid squares + extra grain, seen only through the wedges */}
      <div className="absolute inset-0" style={{ maskImage: RAY_FADE, WebkitMaskImage: RAY_FADE }}>
        <div className="absolute inset-0 motion-safe:animate-[rf-sweep_160s_linear_infinite]" style={{ maskImage: RAYS, WebkitMaskImage: RAYS }}>
          <svg className="absolute inset-0 size-full" xmlns="http://www.w3.org/2000/svg">
            <rect width="100%" height="100%" fill="url(#rf-solid)" />
            <rect width="100%" height="100%" fill="url(#rf-grain)" />
          </svg>
        </div>
      </div>

      {/* the rim, so the half circle reads as a shape and not just a fade */}
      <svg className="absolute inset-0 size-full overflow-visible" viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <linearGradient id="rf-rim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        <path d={`M ${W / 2 - H * 0.9} 0 A ${H * 0.9} ${H * 0.9} 0 0 0 ${W / 2 + H * 0.9} 0`} fill="none" stroke="url(#rf-rim)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={`M ${W / 2 - H * 0.5} 0 A ${H * 0.5} ${H * 0.5} 0 0 0 ${W / 2 + H * 0.5} 0`} fill="none" stroke="url(#rf-rim)" strokeWidth="1" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}
