import {
  BarChart3,
  CalendarCheck,
  Clock4,
  ClipboardList,
  LayoutDashboard,
  Megaphone,
  Settings,
  Upload,
  UserRound,
  Users,
} from "lucide-react"
import type { Role, TaxonomyItem } from "@/data/types"

export interface NavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
  roles: Role[]
  group: "Workspace" | "Management" | "System"
}

export const NAV: NavItem[] = [
  {
    to: "/",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["agent", "admin", "marketing"],
    group: "Workspace",
  },
  { to: "/my-leads", label: "My Leads", icon: UserRound, roles: ["agent"], group: "Workspace" },
  {
    to: "/leads",
    label: "All Leads",
    icon: ClipboardList,
    roles: ["admin", "marketing"],
    group: "Workspace",
  },
  {
    to: "/followups",
    label: "Follow-ups",
    icon: Clock4,
    roles: ["agent", "admin"],
    group: "Workspace",
  },
  {
    to: "/bookings",
    label: "Bookings",
    icon: CalendarCheck,
    roles: ["agent", "admin", "marketing"],
    group: "Workspace",
  },
  { to: "/agents", label: "Agents", icon: Users, roles: ["admin"], group: "Management" },
  {
    to: "/marketing",
    label: "Marketing & ROI",
    icon: Megaphone,
    roles: ["admin", "marketing"],
    group: "Management",
  },
  {
    to: "/reports",
    label: "Reports",
    icon: BarChart3,
    roles: ["agent", "admin", "marketing"],
    group: "Management",
  },
  { to: "/import", label: "Import Data", icon: Upload, roles: ["agent", "admin"], group: "System" },
  { to: "/settings", label: "Settings", icon: Settings, roles: ["admin"], group: "System" },
]

export const navForRole = (role: Role, roles?: TaxonomyItem[]) => {
  const isAdmin = role === "admin" || role === "super_admin"
  const configured = roles?.find((r) => r.id === role)
  if (configured?.modules && configured.modules.length > 0) {
    return NAV.filter(
      (n) => configured.modules!.includes(n.to) || (isAdmin && n.to === "/settings"),
    )
  }
  return NAV.filter((n) => n.roles.includes(role) || (isAdmin && n.roles.includes("admin")))
}
