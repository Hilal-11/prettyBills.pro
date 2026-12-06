"use client"

import { useQuery } from "@tanstack/react-query"

import type { WorkspaceMe } from "@/app/api/workspace/me/route"
import { qk } from "@/lib/query-keys"

import { useUserScope } from "./scope"

export type { WorkspaceMe }

async function fetchMe(): Promise<WorkspaceMe | null> {
  const res = await fetch("/api/workspace/me")
  if (res.status === 401) return null
  if (!res.ok) throw new Error(`me ${res.status}`)
  return (await res.json()) as WorkspaceMe
}

/**
 * The signed-in person and the business they bill as (name, logo, avatar,
 * plan), from the browser's query cache. Refetched after any settings change
 * (lib/client/sync). null for guests; undefined while it loads.
 */
export function useWorkspaceMe(): WorkspaceMe | null | undefined {
  const uid = useUserScope()
  const { data } = useQuery({
    queryKey: qk.me(uid ?? "pending"),
    queryFn: fetchMe,
    enabled: !!uid && uid !== "guest",
    staleTime: 5 * 60_000,
  })
  if (uid === "guest") return null
  return data
}

export type ClientLite = { id: string; name: string; gstin: string | null; email: string | null; stateCode: string; city: string }

/** Clients for pickers, cached like the rest. */
export function useClientsLite(enabled = true) {
  const uid = useUserScope()
  return useQuery({
    queryKey: qk.clientsLite(uid ?? "pending"),
    queryFn: async (): Promise<ClientLite[]> => {
      const res = await fetch("/api/clients")
      if (!res.ok) throw new Error(`clients ${res.status}`)
      return ((await res.json()) as { clients: ClientLite[] }).clients
    },
    enabled: enabled && !!uid && uid !== "guest",
  })
}
