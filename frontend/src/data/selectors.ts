import { useMemo } from "react"
import { useApp, useCurrentUser } from "./store"
import type { Booking, FollowUp, Lead, LeadStatusKey } from "./types"
import { NOW, endOfDay, formatDateYmd, monthKey, startOfDay } from "@/lib/format"

export type DatePreset = "today" | "7d" | "30d" | "90d" | "6m" | "ytd" | "all" | "custom"

export interface Filters {
  preset: DatePreset
  from?: string
  to?: string
  agentId: string
  serviceId: string
  sourceId: string
  brand: string
  status: string
}

export const defaultFilters: Filters = {
  preset: "all",
  from: "",
  to: "",
  agentId: "all",
  serviceId: "all",
  sourceId: "all",
  brand: "all",
  status: "all",
}

export const presetLabels: Record<DatePreset, string> = {
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "6m": "Last 6 months",
  ytd: "Year to date",
  all: "All time",
  custom: "Custom range",
}

export function presetStart(preset: DatePreset): Date {
  const d = new Date()
  switch (preset) {
    case "today":
      break
    case "7d":
      d.setDate(d.getDate() - 7)
      break
    case "30d":
      d.setDate(d.getDate() - 30)
      break
    case "90d":
      d.setDate(d.getDate() - 90)
      break
    case "6m":
      d.setMonth(d.getMonth() - 6)
      break
    case "ytd":
      return new Date(d.getFullYear(), 0, 1)
    case "all":
    case "custom":
      return new Date(2000, 0, 1)
  }
  return startOfDay(d)
}

export function presetDateInputValues(preset: DatePreset): { from: string; to: string } {
  if (preset === "all" || preset === "custom") {
    return { from: "", to: "" }
  }
  return {
    from: formatDateYmd(presetStart(preset)),
    to: formatDateYmd(new Date()),
  }
}

export function resolveDateBounds(filters: Filters): { from: number; to: number } {
  if (filters.preset === "custom" || filters.from || filters.to) {
    const fromDate = filters.from
      ? startOfDay(new Date(`${filters.from}T00:00:00`)).getTime()
      : new Date(2000, 0, 1).getTime()
    const toDate = filters.to
      ? endOfDay(new Date(`${filters.to}T00:00:00`)).getTime()
      : Number.POSITIVE_INFINITY
    return { from: fromDate, to: toDate }
  }
  return {
    from: presetStart(filters.preset).getTime(),
    to: Number.POSITIVE_INFINITY,
  }
}

export const OPEN_STATUSES: LeadStatusKey[] = ["new", "contacted", "interested", "followup"]

/** Role-scoped + filter-scoped slices of the dataset. */
export function useScopedData(filters: Filters) {
  const me = useCurrentUser()
  const leads = useApp((s) => s.leads)
  const bookings = useApp((s) => s.bookings)
  const followUps = useApp((s) => s.followUps)

  return useMemo(() => {
    const { from, to } = resolveDateBounds(filters)
    const agentScope = me.role === "agent" ? me.id : filters.agentId

    const matchLead = (l: Lead) => {
      const created = new Date(l.createdAt).getTime()
      return (
        created >= from &&
        created <= to &&
        (agentScope === "all" || l.assignedAgentId === agentScope) &&
        (filters.serviceId === "all" || l.serviceId === filters.serviceId) &&
        (filters.sourceId === "all" || l.sourceId === filters.sourceId) &&
        (filters.brand === "all" || l.brand === filters.brand) &&
        (filters.status === "all" || l.status === filters.status)
      )
    }

    const scopedLeads = leads.filter(matchLead)
    const leadIds = new Set(scopedLeads.map((l) => l.id))
    const scopedBookings = bookings.filter((b) => leadIds.has(b.leadId))
    const scopedFollowUps = followUps.filter((f) => leadIds.has(f.leadId))

    return { leads: scopedLeads, bookings: scopedBookings, followUps: scopedFollowUps }
  }, [leads, bookings, followUps, filters, me])
}

export interface Kpis {
  total: number
  booked: number
  interested: number
  invalid: number
  lost: number
  open: number
  conversion: number
  revenue: number
  scheduledRevenue: number
  avgTicket: number
}

export function computeBookedRevenue(leads: Lead[], bookings: Booking[]): number {
  const live = bookings.filter((b) => b.status !== "cancelled")
  const bookedLeadIdsWithBooking = new Set(live.map((b) => b.leadId))
  const bookingSum = live.reduce((s, b) => s + b.amountSar, 0)
  const leadOnlySum = leads
    .filter((l) => l.status === "booked" && !bookedLeadIdsWithBooking.has(l.id))
    .reduce((s, l) => s + (l.estimatedValue || 0), 0)
  return bookingSum + leadOnlySum
}

