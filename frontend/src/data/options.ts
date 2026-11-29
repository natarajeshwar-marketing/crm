import { useApp } from "./store"
import { CITIES, LEAD_TYPES, PROPERTY_TYPES, TIME_SLOTS, ZONES } from "./taxonomy"
import type { SelectOption } from "@/components/common/select-field"

export const opt = (values: readonly string[]): SelectOption[] =>
  values.map((v) => ({ value: v, label: v }))

export const BRAND_OPTIONS: SelectOption[] = [{ value: "MServe", label: "MServe" }]

export const BRAND_FILTER_OPTIONS: SelectOption[] = [{ value: "all", label: "MServe" }]

export const BOOKING_STATUS_OPTIONS: SelectOption[] = [
  { value: "scheduled", label: "Scheduled" },
  { value: "rescheduled", label: "Rescheduled" },
  { value: "cancelled", label: "Cancelled" },
]

export const BOOKING_TYPE_OPTIONS: SelectOption[] = [
  { value: "one_off", label: "One-time visit" },
  { value: "weekly", label: "Weekly recurring (e.g. 2x / week)" },
  { value: "monthly", label: "Monthly contract" },
]

export const WEEKDAYS = [
  { id: "Sun", label: "Sun", full: "Sunday", dayIndex: 0 },
  { id: "Mon", label: "Mon", full: "Monday", dayIndex: 1 },
  { id: "Tue", label: "Tue", full: "Tuesday", dayIndex: 2 },
  { id: "Wed", label: "Wed", full: "Wednesday", dayIndex: 3 },
  { id: "Thu", label: "Thu", full: "Thursday", dayIndex: 4 },
  { id: "Fri", label: "Fri", full: "Friday", dayIndex: 5 },
  { id: "Sat", label: "Sat", full: "Saturday", dayIndex: 6 },
] as const

export const DURATION_OPTIONS: SelectOption[] = [
  { value: "1", label: "1 Month (4 weeks)" },
  { value: "2", label: "2 Months (8 weeks)" },
  { value: "3", label: "3 Months (12 weeks)" },
  { value: "6", label: "6 Months" },
  { value: "12", label: "1 Year" },
]

export const METHOD_OPTIONS: SelectOption[] = [
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "visit", label: "Visit" },
]

export const ROLE_OPTIONS: SelectOption[] = [
  { value: "agent", label: "Agent" },
  { value: "admin", label: "Manager / Admin" },
  { value: "marketing", label: "Marketing" },
]

export const CITY_OPTIONS = opt(CITIES)
export const ZONE_OPTIONS = opt(ZONES)
export const LEAD_TYPE_OPTIONS: SelectOption[] = LEAD_TYPES.map((t) => ({
  value: t.id,
  label: t.name,
}))
export const PROPERTY_OPTIONS = opt(PROPERTY_TYPES)
export const SLOT_OPTIONS = opt(TIME_SLOTS)

export const useStatusOptions = (allLabel?: string): SelectOption[] => {
  const statuses = useApp((s) => s.statuses)
  const list = statuses.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))
  return allLabel ? [{ value: "all", label: allLabel }, ...list] : list
}

export const useServiceOptions = (allLabel?: string): SelectOption[] => {
  const services = useApp((s) => s.services)
  const list = services.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))
  return allLabel ? [{ value: "all", label: allLabel }, ...list] : list
}

export const useSourceOptions = (allLabel?: string): SelectOption[] => {
  const sources = useApp((s) => s.sources)
  const list = sources.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))
  return allLabel ? [{ value: "all", label: allLabel }, ...list] : list
}

export const useChannelOptions = (allLabel?: string): SelectOption[] => {
  const channels = useApp((s) => s.channels)
  const list = channels.filter((c) => c.active).map((c) => ({ value: c.name, label: c.name }))
  return allLabel ? [{ value: "all", label: allLabel }, ...list] : list
}

export const useZoneOptions = (allLabel?: string): SelectOption[] => {
  const zones = useApp((s) => s.zones)
  const list = zones.filter((z) => z.active).map((z) => ({ value: z.name, label: z.name }))
  const effective = list.length ? list : ZONE_OPTIONS
  return allLabel ? [{ value: "all", label: allLabel }, ...effective] : effective
}

export const useRoleOptions = (): SelectOption[] => {
  const roles = useApp((s) => s.roles)
  const list = roles.filter((r) => r.active).map((r) => ({ value: r.id, label: r.name }))
  return list.length ? list : ROLE_OPTIONS
}

export const useAgentOptions = (allLabel?: string, activeOnly = true): SelectOption[] => {
  const users = useApp((s) => s.users)
  const list = users
    .filter((u) => u.role === "agent" && (!activeOnly || u.active))
    .map((u) => ({ value: u.id, label: u.name }))
  return allLabel ? [{ value: "all", label: allLabel }, ...list] : list
}
