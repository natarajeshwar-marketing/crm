import { useEffect, useState } from "react"

type Theme = "light" | "dark"

const KEY = "mserve-theme"

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      window.localStorage.removeItem(KEY)
    } catch {
      // ignore
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  })

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark")
  }, [theme])

  return { theme, setTheme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) }
}
