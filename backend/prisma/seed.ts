import { PrismaClient } from "@prisma/client"
import * as bcrypt from "bcryptjs"

export type Role = "agent" | "admin" | "marketing"
export type Brand = "MServe Home" | "MServe Business"
export type EntryType = "self_entered" | "supervisor_assigned"
export type LeadStatusKey =
  | "new"
  | "contacted"
  | "interested"
  | "followup"
  | "booked"
  | "invalid"
  | "lost"
export type BookingStatus = "scheduled" | "rescheduled" | "cancelled"
export type FollowUpMethod = "call" | "whatsapp" | "visit"

export const LEAD_STATUSES = [
  { id: "new", name: "New", order: 1, color: "#2563EB", active: true },
  { id: "contacted", name: "Contacted", order: 2, color: "#0891B2", active: true },
  { id: "interested", name: "Interested", order: 3, color: "#7C3AED", active: true },
  { id: "followup", name: "Follow-up", order: 4, color: "#EF8421", active: true },
  { id: "booked", name: "Booked", order: 5, color: "#16A34A", active: true },
  { id: "invalid", name: "Invalid", order: 6, color: "#64748B", active: true },
  { id: "lost", name: "Lost", order: 7, color: "#DC2626", active: true },
]

export const SERVICES = [
  { id: "maid", name: "Maid Service", active: true },
  { id: "driver", name: "Driver Service", active: true },
  { id: "helper", name: "Helper Service", active: true },
  { id: "other", name: "Other", active: true },
]

export const SOURCES = [
  { id: "whatsapp", name: "WhatsApp", active: true },
  { id: "direct_call", name: "Direct Call", active: true },
  { id: "referral", name: "Referral", active: true },
  { id: "instagram", name: "Instagram Ads", active: true },
  { id: "google", name: "Google Ads", active: true },
  { id: "website", name: "Website", active: true },
]

export const AD_CHANNELS = [
  { id: "instagram_ads", name: "Instagram Ads", active: true },
  { id: "meta_ads", name: "Meta Ads", active: true },
  { id: "google_ads", name: "Google Ads", active: true },
  { id: "tiktok_ads", name: "TikTok Ads", active: true },
  { id: "snapchat_ads", name: "Snapchat Ads", active: true },
  { id: "referral", name: "Referral", active: true },
  { id: "organic_seo", name: "Organic / SEO", active: true },
  { id: "other", name: "Other", active: true },
]

export const ZONE_ITEMS = [
  { id: "riyadh", name: "Riyadh", active: true },
  { id: "dammam", name: "Dammam", active: true },
  { id: "jeddah", name: "Jeddah", active: true },
  { id: "kaec", name: "KAEC", active: true },
  { id: "al_ula", name: "Al Ula", active: true },
]

export const ROLES = [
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

const PROPERTY_TYPES = ["Villa", "Apartment", "Compound", "Office", "Other"]

const TIME_SLOTS = [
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

const CITIES = [
  "Riyadh - Al Olaya",
  "Riyadh - Al Malqa",
  "Jeddah - Al Rawdah",
  "Jeddah - Obhur",
  "Dammam - Al Faisaliyah",
  "Khobar - Al Aqrabiyah",
  "Riyadh - Hittin",
  "Jeddah - Al Salamah",
]

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function generateSeedDataset() {
  return {
    users: [] as Array<any>,
    statuses: LEAD_STATUSES,
    services: SERVICES,
    sources: SOURCES,
    channels: AD_CHANNELS,
    zones: ZONE_ITEMS,
    roles: ROLES,
    leads: [] as Array<any>,
    remarks: [] as Array<any>,
    statusHistory: [] as Array<any>,
    followUps: [] as Array<any>,
    bookings: [] as Array<any>,
    marketingSpend: [] as Array<any>,
    importBatches: [] as Array<any>,
    notifications: [] as Array<any>,
  }
}

export async function seedDatabase(prisma: PrismaClient) {
  const data = generateSeedDataset()

  await prisma.leadStatus.createMany({ data: data.statuses, skipDuplicates: true })
  await prisma.serviceTaxonomy.createMany({ data: data.services, skipDuplicates: true })
  await prisma.sourceTaxonomy.createMany({ data: data.sources, skipDuplicates: true })
  await (prisma as any).channelTaxonomy.createMany({ data: data.channels, skipDuplicates: true })
  await (prisma as any).zoneTaxonomy.createMany({ data: data.zones, skipDuplicates: true })
  await (prisma as any).roleTaxonomy.createMany({ data: data.roles, skipDuplicates: true })

  const userCount = await prisma.user.count()
  if (userCount === 0) {
    const adminHash = await bcrypt.hash("admin", 10)
    const agentHash = await bcrypt.hash("agent", 10)
    await prisma.user.createMany({
      data: [
        {
          id: "u-superadmin",
          name: "Muhammed Sheikh",
          email: "nataraj.eshwar@musanadah.com.sa",
          phone: "+966500000001",
          password: adminHash,
          role: "super_admin",
          active: true,
          joinedAt: new Date().toISOString(),
          avatarColor: "#001E60",
          brand: "MServe",
        },
        {
          id: "u-agent1",
          name: "Yash Sachin Rokade",
          email: "yash.rokade@musanadah.com.sa",
          phone: "+966500000002",
          password: agentHash,
          role: "agent",
          active: true,
          joinedAt: new Date().toISOString(),
          avatarColor: "#2563EB",
          brand: "MServe",
        },
      ],
      skipDuplicates: true,
    })
  }
}

if (require.main === module) {
  const prisma = new PrismaClient()
  seedDatabase(prisma)
    .then(async () => {
      console.log("Database seeded successfully.")
      await prisma.$disconnect()
    })
    .catch(async (e) => {
      console.error(e)
      await prisma.$disconnect()
      process.exit(1)
    })
}

