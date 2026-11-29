export const NOW = new Date()

export const sar = (n: number, compact = false) =>
  new Intl.NumberFormat("en-SA", {
    style: "currency",
    currency: "SAR",
    maximumFractionDigits: compact ? 1 : 0,
    notation: compact ? "compact" : "standard",
  }).format(n)

export const num = (n: number) => new Intl.NumberFormat("en-US").format(n)

export const pct = (n: number, digits = 1) => `${(Number.isFinite(n) ? n : 0).toFixed(digits)}%`

export function parseDateFlexible(input: string | Date | null | undefined): Date | null {
  if (!input) return null
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input
  const str = input.trim()
  // Match DD-MM-YYYY
  const dmyMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(str)
  if (dmyMatch) {
    const [, dd, mm, yyyy] = dmyMatch
    const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd))
    return Number.isNaN(d.getTime()) ? null : d
  }
  // Match YYYY-MM-DD
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str)
  if (ymdMatch) {
    const [, yyyy, mm, dd] = ymdMatch
    const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd))
    return Number.isNaN(d.getTime()) ? null : d
  }
  const d = new Date(str)
  return Number.isNaN(d.getTime()) ? null : d
}

export const formatDateDmy = (d: Date) => {
  const day = String(d.getDate()).padStart(2, "0")
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const y = d.getFullYear()
  return `${day}-${m}-${y}`
}

export const fmtDate = (iso: string | null | undefined) => {
  const d = parseDateFlexible(iso)
  return d ? formatDateDmy(d) : "—"
}

export const fmtTimeSlot = (slot: string | null | undefined) => {
  if (!slot) return ""
  return slot.includes(" - ") ? slot.split(" - ")[0].trim() : slot
}

export const fmtDateShort = (iso: string | null | undefined) => {
  const d = parseDateFlexible(iso)
  return d ? formatDateDmy(d).slice(0, 5) : "—"
}

export const fmtDateTime = (iso: string | null | undefined) => {
  const d = parseDateFlexible(iso)
  if (!d) return "—"
  const time = d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
  return `${formatDateDmy(d)}, ${time}`
}

export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true })

export function relativeTime(iso: string | null | undefined) {
  if (!iso) return "—"
  const diff = new Date(iso).getTime() - Date.now()
  const abs = Math.abs(diff)
  const day = 86400000
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" })
  if (abs < 3600000) return rtf.format(Math.round(diff / 60000), "minute")
  if (abs < day) return rtf.format(Math.round(diff / 3600000), "hour")
  if (abs < day * 30) return rtf.format(Math.round(diff / day), "day")
  return rtf.format(Math.round(diff / (day * 30)), "month")
}

export const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "2-digit" })
}

export const monthKey = (iso: string) => iso.slice(0, 7)

export const initials = (name: string) =>
  name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase()

export const toDateInput = (iso: string) => new Date(iso).toISOString().slice(0, 10)

export const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate()

export const startOfDay = (d: Date) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export const endOfDay = (d: Date) => {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x
}

export const formatDateYmd = (d: Date) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export const whatsappLink = (phone: string) => `https://wa.me/${phone.replace(/[^0-9]/g, "")}`
export const telLink = (phone: string) => `tel:${phone.replace(/[^0-9+]/g, "")}`
