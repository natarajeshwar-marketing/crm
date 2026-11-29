import { PrismaClient } from "@prisma/client"
import Redis from "ioredis"

const prisma = new PrismaClient()
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6380")

const STATE_CACHE_KEY = "lead_manager:bootstrap_state"

const SAUDI_NAMES = [
  "Abdullah Al-Otaibi",
  "Sarah Al-Ghamdi",
  "Omar Al-Shehri",
  "Fatima Al-Zahrani",
  "Mohammed Al-Harbi",
  "Reem Al-Dosari",
  "Khaled Al-Mutairi",
  "Nouf Al-Qahtani",
  "Sultan Al-Shammari",
  "Maha Al-Subaie",
  "Fahad Al-Dossary",
  "Huda Al-Amri",
  "Abdulaziz Al-Saud",
  "Layla Al-Majed",
  "Bandar Al-Khatib",
  "Lina Al-Hamdan",
  "Tariq Al-Ghamdi",
  "Noura Al-Husseini",
  "Yousef Al-Rashid",
  "Manal Al-Otaibi",
  "Saud Al-Enazi",
  "Amal Al-Bishi",
  "Rayan Al-Sulaiman",
  "Asma Al-Sharif",
  "Waleed Al-Ghamdi",
  "Dalal Al-Ghamdi",
  "Majed Al-Ghamdi",
  "Samar Al-Otaibi",
  "Hamad Al-Malki",
  "Hanan Al-Khaled",
  "Nasser Al-Hajri",
  "Shahad Al-Mansour",
  "Ibrahim Al-Ghamdi",
  "Lulwa Al-Sultan",
  "Ziyad Al-Faraj",
  "Maram Al-Anzi",
  "Rashed Al-Marri",
  "Ghadah Al-Otaibi",
  "Meshal Al-Zahrani",
  "Rawan Al-Mutairi",
]

const CITIES = [
  { location: "Riyadh - Al Olaya", zone: "riyadh" },
  { location: "Riyadh - Al Malqa", zone: "riyadh" },
  { location: "Riyadh - Hittin", zone: "riyadh" },
  { location: "Riyadh - Al Nakheel", zone: "riyadh" },
  { location: "Jeddah - Al Rawdah", zone: "jeddah" },
  { location: "Jeddah - Obhur", zone: "jeddah" },
  { location: "Jeddah - Al Salamah", zone: "jeddah" },
  { location: "Dammam - Al Faisaliyah", zone: "dammam" },
  { location: "Khobar - Al Aqrabiyah", zone: "dammam" },
  { location: "KAEC - Bay La Sun", zone: "kaec" },
]

const SERVICES = ["maid", "driver", "helper", "other"]
const SOURCES = ["whatsapp", "direct_call", "referral", "instagram", "google", "website"]
const BRANDS = ["MServe Home", "MServe Business"]
const PROPERTY_TYPES = ["Villa", "Apartment", "Compound", "Office"]
const TIME_SLOTS = ["08:00", "09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00", "18:00"]