export function computeKpis(leads: Lead[], bookings: Booking[]): Kpis {
  const by = (s: LeadStatusKey) => leads.filter((l) => l.status === s).length
  const total = leads.length
  const booked = by("booked")
  const valid = total - by("invalid")
  const live = bookings.filter((b) => b.status !== "cancelled")
  const revenue = computeBookedRevenue(leads, bookings)
  const bookedCount = Math.max(booked, live.length)
  return {
    total,
    booked,
    interested: by("interested"),
    invalid: by("invalid"),
    lost: by("lost"),
    open: leads.filter((l) => OPEN_STATUSES.includes(l.status)).length,
    conversion: valid > 0 ? (booked / valid) * 100 : 0,
    revenue,
    scheduledRevenue: bookings
      .filter((b) => b.status === "scheduled" || b.status === "rescheduled")
      .reduce((s, b) => s + b.amountSar, 0),
    avgTicket: bookedCount ? revenue / bookedCount : 0,
  }
}

export function leadsBySource(leads: Lead[], sourceName: (id: string) => string) {
  const map = new Map<string, number>()
  leads.forEach((l) => map.set(l.sourceId, (map.get(l.sourceId) ?? 0) + 1))
  return [...map.entries()]
    .map(([id, value]) => ({ id, name: sourceName(id), value }))
    .sort((a, b) => b.value - a.value)
}

export function leadsByService(leads: Lead[], serviceName: (id: string) => string) {
  const map = new Map<string, number>()
  leads.forEach((l) => map.set(l.serviceId, (map.get(l.serviceId) ?? 0) + 1))
  return [...map.entries()]
    .map(([id, value]) => ({ id, name: serviceName(id), value }))
    .sort((a, b) => b.value - a.value)
}

export function statusFunnel(leads: Lead[]) {
  const order: LeadStatusKey[] = ["new", "contacted", "interested", "followup", "booked"]
  return order.map((k) => ({ key: k, value: leads.filter((l) => l.status === k).length }))
}

