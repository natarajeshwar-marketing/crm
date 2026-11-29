export type Role = "agent" | "admin" | "marketing" | (string & {})

export type Brand = "MServe" | "MServe Home" | "MServe Business"

export type EntryType = "self_entered" | "supervisor_assigned"

export type LeadType = "marketing" | "direct" | "recurring"

export type LeadStatusKey =
  "new" | "contacted" | "interested" | "followup" | "booked" | "invalid" | "lost"

export type BookingStatus = "scheduled" | "rescheduled" | "cancelled"

export type BookingType = "one_off" | "weekly" | "monthly"

export type FollowUpMethod = "call" | "whatsapp" | "visit"

export type FollowUpStatus = "pending" | "done" | "cancelled"

export interface User {
  id: string
  name: string
  email: string
  phone: string
  password?: string
  role: Role
  active: boolean
  joinedAt: string
  avatarColor: string
  avatarUrl?: string | null
  brand: Brand
}

export interface LeadStatus {
  id: LeadStatusKey
  name: string
  order: number
  color: string
  active: boolean
}

export interface TaxonomyItem {
  id: string
  name: string
  active: boolean
  modules?: string[]
}

export interface Remark {
  id: string
  leadId: string
  authorId: string
  text: string
  createdAt: string
}

export interface StatusChange {
  id: string
  leadId: string
  from: LeadStatusKey | null
  to: LeadStatusKey
  changedBy: string
  changedAt: string
}

export interface Lead {
  id: string
  ref: string
  customerName: string
  phone: string
  secondaryPhone?: string
  sourceId: string
  serviceId: string
  status: LeadStatusKey
  assignedAgentId: string | null
  entryType: EntryType
  createdBy: string
  brand: Brand
  location: string
  zone?: string
  leadType?: LeadType
  campaign?: string | null
  createdAt: string
  lastContactedAt: string | null
  estimatedValue: number
}

export interface FollowUp {
  id: string
  leadId: string
  agentId: string
  dueAt: string
  method: FollowUpMethod
  status: FollowUpStatus
  note: string
  outcome?: string
  completedAt?: string
  reminderSentAt: string | null
}

export interface Booking {
  id: string
  ref: string
  leadId: string
  customerName: string
  phone: string
  serviceId: string
  serviceDate: string
  timeSlot: string
  propertyType: string
  location: string
  amountSar: number
  status: BookingStatus
  agentId: string
  brand: Brand
  createdAt: string
  bookingType?: BookingType
  frequency?: string | null
  daysOfWeek?: string[]
  endDate?: string | null
  totalVisits?: number
}

export interface MarketingSpend {
  id: string
  campaign: string
  channel: string
  sourceId: string
  startDate?: string
  endDate?: string
  month: string
  amountSar: number
  brand: Brand
  notes?: string | null
}

export interface ImportBatch {
  id: string
  fileName: string
  sourceType: "excel" | "csv" | "screenshot"
  uploadedBy: string
  totalRows: number
  importedRows: number
  flaggedRows: number
  status: "completed" | "partial" | "failed"
  createdAt: string
}

export interface AppNotification {
  id: string
  userId: string
  type: "followup_due" | "lead_assigned" | "booking_confirmed" | "import_complete"
  title: string
  body: string
  createdAt: string
  readAt: string | null
}
