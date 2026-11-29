import { lazy, Suspense } from "react"
import { Navigate, Route, Routes } from "react-router-dom"
import { AppLayout } from "@/components/layout/app-layout"
import { RoleRoute } from "@/components/layout/role-route"
import { Toaster } from "@/components/ui/sonner"
import LoginPage from "@/pages/login"

// Route-level code splitting keeps Recharts out of the initial bundle.
const DashboardPage = lazy(() => import("@/pages/dashboard"))
const AllLeadsPage = lazy(() => import("@/pages/all-leads"))
const MyLeadsPage = lazy(() => import("@/pages/my-leads"))
const BookingsPage = lazy(() => import("@/pages/bookings"))
const FollowUpsPage = lazy(() => import("@/pages/followups"))
const AgentsPage = lazy(() => import("@/pages/agents"))
const MarketingPage = lazy(() => import("@/pages/marketing"))
const ReportsPage = lazy(() => import("@/pages/reports"))
const ImportDataPage = lazy(() => import("@/pages/import-data"))
const SettingsPage = lazy(() => import("@/pages/settings"))

export default function App() {
  return (
    <>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<AppLayout />}>
            <Route
              index
              element={
                <RoleRoute allow={["agent", "admin", "marketing"]}>
                  <DashboardPage />
                </RoleRoute>
              }
            />
          <Route
            path="leads"
            element={
              <RoleRoute allow={["admin", "marketing"]}>
                <AllLeadsPage />
              </RoleRoute>
            }
          />
          <Route
            path="my-leads"
            element={
              <RoleRoute allow={["agent"]}>
                <MyLeadsPage />
              </RoleRoute>
            }
          />
          <Route
            path="followups"
            element={
              <RoleRoute allow={["agent", "admin"]}>
                <FollowUpsPage />
              </RoleRoute>
            }
          />
          <Route
            path="bookings"
            element={
              <RoleRoute allow={["agent", "admin", "marketing"]}>
                <BookingsPage />
              </RoleRoute>
            }
          />
          <Route
            path="agents"
            element={
              <RoleRoute allow={["admin"]}>
                <AgentsPage />
              </RoleRoute>
            }
          />
          <Route path="agents/:agentId" element={<Navigate to="/agents" replace />} />
          <Route
            path="marketing"
            element={
              <RoleRoute allow={["admin", "marketing"]}>
                <MarketingPage />
              </RoleRoute>
            }
          />
          <Route
            path="reports"
            element={
              <RoleRoute allow={["agent", "admin", "marketing"]}>
                <ReportsPage />
              </RoleRoute>
            }
          />
          <Route
            path="import"
            element={
              <RoleRoute allow={["agent", "admin"]}>
                <ImportDataPage />
              </RoleRoute>
            }
          />
          <Route
            path="settings"
            element={
              <RoleRoute allow={["admin"]}>
                <SettingsPage />
              </RoleRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      </Suspense>
      <Toaster richColors position="top-right" />
    </>
  )
}
