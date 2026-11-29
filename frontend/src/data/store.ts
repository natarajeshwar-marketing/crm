import { create } from "zustand"
import { toast } from "sonner"
import type {
  AppNotification,
  Booking,
  BookingStatus,
  FollowUp,
  ImportBatch,
  Lead,
  LeadStatus,
  LeadStatusKey,
  MarketingSpend,
  Remark,
  StatusChange,
  TaxonomyItem,
  User,
} from "./types"
import { registerTaxonomyResolvers } from "./taxonomy"
import {
  AUTH_TOKEN_KEY,
  apiRequest,
  getStoredAuthToken,
  setOnUnauthorized,
  setStoredAuthToken,
} from "@/lib/api"

const AUTH_STORAGE_KEY = "mserve-auth-user"

// Ensure no application data or user data remains in localStorage
if (typeof window !== "undefined") {
  try {
    window.localStorage.removeItem("mserve-lead-manager-demo")
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
    window.localStorage.removeItem(AUTH_TOKEN_KEY)
  } catch {
    // ignore storage errors
  }
}

const getStoredUserId = (): string | null => {
  if (typeof window === "undefined") return null
  try {
    return window.sessionStorage.getItem(AUTH_STORAGE_KEY)
  } catch {
    return null
  }
}

const setStoredUserId = (userId: string | null) => {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
    if (userId) {
      window.sessionStorage.setItem(AUTH_STORAGE_KEY, userId)
    } else {
      window.sessionStorage.removeItem(AUTH_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

let idc = 0
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(++idc).toString(36)}`
const twoDaysFromNowIso = () => new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString()
const threeDaysFromNowIso = () => {
  const d = new Date()
  d.setDate(d.getDate() + 3)
  d.setHours(9, 0, 0, 0)
  return d.toISOString()
}

const nextLeadRef = (leads: Lead[]) => {
  const max = leads.reduce((m, l) => {
    const n = Number.parseInt(l.ref.replace(/^LD-/, ""), 10)
    return Number.isFinite(n) && n > m ? n : m
  }, 1000)
  return `LD-${max + 1}`
}

const nextBookingRef = (bookings: Booking[]) => {
  const max = bookings.reduce((m, b) => {
    const n = Number.parseInt(b.ref.replace(/^BK-/, ""), 10)
    return Number.isFinite(n) && n > m ? n : m
  }, 2000)
  return `BK-${max + 1}`
}

const resolveValidAgentId = (
  users: User[],
  ...candidates: Array<string | null | undefined>
): string => {
  const validIds = new Set(users.map((u) => u.id))
  for (const raw of candidates) {
    const id = raw?.trim()
    if (id && validIds.has(id)) return id
  }
  return users.find((u) => u.active)?.id ?? users[0]?.id ?? ""
}

interface AppState {
  currentUserId: string
  isAuthenticated: boolean
  isHydrating: boolean
  selectedAgentId: string | null
  backendConnected: boolean
  users: User[]
  leads: Lead[]
  remarks: Remark[]
  statusHistory: StatusChange[]
  followUps: FollowUp[]
  bookings: Booking[]
  marketingSpend: MarketingSpend[]
  importBatches: ImportBatch[]
  notifications: AppNotification[]
  statuses: LeadStatus[]
  services: TaxonomyItem[]
  sources: TaxonomyItem[]
  roles: TaxonomyItem[]
  channels: TaxonomyItem[]
  zones: TaxonomyItem[]

  hydrateFromBackend: () => Promise<void>
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => void
  setCurrentUser: (id: string) => void
  setSelectedAgentId: (id: string | null) => void

  createLead: (input: Omit<Lead, "id" | "ref" | "createdAt" | "lastContactedAt">) => Lead
  updateLead: (id: string, patch: Partial<Lead>) => void
  setLeadStatus: (ids: string[], status: LeadStatusKey) => void
  assignLeads: (ids: string[], agentId: string) => void
  deleteLeads: (ids: string[]) => void

  addRemark: (leadId: string, text: string) => void

  scheduleFollowUp: (input: Omit<FollowUp, "id" | "status" | "reminderSentAt">) => void
  completeFollowUp: (id: string, outcome: string, options?: { noAnswer?: boolean }) => { nextFollowUpScheduled: boolean; leadLost: boolean }
  snoozeFollowUp: (id: string, dueAt: string) => void

  createBooking: (input: Omit<Booking, "id" | "ref" | "createdAt">) => Booking
  updateBooking: (id: string, patch: Partial<Booking>) => void
  setBookingStatus: (id: string, status: BookingStatus) => void
  deleteBooking: (id: string) => void

  upsertSpend: (input: Omit<MarketingSpend, "id"> & { id?: string }) => void
  deleteSpend: (id: string) => void
  updateCampaign: (oldName: string, newName: string, channel?: string) => Promise<void>
  deleteCampaign: (name: string) => Promise<void>

  upsertUser: (input: Omit<User, "id"> & { id?: string }) => void
  resetUserPassword: (id: string, password: string) => void
  toggleUserActive: (id: string) => void
  deleteUser: (id: string) => void

  upsertTaxonomy: (
    kind: "services" | "sources" | "roles" | "channels" | "zones",
    item: TaxonomyItem,
  ) => void
  toggleTaxonomy: (
    kind: "services" | "sources" | "roles" | "channels" | "zones",
    id: string,
  ) => void
  deleteTaxonomy: (
    kind: "services" | "sources" | "roles" | "channels" | "zones",
    id: string,
  ) => void
  updateStatusColor: (id: LeadStatusKey, patch: Partial<LeadStatus>) => void

  commitImport: (
    batch: Omit<ImportBatch, "id" | "createdAt">,
    leads?: Array<Partial<Lead> & { remark?: string }>,
  ) => Promise<void> | void
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
}

const initial = () => ({
  users: [] as User[],
  leads: [] as Lead[],
  remarks: [] as Remark[],
  statusHistory: [] as StatusChange[],
  followUps: [] as FollowUp[],
  bookings: [] as Booking[],
  marketingSpend: [] as MarketingSpend[],
  importBatches: [] as ImportBatch[],
  notifications: [] as AppNotification[],
  statuses: [] as LeadStatus[],
  services: [] as TaxonomyItem[],
  sources: [] as TaxonomyItem[],
  roles: [] as TaxonomyItem[],
  channels: [] as TaxonomyItem[],
  zones: [] as TaxonomyItem[],
})

const syncQueue: Array<() => Promise<unknown>> = []
let syncing = false
const sync = (task: Promise<unknown> | (() => Promise<unknown>)) => {
  const fn = typeof task === "function" ? task : () => task
  syncQueue.push(fn)
  if (syncing) return
  syncing = true
  ;(async () => {
    while (syncQueue.length > 0) {
      const next = syncQueue.shift()!
      try {
        await next()
      } catch (err) {
        console.error("[Backend Sync Error]", err)
        toast.error("Failed to sync change with server", {
          description: err instanceof Error ? err.message : "Please check your network connection.",
        })
      }
    }
    syncing = false
  })()
}

const rawStoredUserId = getStoredUserId()
const initialAuthToken = getStoredAuthToken()
const initialStoredUserId =
  rawStoredUserId && initialAuthToken ? rawStoredUserId : null

if (rawStoredUserId && !initialStoredUserId) {
  setStoredUserId(null)
  setStoredAuthToken(null)
}

export const useApp = create<AppState>()((set, get) => ({
  currentUserId: initialStoredUserId ?? "",
  isAuthenticated: Boolean(initialAuthToken),
  isHydrating: Boolean(initialAuthToken),
  selectedAgentId: null,
  backendConnected: false,
  ...initial(),

      hydrateFromBackend: async () => {
        const token = getStoredAuthToken()
        if (!token) {
          setStoredUserId(null)
          setStoredAuthToken(null)
          set({
            currentUserId: "",
            isAuthenticated: false,
            isHydrating: false,
          })
          return
        }

        try {
          const data = await apiRequest<Partial<AppState> & { currentUser?: User }>("/bootstrap")
          const normalizedUsers = data.users ?? []
          const storedId = getStoredUserId()
          const matchedUser =
            data.currentUser ??
            normalizedUsers.find((u) => u.id === (storedId || get().currentUserId)) ??
            normalizedUsers.find((u) => u.active)

          const validSession = Boolean(matchedUser && matchedUser.active)
          if (validSession && matchedUser) {
            setStoredUserId(matchedUser.id)
          } else {
            setStoredUserId(null)
            setStoredAuthToken(null)
          }
          set({
            ...data,
            users: normalizedUsers,
            statuses: data.statuses ?? [],
            services: data.services ?? [],
            sources: data.sources ?? [],
            roles: data.roles ?? [],
            channels: data.channels ?? [],
            zones: data.zones ?? [],
            backendConnected: true,
            isHydrating: false,
            currentUserId: validSession && matchedUser ? matchedUser.id : "",
            isAuthenticated: validSession,
          })
        } catch (err) {
          const msg = err instanceof Error ? err.message : ""
          if (msg.startsWith("API 401:")) {
            setStoredUserId(null)
            setStoredAuthToken(null)
            set({
              currentUserId: "",
              isAuthenticated: false,
              isHydrating: false,
            })
            return
          }
          set({
            backendConnected: false,
            isHydrating: false,
          })
        }
      },

      login: async (email, password) => {
        const cleanEmail = email.trim().toLowerCase()
        if (!cleanEmail || !password) {
          return { ok: false, error: "Please enter your email and password." }
        }

        try {
          const res = await apiRequest<{ user: User; token: string }>("/auth/login", {
            method: "POST",
            body: JSON.stringify({ email: cleanEmail, password }),
          })
          const loggedInUser: User = res.user
          setStoredUserId(loggedInUser.id)
          setStoredAuthToken(res.token)
          set((s) => ({
            currentUserId: loggedInUser.id,
            isAuthenticated: true,
            isHydrating: false,
            users: s.users.some((u) => u.id === loggedInUser.id)
              ? s.users.map((u) => (u.id === loggedInUser.id ? loggedInUser : u))
              : [loggedInUser, ...s.users],
          }))
          void get().hydrateFromBackend()
          return { ok: true }
        } catch (err) {
          const msg = err instanceof Error ? err.message : ""
          if (msg.startsWith("API 401:")) {
            const raw = msg.replace(/^API 401:\s*/, "")
            try {
              const parsed = JSON.parse(raw) as { message?: string | string[] }
              const serverMsg = Array.isArray(parsed.message)
                ? parsed.message[0]
                : parsed.message
              return { ok: false, error: serverMsg || "Invalid email or password." }
            } catch {
              return { ok: false, error: "Invalid email or password." }
            }
          }

          return {
            ok: false,
            error: "Unable to reach the authentication server. Please ensure the backend is running.",
          }
        }
      },

      logout: () => {
        setStoredUserId(null)
        setStoredAuthToken(null)
        set({
          currentUserId: "",
          isAuthenticated: false,
          isHydrating: false,
          selectedAgentId: null,
        })
      },

      setCurrentUser: (id) => {
        setStoredUserId(id)
        set({ currentUserId: id, isAuthenticated: true })
      },
      setSelectedAgentId: (id) => set({ selectedAgentId: id }),

      createLead: (input) => {
        const lead: Lead = {
          ...input,
          id: uid("l"),
          ref: nextLeadRef(get().leads),
          createdAt: new Date().toISOString(),
          lastContactedAt: null,
        }
        const statusChange: StatusChange = {
          id: uid("sh"),
          leadId: lead.id,
          from: null,
          to: lead.status,
          changedBy: get().currentUserId,
          changedAt: lead.createdAt,
        }
        set((s) => {
          const autoFollowUp: FollowUp | null =
            lead.status === "followup" &&
            !s.followUps.some((f) => f.leadId === lead.id && f.status === "pending")
              ? {
                  id: `f-auto-${lead.id}`,
                  leadId: lead.id,
                  agentId: lead.assignedAgentId ?? lead.createdBy ?? s.currentUserId,
                  dueAt: twoDaysFromNowIso(),
                  method: lead.sourceId === "whatsapp" ? "whatsapp" : "call",
                  status: "pending",
                  note: "Follow-up required",
                  reminderSentAt: null,
                }
              : null
          const autoBooking: Booking | null =
            lead.status === "booked" && !s.bookings.some((b) => b.leadId === lead.id)
              ? {
                  id: `b-auto-${lead.id}`,
                  ref: nextBookingRef(s.bookings),
                  leadId: lead.id,
                  customerName: lead.customerName,
                  phone: lead.phone,
                  serviceId: lead.serviceId,
                  serviceDate: threeDaysFromNowIso(),
                  timeSlot: "10:00",
                  propertyType: "Villa",
                  location: lead.location || "Riyadh",
                  amountSar: Number(lead.estimatedValue || 0),
                  status: "scheduled",
                  agentId: resolveValidAgentId(
                    s.users,
                    lead.assignedAgentId,
                    s.currentUserId,
                    lead.createdBy,
                  ),
                  brand: lead.brand,
                  bookingType: "one_off",
                  frequency: "One-time visit",
                  daysOfWeek: [],
                  endDate: null,
                  totalVisits: 1,
                  createdAt: lead.createdAt,
                }
              : null
          return {
            leads: [lead, ...s.leads],
            statusHistory: [statusChange, ...s.statusHistory],
            followUps: autoFollowUp ? [autoFollowUp, ...s.followUps] : s.followUps,
            bookings: autoBooking ? [autoBooking, ...s.bookings] : s.bookings,
          }
        })
        sync(() =>
          apiRequest("/leads", {
            method: "POST",
            body: JSON.stringify({
              ...lead,
              statusChangeId: statusChange.id,
              changedBy: statusChange.changedBy,
            }),
          }),
        )
        return lead
      },

      updateLead: (id, patch) => {
        const currentUserId = get().currentUserId
        const statusChangeId = uid("sh")
        set((s) => {
          const existing = s.leads.find((l) => l.id === id)
          const updatedLead = existing ? { ...existing, ...patch } : undefined
          const history =
            existing && patch.status && patch.status !== existing.status
              ? [
                  {
                    id: statusChangeId,
                    leadId: id,
                    from: existing.status,
                    to: patch.status,
                    changedBy: s.currentUserId,
                    changedAt: new Date().toISOString(),
                  },
                  ...s.statusHistory,
                ]
              : s.statusHistory

          let nextFollowUps = patch.assignedAgentId
            ? s.followUps.map((f) =>
                f.leadId === id && f.status === "pending"
                  ? { ...f, agentId: patch.assignedAgentId! }
                  : f,
              )
            : s.followUps

          let nextBookings = patch.assignedAgentId
            ? s.bookings.map((b) =>
                b.leadId === id && (b.status === "scheduled" || b.status === "rescheduled")
                  ? { ...b, agentId: patch.assignedAgentId! }
                  : b,
              )
            : s.bookings

          if (
            updatedLead &&
            updatedLead.status === "followup" &&
            !nextFollowUps.some((f) => f.leadId === id && f.status === "pending")
          ) {
            const latestRemark = s.remarks
              .filter((r) => r.leadId === id)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
            nextFollowUps = [
              {
                id: `f-auto-${id}`,
                leadId: id,
                agentId:
                  updatedLead.assignedAgentId ?? updatedLead.createdBy ?? s.currentUserId,
                dueAt: twoDaysFromNowIso(),
                method: updatedLead.sourceId === "whatsapp" ? "whatsapp" : "call",
                status: "pending",
                note: latestRemark?.text || "Follow-up required",
                reminderSentAt: null,
              },
              ...nextFollowUps,
            ]
          }

          if (
            updatedLead &&
            updatedLead.status === "booked" &&
            !nextBookings.some((b) => b.leadId === id)
          ) {
            nextBookings = [
              {
                id: `b-auto-${id}`,
                ref: nextBookingRef(nextBookings),
                leadId: id,
                customerName: updatedLead.customerName,
                phone: updatedLead.phone,
                serviceId: updatedLead.serviceId,
                serviceDate: threeDaysFromNowIso(),
                timeSlot: "10:00",
                propertyType: "Villa",
                location: updatedLead.location || "Riyadh",
                amountSar: Number(updatedLead.estimatedValue || 0),
                status: "scheduled",
                agentId: resolveValidAgentId(
                  s.users,
                  updatedLead.assignedAgentId,
                  s.currentUserId,
                  updatedLead.createdBy,
                ),
                brand: updatedLead.brand,
                createdAt: new Date().toISOString(),
              },
              ...nextBookings,
            ]
          }

          return {
            leads: s.leads.map((l) => (l.id === id ? { ...l, ...patch } : l)),
            statusHistory: history,
            followUps: nextFollowUps,
            bookings: nextBookings,
          }
        })
        sync(() =>
          apiRequest(`/leads/${id}`, {
            method: "PATCH",
            body: JSON.stringify({ ...patch, changedBy: currentUserId, statusChangeId }),
          }),
        )
      },

      setLeadStatus: (ids, status) => {
        const now = new Date().toISOString()
        const changedBy = get().currentUserId
        set((s) => {
          const changes: StatusChange[] = []
          const newFollowUps: FollowUp[] = []
          let nextBookings = [...s.bookings]
          const leads = s.leads.map((l) => {
            if (!ids.includes(l.id)) return l
            if (l.status !== status) {
              changes.push({
                id: uid("sh"),
                leadId: l.id,
                from: l.status,
                to: status,
                changedBy: s.currentUserId,
                changedAt: now,
              })
            }
            if (
              status === "followup" &&
              !s.followUps.some((f) => f.leadId === l.id && f.status === "pending")
            ) {
              const latestRemark = s.remarks
                .filter((r) => r.leadId === l.id)
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
              newFollowUps.push({
                id: `f-auto-${l.id}`,
                leadId: l.id,
                agentId: l.assignedAgentId ?? l.createdBy ?? s.currentUserId,
                dueAt: twoDaysFromNowIso(),
                method: l.sourceId === "whatsapp" ? "whatsapp" : "call",
                status: "pending",
                note: latestRemark?.text || "Follow-up required",
                reminderSentAt: null,
              })
            }
            if (status === "booked" && !nextBookings.some((b) => b.leadId === l.id)) {
              const autoBk: Booking = {
                id: `b-auto-${l.id}`,
                ref: nextBookingRef(nextBookings),
                leadId: l.id,
                customerName: l.customerName,
                phone: l.phone,
                serviceId: l.serviceId,
                serviceDate: threeDaysFromNowIso(),
                timeSlot: "10:00",
                propertyType: "Villa",
                location: l.location || "Riyadh",
                amountSar: Number(l.estimatedValue || 0),
                status: "scheduled",
                agentId: resolveValidAgentId(
                  s.users,
                  l.assignedAgentId,
                  s.currentUserId,
                  l.createdBy,
                ),
                brand: l.brand,
                bookingType: "one_off",
                frequency: "One-time visit",
                daysOfWeek: [],
                endDate: null,
                totalVisits: 1,
                createdAt: now,
              }
              nextBookings = [autoBk, ...nextBookings]
            }
            return l.status === status ? l : { ...l, status, lastContactedAt: now }
          })
          return {
            leads,
            statusHistory: [...changes, ...s.statusHistory],
            followUps: [...newFollowUps, ...s.followUps],
            bookings: nextBookings,
          }
        })
        sync(() =>
          apiRequest("/leads/bulk-status", {
            method: "POST",
            body: JSON.stringify({ ids, status, changedBy, now }),
          }),
        )
      },

      assignLeads: (ids, agentId) => {
        set((s) => ({
          leads: s.leads.map((l) =>
            ids.includes(l.id)
              ? { ...l, assignedAgentId: agentId, entryType: "supervisor_assigned" }
              : l,
          ),
          followUps: s.followUps.map((f) =>
            ids.includes(f.leadId) && f.status === "pending" ? { ...f, agentId } : f,
          ),
          bookings: s.bookings.map((b) =>
            ids.includes(b.leadId) && (b.status === "scheduled" || b.status === "rescheduled")
              ? { ...b, agentId }
              : b,
          ),
        }))
        sync(() =>
          apiRequest("/leads/bulk-assign", {
            method: "POST",
            body: JSON.stringify({ ids, agentId }),
          }),
        )
      },

      deleteLeads: (ids) => {
        set((s) => ({
          leads: s.leads.filter((l) => !ids.includes(l.id)),
          bookings: s.bookings.filter((b) => !ids.includes(b.leadId)),
          followUps: s.followUps.filter((f) => !ids.includes(f.leadId)),
          remarks: s.remarks.filter((r) => !ids.includes(r.leadId)),
          statusHistory: s.statusHistory.filter((h) => !ids.includes(h.leadId)),
        }))
        sync(() =>
          apiRequest("/leads/bulk-delete", {
            method: "POST",
            body: JSON.stringify({ ids }),
          }),
        )
      },

      addRemark: (leadId, text) => {
        const remark: Remark = {
          id: uid("r"),
          leadId,
          authorId: get().currentUserId,
          text,
          createdAt: new Date().toISOString(),
        }
        set((s) => ({
          remarks: [remark, ...s.remarks],
          leads: s.leads.map((l) =>
            l.id === leadId ? { ...l, lastContactedAt: remark.createdAt } : l,
          ),
          followUps: s.followUps.map((f) =>
            f.id === `f-auto-${leadId}` &&
            f.status === "pending" &&
            f.note === "Follow-up required"
              ? { ...f, note: text }
              : f,
          ),
        }))
        sync(() =>
          apiRequest(`/leads/${leadId}/remarks`, {
            method: "POST",
            body: JSON.stringify(remark),
          }),
        )
      },

      scheduleFollowUp: (input) => {
        const followUp: FollowUp = {
          ...input,
          id: uid("f"),
          status: "pending",
          reminderSentAt: null,
        }
        set((s) => ({
          followUps: [followUp, ...s.followUps],
        }))
        sync(
          apiRequest("/followups", {
            method: "POST",
            body: JSON.stringify(followUp),
          }),
        )
      },

      completeFollowUp: (id, outcome, options) => {
        const completedAt = new Date().toISOString()
        const remarkId = uid("r")
        const authorId = get().currentUserId
        const isNoAnswer = Boolean(
          options?.noAnswer || outcome.toLowerCase().includes("no answer"),
        )
        let leadLost = false
        let nextFollowUpScheduled = false

        set((s) => {
          let fu = s.followUps.find((f) => f.id === id)
          let nextFollowUps = s.followUps
          if (!fu && id.startsWith("f-auto-")) {
            const leadId = id.slice("f-auto-".length)
            const lead = s.leads.find((l) => l.id === leadId)
            if (lead) {
              fu = {
                id,
                leadId: lead.id,
                agentId: lead.assignedAgentId ?? lead.createdBy ?? s.currentUserId,
                dueAt: lead.lastContactedAt ?? lead.createdAt,
                method: lead.sourceId === "whatsapp" ? "whatsapp" : "call",
                status: "done",
                note: "Follow-up required",
                outcome,
                completedAt,
                reminderSentAt: null,
              }
              nextFollowUps = [fu, ...s.followUps]
            }
          } else {
            nextFollowUps = s.followUps.map((f) =>
              f.id === id ? { ...f, status: "done", outcome, completedAt } : f,
            )
          }

          let updatedLeads = s.leads
          let updatedStatusHistory = s.statusHistory

          if (fu && isNoAnswer) {
            const leadId = fu.leadId
            const priorNoAnswers = nextFollowUps.filter(
              (f) =>
                f.leadId === leadId &&
                f.status === "done" &&
                f.id !== id &&
                f.outcome?.toLowerCase().includes("no answer"),
            ).length
            const totalNoAnswers = priorNoAnswers + 1

            if (totalNoAnswers >= 3) {
              leadLost = true
              updatedLeads = s.leads.map((l) =>
                l.id === leadId ? { ...l, status: "lost", lastContactedAt: completedAt } : l,
              )
              updatedStatusHistory = [
                {
                  id: uid("sh"),
                  leadId,
                  from: "followup",
                  to: "lost",
                  changedBy: authorId,
                  changedAt: completedAt,
                },
                ...s.statusHistory,
              ]
            } else {
              nextFollowUpScheduled = true
              const d = new Date()
              d.setDate(d.getDate() + 2)
              d.setHours(10, 0, 0, 0)
              const nextFu: FollowUp = {
                id: uid("f"),
                leadId,
                agentId: fu.agentId,
                dueAt: d.toISOString(),
                method: fu.method,
                status: "pending",
                note: `Follow-up #${totalNoAnswers + 1} (Previous: No answer)`,
                outcome: undefined,
                completedAt: undefined,
                reminderSentAt: null,
              }
              nextFollowUps = [nextFu, ...nextFollowUps]
            }
          }

          const remarkText = `Follow-up completed: ${outcome}${
            leadLost
              ? " — 3 follow-ups unanswered, marked as Lost"
              : isNoAnswer
                ? " (Follow-up scheduled in 2 days)"
                : ""
          }`

          return {
            followUps: nextFollowUps,
            statusHistory: updatedStatusHistory,
            remarks: fu
              ? [
                  {
                    id: remarkId,
                    leadId: fu.leadId,
                    authorId: s.currentUserId,
                    text: remarkText,
                    createdAt: completedAt,
                  },
                  ...s.remarks,
                ]
              : s.remarks,
            leads: fu
              ? updatedLeads.map((l) =>
                  l.id === fu.leadId ? { ...l, lastContactedAt: completedAt } : l,
                )
              : updatedLeads,
          }
        })
        sync(
          apiRequest(`/followups/${id}/complete`, {
            method: "POST",
            body: JSON.stringify({
              outcome,
              completedAt,
              remarkId,
              authorId,
              noAnswer: isNoAnswer,
            }),
          }),
        )
        return { nextFollowUpScheduled, leadLost }
      },

      snoozeFollowUp: (id, dueAt) => {
        set((s) => {
          const exists = s.followUps.some((f) => f.id === id)
          if (!exists && id.startsWith("f-auto-")) {
            const leadId = id.slice("f-auto-".length)
            const lead = s.leads.find((l) => l.id === leadId)
            if (lead) {
              const latestRemark = s.remarks
                .filter((r) => r.leadId === lead.id)
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
              return {
                followUps: [
                  {
                    id,
                    leadId: lead.id,
                    agentId: lead.assignedAgentId ?? lead.createdBy ?? s.currentUserId,
                    dueAt,
                    method: lead.sourceId === "whatsapp" ? "whatsapp" : "call",
                    status: "pending",
                    note: latestRemark?.text || "Follow-up required",
                    reminderSentAt: null,
                  },
                  ...s.followUps,
                ],
              }
            }
          }
          return {
            followUps: s.followUps.map((f) =>
              f.id === id ? { ...f, dueAt, reminderSentAt: null } : f,
            ),
          }
        })
        sync(
          apiRequest(`/followups/${id}/snooze`, {
            method: "PATCH",
            body: JSON.stringify({ dueAt }),
          }),
        )
      },

      createBooking: (input) => {
        const now = new Date().toISOString()
        const state = get()
        const targetLead = state.leads.find((l) => l.id === input.leadId)
        const resolvedAgentId = resolveValidAgentId(
          state.users,
          input.agentId,
          targetLead?.assignedAgentId,
          state.currentUserId,
          targetLead?.createdBy,
        )
        const autoPlaceholderId = `b-auto-${input.leadId}`
        const filteredExistingBookings = state.bookings.filter(
          (b) => !(b.id === autoPlaceholderId && b.amountSar === 0),
        )
        const booking: Booking = {
          ...input,
          agentId: resolvedAgentId,
          id: uid("b"),
          ref: nextBookingRef(filteredExistingBookings),
          createdAt: now,
        }
        const statusChangeId = uid("sh")
        const changedBy = state.currentUserId

        set((s) => {
          const changes = s.leads
            .filter((l) => l.id === input.leadId && l.status !== "booked")
            .map((l) => ({
              id: statusChangeId,
              leadId: l.id,
              from: l.status,
              to: "booked" as LeadStatusKey,
              changedBy: s.currentUserId,
              changedAt: now,
            }))
          return {
            bookings: [
              booking,
              ...s.bookings.filter((b) => !(b.id === autoPlaceholderId && b.amountSar === 0)),
            ],
            leads: s.leads.map((l) =>
              l.id === input.leadId
                ? {
                    ...l,
                    status: "booked",
                    lastContactedAt: now,
                    estimatedValue:
                      booking.amountSar > 0 ? booking.amountSar : l.estimatedValue,
                    assignedAgentId: l.assignedAgentId || resolvedAgentId || null,
                  }
                : l,
            ),
            statusHistory: [...changes, ...s.statusHistory],
          }
        })
        sync(() =>
          apiRequest("/bookings", {
            method: "POST",
            body: JSON.stringify({ ...booking, statusChangeId, changedBy }),
          }),
        )
        return booking
      },

      updateBooking: (id, patch) => {
        set((s) => {
          const existing = s.bookings.find((b) => b.id === id)
          const bookings = s.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b))
          const leads =
            existing && patch.amountSar !== undefined && patch.amountSar > 0
              ? s.leads.map((l) =>
                  l.id === existing.leadId
                    ? { ...l, estimatedValue: Number(patch.amountSar) }
                    : l,
                )
              : s.leads
          return { bookings, leads }
        })
        sync(() =>
          apiRequest(`/bookings/${id}`, {
            method: "PATCH",
            body: JSON.stringify(patch),
          }),
        )
      },

      setBookingStatus: (id, status) => {
        set((s) => ({ bookings: s.bookings.map((b) => (b.id === id ? { ...b, status } : b)) }))
        sync(() =>
          apiRequest(`/bookings/${id}`, {
            method: "PATCH",
            body: JSON.stringify({ status }),
          }),
        )
      },

      deleteBooking: (id) => {
        const now = new Date().toISOString()
        set((s) => {
          const target = s.bookings.find((b) => b.id === id)
          const remainingBookings = s.bookings.filter((b) => b.id !== id)
          if (!target) return { bookings: remainingBookings }

          const hasOtherForLead = remainingBookings.some((b) => b.leadId === target.leadId)
          const lead = s.leads.find((l) => l.id === target.leadId)
          const shouldRevertLead = !hasOtherForLead && lead?.status === "booked"

          return {
            bookings: remainingBookings,
            leads: shouldRevertLead
              ? s.leads.map((l) =>
                  l.id === target.leadId
                    ? { ...l, status: "interested", lastContactedAt: now }
                    : l,
                )
              : s.leads,
            statusHistory: shouldRevertLead
              ? [
                  {
                    id: uid("sh"),
                    leadId: target.leadId,
                    from: "booked",
                    to: "interested",
                    changedBy: s.currentUserId,
                    changedAt: now,
                  },
                  ...s.statusHistory,
                ]
              : s.statusHistory,
          }
        })
        sync(() =>
          apiRequest(`/bookings/${id}`, {
            method: "DELETE",
          }),
        )
      },

      upsertSpend: (input) => {
        const id = input.id ?? uid("ms")
        const record = { ...input, id } as MarketingSpend
        set((s) =>
          input.id && s.marketingSpend.some((m) => m.id === input.id)
            ? {
                marketingSpend: s.marketingSpend.map((m) => (m.id === input.id ? record : m)),
              }
            : {
                marketingSpend: [record, ...s.marketingSpend],
              },
        )
        sync(
          apiRequest("/marketing-spend", {
            method: "POST",
            body: JSON.stringify(record),
          }),
        )
      },

      deleteSpend: (id) => {
        set((s) => ({ marketingSpend: s.marketingSpend.filter((m) => m.id !== id) }))
        sync(
          apiRequest(`/marketing-spend/${id}`, {
            method: "DELETE",
          }),
        )
      },

      updateCampaign: async (oldName, newName, channel) => {
        set((s) => {
          const nextSpend = s.marketingSpend.map((m) => {
            if (m.campaign.toLowerCase() === oldName.toLowerCase()) {
              return {
                ...m,
                campaign: newName || m.campaign,
                channel: channel || m.channel,
              }
            }
            return m
          })
          const nextLeads = s.leads.map((l) => {
            if (l.campaign && l.campaign.toLowerCase() === oldName.toLowerCase()) {
              return {
                ...l,
                campaign: newName || l.campaign,
              }
            }
            return l
          })
          return { marketingSpend: nextSpend, leads: nextLeads }
        })
        await sync(
          apiRequest("/campaigns/update", {
            method: "POST",
            body: JSON.stringify({ oldName, newName, channel }),
          }),
        )
      },

      deleteCampaign: async (name) => {
        set((s) => ({
          marketingSpend: s.marketingSpend.filter(
            (m) => m.campaign.toLowerCase() !== name.toLowerCase(),
          ),
          leads: s.leads.map((l) =>
            l.campaign && l.campaign.toLowerCase() === name.toLowerCase()
              ? { ...l, campaign: null }
              : l,
          ),
        }))
        await sync(
          apiRequest(`/campaigns/${encodeURIComponent(name)}`, {
            method: "DELETE",
          }),
        )
      },

      upsertUser: (input) => {
        const id = input.id ?? uid("u")
        const existing = get().users.find((u) => u.id === id)
        const record = {
          ...existing,
          ...input,
          id,
        } as User
        set((s) =>
          input.id && s.users.some((u) => u.id === input.id)
            ? { users: s.users.map((u) => (u.id === input.id ? record : u)) }
            : { users: [...s.users, record] },
        )
        sync(
          apiRequest("/users", {
            method: "POST",
            body: JSON.stringify(record),
          }),
        )
      },

      resetUserPassword: (id, password) => {
        set((s) => ({
          users: s.users.map((u) => (u.id === id ? { ...u, password } : u)),
        }))
        sync(
          apiRequest(`/users/${id}/reset-password`, {
            method: "PATCH",
            body: JSON.stringify({ password }),
          }),
        )
      },

      toggleUserActive: (id) => {
        set((s) => ({
          users: s.users.map((u) => (u.id === id ? { ...u, active: !u.active } : u)),
        }))
        sync(
          apiRequest(`/users/${id}/toggle-active`, {
            method: "PATCH",
          }),
        )
      },

      deleteUser: (id) => {
        const deletingSelf = get().currentUserId === id
        if (deletingSelf) {
          setStoredUserId(null)
          setStoredAuthToken(null)
        }
        set((s) => ({
          users: s.users.filter((u) => u.id !== id),
          leads: s.leads.map((l) =>
            l.assignedAgentId === id ? { ...l, assignedAgentId: null } : l,
          ),
          followUps: s.followUps.filter((f) => f.agentId !== id),
          bookings: s.bookings.filter((b) => b.agentId !== id),
          remarks: s.remarks.filter((r) => r.authorId !== id),
          notifications: s.notifications.filter((n) => n.userId !== id),
          currentUserId: deletingSelf ? "" : s.currentUserId,
          isAuthenticated: deletingSelf ? false : s.isAuthenticated,
          selectedAgentId: s.selectedAgentId === id ? null : s.selectedAgentId,
        }))
        sync(
          apiRequest(`/users/${id}`, {
            method: "DELETE",
          }),
        )
      },

      upsertTaxonomy: (kind, item) => {
        set((s) => {
          const list = s[kind]
          return {
            [kind]: list.some((i) => i.id === item.id)
              ? list.map((i) => (i.id === item.id ? item : i))
              : [...list, item],
          } as Pick<AppState, "services" | "sources" | "roles" | "channels" | "zones">
        })
        sync(
          apiRequest(`/taxonomy/${kind}`, {
            method: "POST",
            body: JSON.stringify(item),
          }),
        )
      },

      toggleTaxonomy: (kind, id) => {
        set(
          (s) =>
            ({
              [kind]: s[kind].map((i) => (i.id === id ? { ...i, active: !i.active } : i)),
            }) as Pick<AppState, "services" | "sources" | "roles" | "channels" | "zones">,
        )
        sync(
          apiRequest(`/taxonomy/${kind}/${id}/toggle`, {
            method: "PATCH",
          }),
        )
      },

      deleteTaxonomy: (kind, id) => {
        set(
          (s) =>
            ({
              [kind]: s[kind].filter((i) => i.id !== id),
            }) as Pick<AppState, "services" | "sources" | "roles" | "channels" | "zones">,
        )
        sync(
          apiRequest(`/taxonomy/${kind}/${id}`, {
            method: "DELETE",
          }),
        )
      },

      updateStatusColor: (id, patch) => {
        set((s) => ({
          statuses: s.statuses.map((st) => (st.id === id ? { ...st, ...patch } : st)),
        }))
        sync(
          apiRequest(`/statuses/${id}`, {
            method: "PATCH",
            body: JSON.stringify(patch),
          }),
        )
      },

      commitImport: async (batch, leads) => {
        const record: ImportBatch = {
          ...batch,
          id: uid("ib"),
          createdAt: new Date().toISOString(),
        }
        set((s) => ({
          importBatches: [record, ...s.importBatches],
        }))
        try {
          await apiRequest("/imports", {
            method: "POST",
            body: JSON.stringify({ ...record, leads: leads ?? [] }),
          })
          await get().hydrateFromBackend()
        } catch (err) {
          console.error("Failed to commit import", err)
          toast.error("Failed to save imported leads to backend")
        }
      },

      markNotificationRead: (id) => {
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.id === id ? { ...n, readAt: new Date().toISOString() } : n,
          ),
        }))
        sync(
          apiRequest(`/notifications/${id}/read`, {
            method: "PATCH",
          }),
        )
      },

      markAllNotificationsRead: () => {
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.readAt ? n : { ...n, readAt: new Date().toISOString() },
          ),
        }))
        sync(
          apiRequest("/notifications/read-all", {
            method: "POST",
          }),
        )
      },
    }))

registerTaxonomyResolvers({
  getServices: () => useApp.getState().services,
  getSources: () => useApp.getState().sources,
  getStatuses: () => useApp.getState().statuses,
})

setOnUnauthorized(() => {
  setStoredUserId(null)
  setStoredAuthToken(null)
  useApp.setState({
    currentUserId: "",
    isAuthenticated: false,
    isHydrating: false,
    selectedAgentId: null,
  })
})

const ANONYMOUS_USER: User = {
  id: "",
  name: "",
  email: "",
  phone: "",
  role: "",
  active: false,
  joinedAt: "",
  avatarColor: "#94a3b8",
  brand: "MServe",
}

export const isAdminRole = (role?: string) => role === "admin" || role === "super_admin"
export const useCurrentUser = (): User =>
  useApp((s) => s.users.find((u) => u.id === s.currentUserId) ?? ANONYMOUS_USER)
export const useRole = () => useCurrentUser().role
export const useIsAdmin = () => isAdminRole(useRole())