export function monthlyTrend(leads: Lead[], bookings: Booking[], months = 6) {
  const keys: string[] = []
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(NOW.getFullYear(), NOW.getMonth() - i, 1)
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`)
  }
  return keys.map((k) => {
    const l = leads.filter((x) => monthKey(x.createdAt) === k)
    const b = bookings.filter((x) => monthKey(x.createdAt) === k && x.status !== "cancelled")
    const bookedCount = Math.max(l.filter((x) => x.status === "booked").length, b.length)
    return {
      month: k,
      leads: l.length,
      bookings: bookedCount,
      revenue: computeBookedRevenue(l, b),
    }
  })
}

export interface AgentStat {
  agentId: string
  name: string
  color: string
  active: boolean
  brand: string
  leads: number
  open: number
  booked: number
  lost: number
  revenue: number
  conversion: number
  overdue: number
  selfEntered: number
  assigned: number
}

export function useAgentStats(filters: Filters): AgentStat[] {
  const users = useApp((s) => s.users)
  const leads = useApp((s) => s.leads)
  const bookings = useApp((s) => s.bookings)
  const followUps = useApp((s) => s.followUps)

  return useMemo(() => {
    const { from, to } = resolveDateBounds(filters)
    const inRange = leads.filter((l) => {
      const created = new Date(l.createdAt).getTime()
      return (
        created >= from &&
        created <= to &&
        (filters.brand === "all" || l.brand === filters.brand) &&
        (filters.serviceId === "all" || l.serviceId === filters.serviceId)
      )
    })
    const leadById = new Map(leads.map((l) => [l.id, l]))
    const now = NOW.getTime()

    return users
      .filter((u) => u.role === "agent")
      .map((u) => {
        const mine = inRange.filter((l) => l.assignedAgentId === u.id)
        const ids = new Set(mine.map((l) => l.id))
        const myBookings = bookings.filter((b) => ids.has(b.leadId) && b.status !== "cancelled")
        const booked = mine.filter((l) => l.status === "booked").length
        const valid = mine.length - mine.filter((l) => l.status === "invalid").length
        return {
          agentId: u.id,
          name: u.name,
          color: u.avatarColor,
          active: u.active,
          brand: u.brand,
          leads: mine.length,
          open: mine.filter((l) => OPEN_STATUSES.includes(l.status)).length,
          booked,
          lost: mine.filter((l) => l.status === "lost").length,
          revenue: computeBookedRevenue(mine, myBookings),
          conversion: valid > 0 ? (booked / valid) * 100 : 0,
          overdue: followUps.filter(
            (f) =>
              f.agentId === u.id &&
              f.status === "pending" &&
              new Date(f.dueAt).getTime() < now &&
              leadById.has(f.leadId),
          ).length,
          selfEntered: mine.filter((l) => l.entryType === "self_entered").length,
          assigned: mine.filter((l) => l.entryType === "supervisor_assigned").length,
        }
      })
      .sort((a, b) => b.revenue - a.revenue)
  }, [users, leads, bookings, followUps, filters])
}

export type Bucket = "overdue" | "today" | "upcoming" | "done"

export function bucketOf(f: FollowUp): Bucket {
  if (f.status === "done") return "done"
  const due = new Date(f.dueAt)
  const today = startOfDay(new Date()).getTime()
  const dueDay = startOfDay(due).getTime()
  if (dueDay < today) return "overdue"
  if (dueDay === today) return "today"
  return "upcoming"
}

/** Follow-ups visible to the current user, joined with their lead. */
export function useFollowUpQueue() {
  const me = useCurrentUser()
  const followUps = useApp((s) => s.followUps)
  const leads = useApp((s) => s.leads)
  const remarks = useApp((s) => s.remarks)

  return useMemo(() => {
    const leadById = new Map(leads.map((l) => [l.id, l]))
    const pendingLeadIds = new Set(
      followUps.filter((f) => f.status === "pending").map((f) => f.leadId),
    )
    const derivedFromLeads: FollowUp[] = leads
      .filter((l) => l.status === "followup" && !pendingLeadIds.has(l.id))
      .map((l) => {
        const latestRemark = remarks
          .filter((r) => r.leadId === l.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
        return {
          id: `f-auto-${l.id}`,
          leadId: l.id,
          agentId: l.assignedAgentId ?? l.createdBy ?? me.id,
          dueAt: l.lastContactedAt ?? l.createdAt,
          method: l.sourceId === "whatsapp" ? "whatsapp" : "call",
          status: "pending",
          note: latestRemark?.text || "Follow-up required",
          reminderSentAt: null,
        }
      })

    return [...followUps, ...derivedFromLeads]
      .filter((f) => (me.role === "agent" ? f.agentId === me.id : true))
      .filter((f) => leadById.has(f.leadId))
      .map((f) => ({ ...f, lead: leadById.get(f.leadId)!, bucket: bucketOf(f) }))
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
  }, [followUps, leads, remarks, me])
}

export type FollowUpRow = ReturnType<typeof useFollowUpQueue>[number]

/** Leads visible to the current user (role scope only, no filters). */
export function useVisibleLeads() {
  const me = useCurrentUser()
  const leads = useApp((s) => s.leads)
  return useMemo(
    () => (me.role === "agent" ? leads.filter((l) => l.assignedAgentId === me.id) : leads),
    [leads, me],
  )
}

export function useVisibleBookings() {
  const me = useCurrentUser()
  const bookings = useApp((s) => s.bookings)
  return useMemo(
    () => (me.role === "agent" ? bookings.filter((b) => b.agentId === me.id) : bookings),
    [bookings, me],
  )
}

export interface RoiRow {
  key: string
  campaign: string
  channel: string
  sourceId: string
  spend: number
  leads: number
  bookings: number
  revenue: number
  cpl: number
  roi: number
}

export function useRoi(filtersOrMonths: Filters | number = 6, explicitBrand?: string) {
  const spend = useApp((s) => s.marketingSpend)
  const leads = useApp((s) => s.leads)
  const bookings = useApp((s) => s.bookings)

  return useMemo(() => {
    let from: number
    let to: number
    let brand: string

    if (typeof filtersOrMonths === "number") {
      brand = explicitBrand ?? "all"
      const d = new Date(NOW.getFullYear(), NOW.getMonth() - filtersOrMonths + 1, 1)
      from = startOfDay(d).getTime()
      to = Number.POSITIVE_INFINITY
    } else {
      brand = filtersOrMonths.brand ?? "all"
      const bounds = resolveDateBounds(filtersOrMonths)
      from = bounds.from
      to = bounds.to
    }

    const brandOk = (b: string) => brand === "all" || b === brand

    const spendRows = spend.filter((s) => {
      if (!brandOk(s.brand)) return false
      const sStartStr = s.startDate || (s.month ? `${s.month}-01` : "")
      const sEndStr = s.endDate || s.startDate || (s.month ? `${s.month}-28` : "")
      if (!sStartStr) return true
      const sStart = startOfDay(new Date(`${sStartStr}T00:00:00`)).getTime()
      const sEnd = endOfDay(new Date(`${sEndStr}T00:00:00`)).getTime()
      return sStart <= to && sEnd >= from
    })

    const isMarketingLead = (l: Lead) => l.leadType === "marketing"

    const leadRows = leads.filter((l) => {
      if (!brandOk(l.brand)) return false
      if (!isMarketingLead(l)) return false
      const created = new Date(l.createdAt).getTime()
      return created >= from && created <= to
    })

    const leadById = new Map(leadRows.map((l) => [l.id, l]))
    const bookingRows = bookings.filter((b) => leadById.has(b.leadId) && b.status !== "cancelled")

    const byCampaign = new Map<string, RoiRow>()
    spendRows.forEach((s) => {
      if (!s.campaign) return
      const row = byCampaign.get(s.campaign) ?? {
        key: s.campaign,
        campaign: s.campaign,
        channel: s.channel,
        sourceId: s.sourceId,
        spend: 0,
        leads: 0,
        bookings: 0,
        revenue: 0,
        cpl: 0,
        roi: 0,
      }
      row.spend += s.amountSar
      byCampaign.set(s.campaign, row)
    })

    // Also include any campaign names tagged directly on marketing leads in this period
    leadRows.forEach((l) => {
      if (l.campaign && !byCampaign.has(l.campaign)) {
        byCampaign.set(l.campaign, {
          key: l.campaign,
          campaign: l.campaign,
          channel: l.sourceId || "Marketing",
          sourceId: l.sourceId || "",
          spend: 0,
          leads: 0,
          bookings: 0,
          revenue: 0,
          cpl: 0,
          roi: 0,
        })
      }
    })
    byCampaign.forEach((row) => {
      const src = leadRows.filter((l) => {
        // Direct campaign attribution (Primary)
        if (l.campaign && l.campaign.trim().toLowerCase() === row.campaign.trim().toLowerCase()) {
          return true
        }
        // Fallback for leads without specific campaign tagged: match channel/source
        if (!l.campaign) {
          if (row.sourceId && l.sourceId === row.sourceId) return true
          const ch = (row.channel || "").toLowerCase()
          const s = (l.sourceId || "").toLowerCase()
          if (ch && s) {
            if (ch.includes("instagram") && (s.includes("instagram") || s.includes("meta"))) return true
            if (ch.includes("meta") && (s.includes("meta") || s.includes("facebook") || s.includes("instagram")))
              return true
            if (ch.includes("google") && s.includes("google")) return true
            if (ch.includes("tiktok") && s.includes("tiktok")) return true
            if (ch.includes("snapchat") && s.includes("snapchat")) return true
            if (ch.includes("referral") && s.includes("referral")) return true
            if (ch.includes("organic") && (s.includes("seo") || s.includes("website") || s.includes("organic")))
              return true
            if (ch.includes(s) || s.includes(ch)) return true
          }
        }
        return false
      })
      row.leads = src.length
      const ids = new Set(src.map((l) => l.id))
      const bk = bookingRows.filter((b) => ids.has(b.leadId))
      row.bookings = Math.max(src.filter((l) => l.status === "booked").length, bk.length)
      row.revenue = computeBookedRevenue(src, bk)
      row.cpl = row.leads ? row.spend / row.leads : 0
      row.roi = row.spend ? row.revenue / row.spend : 0
    })

    const monthKeys: string[] = []
    const nowMonth = new Date()
    for (let i = 5; i >= 0; i--) {
      const d = new Date(nowMonth.getFullYear(), nowMonth.getMonth() - i, 1)
      monthKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`)
    }

    const monthly = monthKeys.map((k) => {
      const s = spend
        .filter((x) => (x.month === k || (x.startDate && x.startDate.startsWith(k))) && brandOk(x.brand))
        .reduce((a, x) => a + x.amountSar, 0)
      const l = leads.filter((x) => monthKey(x.createdAt) === k && brandOk(x.brand) && isMarketingLead(x))
      const ids = new Set(l.map((x) => x.id))
      const bk = bookings.filter((b) => ids.has(b.leadId) && b.status !== "cancelled")
      const rev = computeBookedRevenue(l, bk)
      return { month: k, spend: s, leads: l.length, revenue: rev, cpl: l.length ? s / l.length : 0 }
    })

    const totals = {
      spend: spendRows.reduce((s, x) => s + x.amountSar, 0),
      leads: leadRows.length,
      revenue: computeBookedRevenue(leadRows, bookingRows),
      bookings: Math.max(leadRows.filter((l) => l.status === "booked").length, bookingRows.length),
    }

    return {
      rows: [...byCampaign.values()].sort((a, b) => b.roi - a.roi),
      monthly,
      totals: {
        ...totals,
        cpl: totals.leads ? totals.spend / totals.leads : 0,
        roi: totals.spend ? totals.revenue / totals.spend : 0,
      },
    }
  }, [spend, leads, bookings, filtersOrMonths, explicitBrand])
}
