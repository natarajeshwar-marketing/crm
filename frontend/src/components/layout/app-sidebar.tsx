import { NavLink, useLocation } from "react-router-dom"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { navForRole } from "./nav-config"
import { useApp, useCurrentUser } from "@/data/store"
import { useFollowUpQueue } from "@/data/selectors"
import { cn } from "@/lib/utils"

export function AppSidebar() {
  const me = useCurrentUser()
  const roles = useApp((s) => s.roles)
  const location = useLocation()
  const queue = useFollowUpQueue()
  const overdue = queue.filter((f) => f.bucket === "overdue").length
  const items = navForRole(me.role, roles)
  const groups = ["Workspace", "Management", "System"] as const

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-sidebar-border border-b px-3 py-4">
        <div className="flex items-center gap-2.5">
          <div className="bg-sidebar-primary text-sidebar-primary-foreground grid size-9 shrink-0 place-items-center rounded-lg font-bold">
            M
          </div>
          <div className="grid group-data-[collapsible=icon]:hidden">
            <span className="truncate text-sm leading-tight font-semibold">MServe</span>
            <span className="text-sidebar-foreground/60 truncate text-xs leading-tight">
              Lead Manager
            </span>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-0">
        {groups.map((group) => {
          const groupItems = items.filter((i) => i.group === group)
          if (!groupItems.length) return null
          return (
            <SidebarGroup key={group}>
              <SidebarGroupLabel className="text-sidebar-foreground/50">{group}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {groupItems.map((item) => {
                    const active =
                      item.to === "/"
                        ? location.pathname === "/"
                        : location.pathname.startsWith(item.to)
                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton
                          render={<NavLink to={item.to} />}
                          isActive={active}
                          tooltip={item.label}
                          className={cn(
                            "text-sidebar-foreground/80",
                            "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                            active &&
                              "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
                          )}
                        >
                          <item.icon />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                        {item.to === "/followups" && overdue > 0 && (
                          <SidebarMenuBadge className="bg-destructive text-white">
                            {overdue}
                          </SidebarMenuBadge>
                        )}
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )
        })}
      </SidebarContent>

      <SidebarFooter className="border-sidebar-border border-t">
        <div className="flex items-center gap-2 px-2 py-1 text-[11px] text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">
          <span className="size-2 rounded-full bg-emerald-500 inline-block" />
          <span>Production · Live Database</span>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}
