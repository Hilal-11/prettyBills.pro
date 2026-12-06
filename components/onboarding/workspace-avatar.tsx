import { cn } from "cn"

import { AVATARS, initialOf, isAvatar } from "@/lib/onboarding"

/**
 * The workspace's face: its logo when there is one, otherwise a soft
 * gradient (picked at setup) with the business's first letter.
 */
export function WorkspaceAvatar({ name, logo, avatar, size = 32, className }: { name: string; logo?: string | null; avatar?: string | null; size?: number; className?: string }) {
  const radius = Math.max(6, Math.round(size * 0.24))
  if (logo)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a data URL from settings; nothing for next/image to optimise
      <img src={logo} alt="" width={size} height={size} className={cn("shrink-0 bg-white object-contain ring-1 ring-black/5", className)} style={{ width: size, height: size, borderRadius: radius }} />
    )
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center font-semibold text-white ring-1 ring-black/5 [text-shadow:0_1px_2px_rgb(0_0_0/0.25)]", className)}
      style={{ width: size, height: size, borderRadius: radius, background: AVATARS[isAvatar(avatar) ? avatar : "brand"], fontSize: Math.round(size * 0.42) }}
    >
      {initialOf(name)}
    </span>
  )
}
