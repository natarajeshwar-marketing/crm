import { toDateInput } from "./format"
import type { BookingType } from "@/data/types"

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

export const DAY_INDEX_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

export interface GeneratedVisit {
  date: string // YYYY-MM-DD
  dayLabel: string // "Monday"
  visitIndex: number
  totalVisits: number
}

export function calculateContractEndDate(startDateStr: string, durationMonths = 1): string {
  const start = new Date(`${toDateInput(startDateStr)}T00:00:00`)
  const end = new Date(start)
  end.setMonth(end.getMonth() + Math.max(1, durationMonths))
  // End one day before the next month's anniversary for a clean month cycle
  end.setDate(end.getDate() - 1)
  return toDateInput(end.toISOString())
}

export function generateRecurringVisits(params: {
  startDate: string
  bookingType?: BookingType
  daysOfWeek?: string[]
  durationMonths?: number
  endDate?: string | null
}): GeneratedVisit[] {
  const {
    startDate,
    bookingType = "one_off",
    daysOfWeek = [],
    durationMonths = 1,
    endDate,
  } = params

  const startYmd = toDateInput(startDate)
  const start = new Date(`${startYmd}T00:00:00`)
  if (Number.isNaN(start.getTime())) return []

  if (bookingType === "one_off" || daysOfWeek.length === 0) {
    return [
      {
        date: startYmd,
        dayLabel: DAY_NAMES[start.getDay()] ?? "Visit",
        visitIndex: 1,
        totalVisits: 1,
      },
    ]
  }

  const endYmd = endDate ? toDateInput(endDate) : calculateContractEndDate(startYmd, durationMonths)
  const end = new Date(`${endYmd}T23:59:59`)

  const targetDayIndices = new Set(
    daysOfWeek
      .map((d) => DAY_INDEX_MAP[d])
      .filter((idx): idx is number => typeof idx === "number"),
  )

  if (targetDayIndices.size === 0) {
    targetDayIndices.add(start.getDay())
  }

  const visits: Array<{ date: string; dayLabel: string }> = []
  const current = new Date(start)

  // Safety guard against infinite loops: limit to 365 days max
  let count = 0
  while (current <= end && count < 366) {
    if (targetDayIndices.has(current.getDay())) {
      visits.push({
        date: toDateInput(current.toISOString()),
        dayLabel: DAY_NAMES[current.getDay()] ?? "",
      })
    }
    current.setDate(current.getDate() + 1)
    count++
  }

  const total = Math.max(1, visits.length)
  return visits.map((v, i) => ({
    date: v.date,
    dayLabel: v.dayLabel,
    visitIndex: i + 1,
    totalVisits: total,
  }))
}
