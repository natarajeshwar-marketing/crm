import type { LeadStatus, TaxonomyItem } from "./types"

export const LEAD_STATUSES: LeadStatus[] = [
  { id: "new", name: "New", order: 1, color: "#2563EB", active: true },
  { id: "contacted", name: "Contacted", order: 2, color: "#0891B2", active: true },
  { id: "interested", name: "Interested", order: 3, color: "#7C3AED", active: true },
  { id: "followup", name: "Follow-up", order: 4, color: "#EF8421", active: true },
  { id: "booked", name: "Booked", order: 5, color: "#16A34A", active: true },
  { id: "invalid", name: "Invalid", order: 6, color: "#64748B", active: true },
  { id: "lost", name: "Lost", order: 7, color: "#DC2626", active: true },
]

export const SERVICES: TaxonomyItem[] = [
  { id: "maid", name: "Maid Service", active: true },
  { id: "driver", name: "Driver Service", active: true },
  { id: "helper", name: "Helper Service", active: true },
  { id: "other", name: "Other", active: true },
]

export const SOURCES: TaxonomyItem[] = [
  { id: "whatsapp", name: "WhatsApp", active: true },
  { id: "direct_call", name: "Direct Call", active: true },
  { id: "referral", name: "Referral", active: true },
  { id: "instagram", name: "Instagram Ads", active: true },
  { id: "google", name: "Google Ads", active: true },
  { id: "website", name: "Website", active: true },
]

export const AD_CHANNELS: TaxonomyItem[] = [
  { id: "instagram_ads", name: "Instagram Ads", active: true },
  { id: "meta_ads", name: "Meta Ads", active: true },
  { id: "google_ads", name: "Google Ads", active: true },
  { id: "tiktok_ads", name: "TikTok Ads", active: true },
  { id: "snapchat_ads", name: "Snapchat Ads", active: true },
  { id: "referral", name: "Referral", active: true },
  { id: "organic_seo", name: "Organic / SEO", active: true },
  { id: "other", name: "Other", active: true },
]

export const ROLES: TaxonomyItem[] = [
  {
    id: "admin",
    name: "Admin",
    active: true,
    modules: [
      "/",
      "/leads",
      "/followups",
      "/bookings",
      "/agents",
      "/marketing",
      "/reports",
      "/import",
      "/settings",
    ],
  },
  {
    id: "manager",
    name: "Manager",
    active: true,
    modules: ["/", "/leads", "/followups", "/bookings", "/agents", "/marketing", "/reports"],
  },
  {
    id: "agent",
    name: "Agent",
    active: true,
    modules: ["/", "/my-leads", "/followups", "/bookings", "/reports", "/import"],
  },
  {
    id: "marketing",
    name: "Marketing",
    active: true,
    modules: ["/", "/leads", "/bookings", "/marketing", "/reports"],
  },
]

export const PROPERTY_TYPES = ["Villa", "Apartment", "Compound", "Office", "Other"]

export const TIME_SLOTS = [
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
  "19:00",
  "20:00",
]

export const LEAD_TYPES = [
  { id: "marketing", name: "Marketing" },
  { id: "direct", name: "Direct / Walk-in" },
  { id: "recurring", name: "Recurring" },
] as const

export const ZONES = ["Riyadh", "Dammam", "Jeddah", "KAEC", "Al Ula"]

export const ZONE_ITEMS: TaxonomyItem[] = [
  { id: "riyadh", name: "Riyadh", active: true },
  { id: "dammam", name: "Dammam", active: true },
  { id: "jeddah", name: "Jeddah", active: true },
  { id: "kaec", name: "KAEC", active: true },
  { id: "al_ula", name: "Al Ula", active: true },
]

export const CITIES = [
  "Riyadh - Al Olaya",
  "Riyadh - Al Malqa",
  "Jeddah - Al Rawdah",
  "Jeddah - Obhur",
  "Dammam - Al Faisaliyah",
  "Khobar - Al Aqrabiyah",
  "Riyadh - Hittin",
  "Jeddah - Al Salamah",
]

let getDynamicServices: (() => TaxonomyItem[] | undefined) | null = null
let getDynamicSources: (() => TaxonomyItem[] | undefined) | null = null
let getDynamicStatuses: (() => LeadStatus[] | undefined) | null = null

export const registerTaxonomyResolvers = (resolvers: {
  getServices: () => TaxonomyItem[]
  getSources: () => TaxonomyItem[]
  getStatuses: () => LeadStatus[]
}) => {
  getDynamicServices = resolvers.getServices
  getDynamicSources = resolvers.getSources
  getDynamicStatuses = resolvers.getStatuses
}

export const statusById = (id: string) =>
  getDynamicStatuses?.()?.find((s) => s.id === id) ?? LEAD_STATUSES.find((s) => s.id === id)

export const serviceName = (id: string) =>
  getDynamicServices?.()?.find((s) => s.id === id)?.name ?? SERVICES.find((s) => s.id === id)?.name ?? id

export const sourceName = (id: string) =>
  getDynamicSources?.()?.find((s) => s.id === id)?.name ?? SOURCES.find((s) => s.id === id)?.name ?? id

export const statusName = (id: string) =>
  getDynamicStatuses?.()?.find((s) => s.id === id)?.name ?? LEAD_STATUSES.find((s) => s.id === id)?.name ?? id

export const leadTypeName = (id?: string | null) =>
  LEAD_TYPES.find((t) => t.id === id)?.name ?? (id || "—")
