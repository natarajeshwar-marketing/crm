import { Bell, Check, LogOut, Moon, Sun } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { AgentAvatar } from "@/components/common/agent-avatar"
import { GlobalSearch } from "./global-search"
import { useApp, useCurrentUser } from "@/data/store"
import { useTheme } from "@/lib/theme"
import { relativeTime } from "@/lib/format"

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  admin: "Manager / Admin",
  agent: "Agent",
  marketing: "Marketing",
}

export function Topbar() {
  const me = useCurrentUser()
  const roles = useApp((s) => s.roles)
  const backendConnected = useApp((s) => s.backendConnected)
  const logout = useApp((s) => s.logout)
  const notifications = useApp((s) => s.notifications)
  const markAllRead = useApp((s) => s.markAllNotificationsRead)
  const markRead = useApp((s) => s.markNotificationRead)
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()

  const mine = notifications.filter((n) => n.userId === me.id)
  const unread = mine.filter((n) => !n.readAt).length
  const roleLabel = roles.find((r) => r.id === me.role)?.name ?? ROLE_LABEL[me.role] ?? me.role

  return (
    <header className="bg-background/80 sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b px-3 backdrop-blur-md sm:px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 !h-5" />

      <div className="flex-1">
        <GlobalSearch />
      </div>

      <Badge
        variant={backendConnected ? "default" : "secondary"}
        className="hidden gap-1.5 text-[11px] sm:inline-flex"
      >
        <span
          className={`size-1.5 rounded-full ${backendConnected ? "bg-emerald-400" : "bg-amber-400"}`}
        />
        {backendConnected ? "Live Database Connected" : "Connecting..."}
      </Badge>

      <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
        {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </Button>

      <Popover>
        <PopoverTrigger
          render={
            <Button variant="ghost" size="icon" className="relative" aria-label="Notifications" />
          }
        >
          <Bell className="size-4" />
          {unread > 0 && (
            <span className="bg-accent absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full text-[9px] font-bold text-white">
              {unread}
            </span>
          )}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-0">
          <div className="flex items-center justify-between border-b px-3 py-2.5">
            <span className="text-sm font-medium">Notifications</span>
            {unread > 0 && (
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={markAllRead}>
                <Check className="size-3" /> Mark all read
              </Button>
            )}
          </div>
          <ScrollArea className="max-h-80">
            {mine.length === 0 && (
              <p className="text-muted-foreground px-3 py-8 text-center text-sm">
                You're all caught up.
              </p>
            )}
            {mine.map((n) => (
              <button
                key={n.id}
                onClick={() => markRead(n.id)}
                className="hover:bg-muted/60 flex w-full flex-col items-start gap-0.5 border-b px-3 py-2.5 text-left last:border-0"
              >
                <div className="flex w-full items-center gap-2">
                  {!n.readAt && <span className="bg-accent size-1.5 shrink-0 rounded-full" />}
                  <span className="truncate text-sm font-medium">{n.title}</span>
                  <span className="text-muted-foreground ml-auto shrink-0 text-[11px]">
                    {relativeTime(n.createdAt)}
                  </span>
                </div>
                <span className="text-muted-foreground line-clamp-2 text-xs">{n.body}</span>
              </button>
            ))}
          </ScrollArea>
        </PopoverContent>
      </Popover>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" className="h-9 gap-2 px-1.5 sm:px-2" />}
        >
          <AgentAvatar agentId={me.id} size="sm" />
          <div className="hidden text-left leading-tight sm:block">
            <div className="text-xs font-medium">{me.name}</div>
            <div className="text-muted-foreground text-[11px]">{roleLabel}</div>
          </div>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="space-y-1 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-foreground truncate text-sm font-medium">{me.name}</span>
                <Badge variant="secondary" className="shrink-0 text-[10px]">
                  {roleLabel}
                </Badge>
              </div>
              <p className="text-muted-foreground truncate text-xs font-normal">{me.email}</p>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive cursor-pointer gap-2"
            onClick={() => {
              logout()
              navigate("/login", { replace: true })
            }}
          >
            <LogOut className="size-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
