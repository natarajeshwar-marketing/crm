import type { ReactElement } from "react"
import { Navigate, useLocation } from "react-router-dom"
import { isAdminRole, useApp, useCurrentUser } from "@/data/store"
import NotAuthorizedPage from "@/pages/not-authorized"
import type { Role } from "@/data/types"

export function RoleRoute({ allow, children }: { allow: Role[]; children: ReactElement }) {
  const isAuthenticated = useApp((s) => s.isAuthenticated)
  const me = useCurrentUser()
  const roles = useApp((s) => s.roles)
  const location = useLocation()

  if (!isAuthenticated || !me.id || !me.active) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (isAdminRole(me.role) && location.pathname.startsWith("/settings")) {
    return children
  }

  const configured = roles.find((r) => r.id === me.role)
  if (configured?.modules && configured.modules.length > 0) {
    return configured.modules.includes(location.pathname) ? children : <NotAuthorizedPage />
  }

  const hasAccess = allow.includes(me.role) || (allow.includes("admin") && isAdminRole(me.role))
  return hasAccess ? children : <NotAuthorizedPage />
}
