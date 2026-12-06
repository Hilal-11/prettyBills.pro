"use client"

import Link from "next/link"
import { Building2Icon, ChevronsUpDownIcon, CrownIcon, HouseIcon, Settings2Icon, SparklesIcon, UserPlusIcon } from "lucide-react"

import { APP_NAME, BrandMark } from "@/components/brand"
import { WorkspaceAvatar } from "@/components/onboarding/workspace-avatar"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar"
import { useWorkspaceMe } from "@/lib/client/workspace-me"

import { useDashboardUI } from "./dashboard-ui"

const item = "gap-2 py-1.5 text-[13px]"

/**
 * Top of the sidebar. Signed in, it's your workspace: the business's logo (or
 * its colour and initial), its name and plan, and a menu for setup, business
 * details, inviting people and the plan. Guests, and anyone before their
 * workspace loads, see the PrettyBills brand.
 */
export function WorkspaceHeader() {
  const me = useWorkspaceMe()
  const ui = useDashboardUI()
  const { isMobile } = useSidebar()
  if (!me) return <BrandHeader />

  const name = me.business?.name ?? "Set up your workspace"
  const pro = me.plan === "Pro"
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton size="lg" tooltip={name} className="gap-2.5 data-popup-open:bg-sidebar-accent">
                <WorkspaceAvatar name={me.business?.name ?? me.viewer.name} logo={me.business?.logo} avatar={me.avatar} size={32} className="group-data-[collapsible=icon]:-ml-0.5" />
                <span className="grid min-w-0 flex-1 text-left leading-tight">
                  <span className={me.business ? "truncate text-[14px] font-semibold tracking-[-0.01em]" : "truncate text-[13px] font-medium"}>{name}</span>
                  <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                    {pro && <CrownIcon className="size-3 text-amber-500" />}
                    {pro ? "Pro plan" : me.business ? "Free plan" : "2 minutes · makes invoices faster"}
                  </span>
                </span>
                <ChevronsUpDownIcon className="ml-auto size-4 text-muted-foreground group-data-[collapsible=icon]:hidden" />
              </SidebarMenuButton>
            }
          />
          <DropdownMenuContent className="w-(--anchor-width) min-w-64 rounded-xl p-1.5" side={isMobile ? "bottom" : "right"} align="start" sideOffset={8}>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center gap-2.5 px-1.5 py-1.5 text-foreground">
                <WorkspaceAvatar name={me.business?.name ?? me.viewer.name} logo={me.business?.logo} avatar={me.avatar} size={36} />
                <span className="grid min-w-0 leading-tight">
                  <span className="truncate text-[13px] font-semibold">{me.business?.name ?? "Your workspace"}</span>
                  <span className="truncate text-xs font-normal text-muted-foreground">{me.viewer.email}</span>
                </span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem className={item} onClick={() => ui.openSetup()}>
                <Settings2Icon /> {me.setupDone ? "Workspace setup" : "Finish setting up"}
                {!me.setupDone && <span className="ml-auto size-1.5 rounded-full bg-brand" />}
              </DropdownMenuItem>
              <DropdownMenuItem className={item} onClick={() => ui.openSettings("business")}>
                <Building2Icon /> Business details
              </DropdownMenuItem>
              <DropdownMenuItem className={item} onClick={() => ui.openSetup("team")}>
                <UserPlusIcon /> Invite people
                <span className="ml-auto rounded border px-1 text-[10px] text-muted-foreground">Soon</span>
              </DropdownMenuItem>
              {!pro && (
                <DropdownMenuItem className={item} onClick={() => ui.openUpgrade()}>
                  <SparklesIcon className="text-amber-500" /> Upgrade to Pro
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem className={item} render={<Link href="/" />}>
              <HouseIcon /> {APP_NAME} home
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** The app's own brand, for guests (and while the workspace loads). */
function BrandHeader() {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg" tooltip={`${APP_NAME} home`} render={<Link href="/" />} className="gap-2.5 hover:bg-sidebar-accent/60">
          <BrandMark size={32} className="group-data-[collapsible=icon]:-ml-0.5" />
          <span className="grid min-w-0 flex-1 text-left leading-tight">
            <span className="truncate text-[15px] font-semibold tracking-[-0.02em]">{APP_NAME}</span>
            <span className="truncate text-[11px] text-muted-foreground">Free GST invoices</span>
          </span>
          <span className="ml-auto rounded border bg-background/70 px-1.5 py-0.5 text-[10px] text-muted-foreground group-data-[collapsible=icon]:hidden">Beta</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
