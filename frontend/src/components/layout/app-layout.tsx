import { Suspense, useEffect } from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { PageSkeleton } from "@/components/common/page-skeleton"
import { AgentDetailDialog } from "@/components/agents/agent-detail-dialog"
import { useApp } from "@/data/store"
import { AppSidebar } from "./app-sidebar"
import { Topbar } from "./topbar"

export function AppLayout() {
  const isAuthenticated = useApp((s) => s.isAuthenticated)
  const isHydrating = useApp((s) => s.isHydrating)
  const currentUser = useApp((s) => s.users.find((u) => u.id === s.currentUserId))
  const hydrateFromBackend = useApp((s) => s.hydrateFromBackend)
  const location = useLocation()

  useEffect(() => {
    if (isAuthenticated) {
      void hydrateFromBackend()
    }
  }, [isAuthenticated, hydrateFromBackend])

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (isHydrating && !currentUser) {
    return (
      <div className="min-h-svh p-4 sm:p-6">
        <PageSkeleton />
      </div>
    )
  }

  if (!currentUser || !currentUser.active) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <Topbar />
        <main className="flex-1 space-y-5 p-4 sm:p-6">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
        <AgentDetailDialog />
      </SidebarInset>
    </SidebarProvider>
  )
}
