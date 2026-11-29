import { useState } from "react"
import { Navigate, useLocation, useNavigate } from "react-router-dom"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/data/store"

function AsteriskIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M16 3V29M4.74 9.5L27.26 22.5M27.26 9.5L4.74 22.5"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

export default function LoginPage() {
  const isAuthenticated = useApp((s) => s.isAuthenticated)
  const login = useApp((s) => s.login)
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (isAuthenticated) {
    const from = (location.state as { from?: string } | null)?.from || "/"
    return <Navigate to={from} replace />
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError("Please enter both your email and password.")
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      const result = await login(email, password)
      if (!result.ok) {
        setError(result.error ?? "Invalid email or password.")
        return
      }
      toast.success("Welcome back!")
      const from = (location.state as { from?: string } | null)?.from || "/"
      navigate(from, { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-svh w-full grid-cols-1 bg-white p-3 font-sans sm:p-4 lg:grid-cols-2">
      {/* Left Visual Panel */}
      <div className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded-[24px] p-8 sm:p-12 lg:min-h-full">
        <img
          src="/login-image.png"
          alt="Login visual"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#001E60]/60 via-transparent to-transparent" />

        <div className="relative z-10">
          <AsteriskIcon className="size-10 text-white drop-shadow-xs" />
        </div>

        <div className="relative z-10 mt-12">
          <p className="text-base font-medium tracking-tight text-white/95 sm:text-lg">
            You can easily
          </p>
          <h2 className="mt-2 max-w-[420px] text-2xl leading-[1.2] font-bold tracking-tight text-white sm:text-4xl">
            Get access your personal hub for clarity and productivity
          </h2>
        </div>
      </div>

      {/* Right Credentials Form Panel */}
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-20">
        <div className="mx-auto w-full max-w-[400px]">
          <AsteriskIcon className="mb-5 size-7 text-[#001E60]" />

          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Login to your account
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-500">
            Access your tasks, notes, and projects anytime, anywhere - and keep everything
            flowing in one place.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            <div>
              <label
                htmlFor="login-email"
                className="mb-2 block text-sm font-semibold text-slate-800"
              >
                Your email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="name@musanadah.com.sa"
                className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-800 placeholder:text-slate-400 transition-all outline-none focus:border-[#001E60] focus:ring-2 focus:ring-[#001E60]/15"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-2 block text-sm font-semibold text-slate-800"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (error) setError(null)
                  }}
                  placeholder="•••••••••••"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-white pr-11 pl-4 text-sm text-slate-800 placeholder:text-slate-400 transition-all outline-none focus:border-[#001E60] focus:ring-2 focus:ring-[#001E60]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute top-1/2 right-3.5 -translate-y-1/2 cursor-pointer text-slate-400 transition-colors hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-600"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#001E60] text-sm font-semibold text-white shadow-[0_10px_24px_-4px_rgba(0,30,96,0.4)] transition-all hover:bg-[#001E60]/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="size-4 animate-spin" />}
              {submitting ? "Signing in…" : "Get Started"}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
