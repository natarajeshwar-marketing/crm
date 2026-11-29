export const AUTH_TOKEN_KEY = "mserve-auth-token"

const API_BASE = import.meta.env.VITE_API_URL ?? "/api"

export function getStoredAuthToken(): string | null {
  if (typeof window === "undefined") return null
  try {
    return window.sessionStorage.getItem(AUTH_TOKEN_KEY) ?? window.localStorage.getItem(AUTH_TOKEN_KEY)
  } catch {
    return null
  }
}

export function setStoredAuthToken(token: string | null): void {
  if (typeof window === "undefined") return
  try {
    // Clean up any token in localStorage to ensure zero data in localStorage
    window.localStorage.removeItem(AUTH_TOKEN_KEY)
    if (token) {
      window.sessionStorage.setItem(AUTH_TOKEN_KEY, token)
    } else {
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

let unauthorizedHandler: (() => void) | null = null

export function setOnUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredAuthToken()
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  })

  if (!res.ok) {
    if (res.status === 401 && path !== "/auth/login") {
      unauthorizedHandler?.()
    }
    const errText = await res.text().catch(() => res.statusText)
    throw new Error(`API ${res.status}: ${errText}`)
  }

  return res.json() as Promise<T>
}
