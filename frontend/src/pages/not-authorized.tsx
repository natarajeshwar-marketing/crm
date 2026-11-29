import { Link, useNavigate } from "react-router-dom"
import { ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/common/empty-state"
import { useApp } from "@/data/store"

export default function NotAuthorizedPage() {
  const logout = useApp((s) => s.logout)
  const navigate = useNavigate()

  return (
    <Card>
      <EmptyState
        icon={ShieldAlert}
        title="This module isn't available for your role"
        description="Access is scoped by role. You can return to your dashboard or sign in with another account."
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" nativeButton={false} render={<Link to="/" />}>
              Back to dashboard
            </Button>
            <Button
              onClick={() => {
                logout()
                navigate("/login", { replace: true })
              }}
            >
              Sign in with another account
            </Button>
          </div>
        }
      />
    </Card>
  )
}