async function main() {
  console.log("Starting realistic data population...")

  // Fetch real agents and admin
  const users = await prisma.user.findMany()
  const agents = users.filter((u) => u.role === "agent")
  const admin = users.find((u) => u.role === "super_admin" || u.role === "admin") ?? users[0]

  if (agents.length === 0) {
    throw new Error("No agent users found to assign leads to.")
  }

  console.log(`Found ${agents.length} agents: ${agents.map((a) => a.name).join(", ")}`)

  // Clean existing leads, bookings, remarks, followups, statusHistory, marketingSpend
  await prisma.appNotification.deleteMany()
  await prisma.booking.deleteMany()
  await prisma.followUp.deleteMany()
  await prisma.remark.deleteMany()
  await prisma.statusChange.deleteMany()
  await prisma.lead.deleteMany()
  await prisma.marketingSpend.deleteMany()
  console.log("Cleared old transactional data.")

  // Setup 6 months range (2026-06 to 2026-11)
  const months = [
    { key: "2026-06", year: 2026, month: 5, leadCount: 22, bookedCount: 7 },
    { key: "2026-07", year: 2026, month: 6, leadCount: 24, bookedCount: 8 },
    { key: "2026-08", year: 2026, month: 7, leadCount: 28, bookedCount: 10 },
    { key: "2026-09", year: 2026, month: 8, leadCount: 26, bookedCount: 9 },
    { key: "2026-10", year: 2026, month: 9, leadCount: 30, bookedCount: 12 },
    { key: "2026-11", year: 2026, month: 10, leadCount: 25, bookedCount: 8 },
  ]

  let leadRefNum = 1001
  let bookingRefNum = 2001
  let leadIndex = 0

  const allLeads: any[] = []
  const allBookings: any[] = []
  const allFollowUps: any[] = []
  const allRemarks: any[] = []
  const allStatusChanges: any[] = []

  for (const m of months) {
    // Generate leads for this month
    for (let i = 0; i < m.leadCount; i++) {
      leadIndex++
      const day = Math.min(28, Math.floor(1 + (i / m.leadCount) * 27))
      const hour = 9 + (i % 10)
      const minute = (i * 17) % 60
      const createdAt = new Date(Date.UTC(m.year, m.month, day, hour, minute)).toISOString()

      const customerName = SAUDI_NAMES[(leadIndex + i * 3) % SAUDI_NAMES.length]
      const phone = `+9665${String(10000000 + ((leadIndex * 13579) % 90000000))}`
      const cityObj = CITIES[(leadIndex + i) % CITIES.length]
      const serviceId = SERVICES[(leadIndex + i * 2) % SERVICES.length]
      const sourceId = SOURCES[(leadIndex + i) % SOURCES.length]
      const brand = (leadIndex % 4 === 0) ? "MServe Business" : "MServe Home"
      const agent = agents[i % agents.length]
      const leadId = `ld-${leadRefNum}`

      // Status distribution for this month:
      // i < m.bookedCount => booked
      // then some followup, interested, contacted, new, lost, invalid
      let status = "new"
      if (i < m.bookedCount) {
        status = "booked"
      } else if (i < m.bookedCount + 4) {
        status = "followup"
      } else if (i < m.bookedCount + 7) {
        status = "interested"
      } else if (i < m.bookedCount + 10) {
        status = "contacted"
      } else if (i < m.bookedCount + 12) {
        status = "lost"
      } else if (i < m.bookedCount + 13) {
        status = "invalid"
      } else {
        status = m.key === "2026-11" ? "new" : "interested"
      }

      // Base estimated value
      let baseVal = 450
      if (serviceId === "maid") baseVal = (brand === "MServe Business" ? 1800 : 750)
      else if (serviceId === "driver") baseVal = 2200
      else if (serviceId === "helper") baseVal = 550
      else baseVal = 950
      const estimatedValue = baseVal + ((leadIndex * 70) % 300)

      const lead = {
        id: leadId,
        ref: `LD-${leadRefNum++}`,
        customerName,
        phone,
        secondaryPhone: i % 5 === 0 ? `+9665${String(20000000 + ((leadIndex * 9973) % 80000000))}` : null,
        sourceId,
        serviceId,
        status,
        assignedAgentId: agent.id,
        entryType: i % 3 === 0 ? "self_entered" : "supervisor_assigned",
        createdBy: i % 3 === 0 ? agent.id : admin.id,
        brand,
        location: cityObj.location,
        zone: cityObj.zone,
        leadType: i % 4 === 0 ? "recurring" : (sourceId === "direct_call" || sourceId === "referral" ? "direct" : "marketing"),
        campaign: sourceId.includes("ads") || sourceId === "google" || sourceId === "instagram" ? `Summer_Promo_${m.key}` : null,
        createdAt,
        lastContactedAt: createdAt,
        estimatedValue,
      }
      allLeads.push(lead)

      // Initial status change
      allStatusChanges.push({
        id: `sc-init-${leadId}`,
        leadId,
        from: null,
        to: "new",
        changedBy: lead.createdBy,
        changedAt: createdAt,
      })

      // Add remarks
      allRemarks.push({
        id: `rmk-1-${leadId}`,
        leadId,
        authorId: agent.id,
        text: `Customer inquired about ${serviceId} service for ${cityObj.location}. Source: ${sourceId}.`,
        createdAt,
      })

      if (status !== "new") {
        allStatusChanges.push({
          id: `sc-final-${leadId}`,
          leadId,
          from: "new",
          to: status,
          changedBy: agent.id,
          changedAt: new Date(new Date(createdAt).getTime() + 2 * 3600 * 1000).toISOString(),
        })
      }

      // If followup
      if (status === "followup") {
        const dueDate = m.key === "2026-11"
          ? new Date(2026, 10, 27 + (i % 3), 10, 0, 0).toISOString()
          : new Date(new Date(createdAt).getTime() + 24 * 3600 * 1000).toISOString()
        
        allFollowUps.push({
          id: `fu-${leadId}`,
          leadId,
          agentId: agent.id,
          dueAt: dueDate,
          method: i % 2 === 0 ? "whatsapp" : "call",
          status: m.key === "2026-11" ? "pending" : "done",
          note: "Follow up regarding customized package pricing and availability.",
          outcome: m.key === "2026-11" ? null : "Discussed options, awaiting client confirmation",
          completedAt: m.key === "2026-11" ? null : dueDate,
          reminderSentAt: null,
        })
      }

      // If booked
      if (status === "booked") {
        const serviceDate = new Date(new Date(createdAt).getTime() + 3 * 24 * 3600 * 1000)
          .toISOString()
          .slice(0, 10)
        const bookingTime = TIME_SLOTS[i % TIME_SLOTS.length]
        const bookingType = i % 4 === 0 ? "monthly" : (i % 3 === 0 ? "weekly" : "one_off")
        const amountSar = estimatedValue * (bookingType === "monthly" ? 2.5 : (bookingType === "weekly" ? 1.5 : 1))

        allBookings.push({
          id: `bk-${bookingRefNum}`,
          ref: `BK-${bookingRefNum++}`,
          leadId,
          customerName,
          phone,
          serviceId,
          serviceDate,
          timeSlot: bookingTime,
          propertyType: PROPERTY_TYPES[i % PROPERTY_TYPES.length],
          location: cityObj.location,
          amountSar,
          status: "scheduled",
          agentId: agent.id,
          brand,
          createdAt: new Date(new Date(createdAt).getTime() + 4 * 3600 * 1000).toISOString(),
          bookingType,
          frequency: bookingType !== "one_off" ? "Weekly" : null,
          daysOfWeek: bookingType !== "one_off" ? ["Monday", "Wednesday"] : [],
          totalVisits: bookingType === "monthly" ? 8 : (bookingType === "weekly" ? 4 : 1),
        })

        allRemarks.push({
          id: `rmk-bk-${leadId}`,
          leadId,
          authorId: agent.id,
          text: `Booking confirmed! Scheduled for ${serviceDate} at ${bookingTime}. Total: ${amountSar} SAR.`,
          createdAt: new Date(new Date(createdAt).getTime() + 4 * 3600 * 1000).toISOString(),
        })
      }
    }

    // Monthly marketing spend records
    const channelSpends = [
      { channel: "google_ads", sourceId: "google", amount: 4200 + ((m.month * 350) % 1500) },
      { channel: "meta_ads", sourceId: "instagram", amount: 3800 + ((m.month * 400) % 1200) },
      { channel: "snapchat_ads", sourceId: "other", amount: 2500 + ((m.month * 250) % 1000) },
      { channel: "tiktok_ads", sourceId: "other", amount: 2100 + ((m.month * 300) % 800) },
    ]

    for (const cs of channelSpends) {
      await prisma.marketingSpend.create({
        data: {
          id: `ms-${m.key}-${cs.channel}`,
          campaign: `Growth_Q3_Q4_${m.key}`,
          channel: cs.channel,
          sourceId: cs.sourceId,
          month: m.key,
          startDate: `${m.key}-01`,
          endDate: `${m.key}-28`,
          amountSar: cs.amount,
          brand: "MServe Home",
          notes: `Digital ad campaign for ${m.key}`,
        },
      })
    }
  }

  // Insert Leads
  await prisma.lead.createMany({ data: allLeads })
  console.log(`Created ${allLeads.length} leads.`)

  // Insert StatusChanges
  await prisma.statusChange.createMany({ data: allStatusChanges })

  // Insert Remarks
  await prisma.remark.createMany({ data: allRemarks })

  // Insert FollowUps
  await prisma.followUp.createMany({ data: allFollowUps })
  console.log(`Created ${allFollowUps.length} follow-ups.`)

  // Insert Bookings
  await prisma.booking.createMany({ data: allBookings })
  console.log(`Created ${allBookings.length} bookings.`)

  // Clear Redis Cache
  await redis.del(STATE_CACHE_KEY)
  console.log("Redis cache cleared so frontend receives fresh state.")

  const totalRevenue = allBookings.reduce((sum, b) => sum + b.amountSar, 0)
  console.log("=== POPULATION SUMMARY ===")
  console.log(`Total Leads: ${allLeads.length}`)
  console.log(`Total Bookings: ${allBookings.length}`)
  console.log(`Total Booked Revenue: ${totalRevenue.toLocaleString()} SAR`)
  console.log(`Conversion Rate: ${((allBookings.length / allLeads.length) * 100).toFixed(1)}%`)
}

main()
  .then(async () => {
    await prisma.$disconnect()
    redis.disconnect()
    process.exit(0)
  })
  .catch(async (e) => {
    console.error("Error populating data:", e)
    await prisma.$disconnect()
    redis.disconnect()
    process.exit(1)
  })
