import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Public, signAuthToken } from "./auth/auth.guard"
import { comparePassword, hashPassword } from "./auth/password.util"
import { PrismaService } from "./prisma/prisma.module"
import { RedisService } from "./redis/redis.module"
import { AD_CHANNELS, LEAD_STATUSES, ROLES, SERVICES, SOURCES, ZONE_ITEMS } from "../prisma/seed"

const STATE_CACHE_KEY = "lead_manager:bootstrap_state"

let idc = 0
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(++idc).toString(36)}`
const twoDaysFromNowIso = () => new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString()
const threeDaysFromNowIso = () => {
  const d = new Date()
  d.setDate(d.getDate() + 3)
  d.setHours(9, 0, 0, 0)
  return d.toISOString()
}

@Controller()
export class AppController {
  private readonly authSecret: string

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    configService: ConfigService,
  ) {
    this.authSecret = configService.get<string>(
      "AUTH_SECRET",
      "mserve-lead-manager-auth-secret-2026",
    )
  }

  private get roleTaxonomy(): PrismaService["serviceTaxonomy"] {
    return (this.prisma as any).roleTaxonomy
  }

  private get channelTaxonomy(): PrismaService["serviceTaxonomy"] {
    return (this.prisma as any).channelTaxonomy
  }

  private get zoneTaxonomy(): PrismaService["serviceTaxonomy"] {
    return (this.prisma as any).zoneTaxonomy
  }

  private async invalidateCache() {
    await this.redis.del(STATE_CACHE_KEY)
  }

  private async ensurePendingFollowUp(lead: {
    id: string
    assignedAgentId: string | null
    createdBy: string
    sourceId: string
    createdAt: string
    lastContactedAt: string | null
  }) {
    const existingPending = await this.prisma.followUp.findFirst({
      where: { leadId: lead.id, status: "pending" },
    })
    if (existingPending) return existingPending

    const latestRemark = await this.prisma.remark.findFirst({
      where: { leadId: lead.id },
      orderBy: { createdAt: "desc" },
    })
    const candidateId = lead.assignedAgentId ?? lead.createdBy
    const validUser = candidateId
      ? await this.prisma.user.findUnique({ where: { id: candidateId } })
      : null
    const fallbackUser =
      validUser ??
      (await this.prisma.user.findFirst({ orderBy: { joinedAt: "asc" } }))

    if (!fallbackUser) return null

    const autoId = `f-auto-${lead.id}`
    const data = {
      leadId: lead.id,
      agentId: fallbackUser.id,
      dueAt: twoDaysFromNowIso(),
      method: lead.sourceId === "whatsapp" ? "whatsapp" : "call",
      status: "pending",
      note: latestRemark?.text || "Follow-up required",
      outcome: null,
      completedAt: null,
      reminderSentAt: null,
    }

    return this.prisma.followUp.upsert({
      where: { id: autoId },
      update: data,
      create: { id: autoId, ...data },
    })
  }

  private async resolveValidUserId(
    ...candidates: Array<string | null | undefined>
  ): Promise<string | null> {
    const seen = new Set<string>()
    for (const raw of candidates) {
      const id = raw?.trim()
      if (!id || seen.has(id)) continue
      seen.add(id)
      const found = await this.prisma.user.findUnique({ where: { id }, select: { id: true } })
      if (found) return found.id
    }
    const activeFallback = await this.prisma.user.findFirst({
      where: { active: true },
      orderBy: { joinedAt: "asc" },
      select: { id: true },
    })
    if (activeFallback) return activeFallback.id
    const anyFallback = await this.prisma.user.findFirst({
      orderBy: { joinedAt: "asc" },
      select: { id: true },
    })
    return anyFallback?.id ?? null
  }

  private async nextLeadRef(preferredRef?: string): Promise<string> {
    if (preferredRef) {
      const existing = await this.prisma.lead.findUnique({
        where: { ref: preferredRef },
        select: { id: true },
      })
      if (!existing) return preferredRef
    }
    const refs = await this.prisma.lead.findMany({ select: { ref: true } })
    const maxNum = refs.reduce((max, r) => {
      const n = Number.parseInt(r.ref.replace(/^LD-/, ""), 10)
      return Number.isFinite(n) && n > max ? n : max
    }, 1000)
    return `LD-${maxNum + 1}`
  }

  private async nextBookingRef(preferredRef?: string): Promise<string> {
    if (preferredRef) {
      const existing = await this.prisma.booking.findUnique({
        where: { ref: preferredRef },
        select: { id: true },
      })
      if (!existing) return preferredRef
    }
    const refs = await this.prisma.booking.findMany({ select: { ref: true } })
    const maxNum = refs.reduce((max, r) => {
      const n = Number.parseInt(r.ref.replace(/^BK-/, ""), 10)
      return Number.isFinite(n) && n > max ? n : max
    }, 2000)
    return `BK-${maxNum + 1}`
  }

  private async ensureBookingForLead(
    lead: {
      id: string
      customerName: string
      phone: string
      serviceId: string
      assignedAgentId: string | null
      createdBy: string
      brand: string
      location: string
      estimatedValue: number
    },
    fallbackUserId?: string,
  ) {
    const existing = await this.prisma.booking.findFirst({
      where: { leadId: lead.id },
    })
    if (existing) return existing

    const agentId = await this.resolveValidUserId(
      lead.assignedAgentId,
      fallbackUserId,
      lead.createdBy,
    )
    if (!agentId) return null

    const autoId = `b-auto-${lead.id}`
    const ref = await this.nextBookingRef()
    const now = new Date().toISOString()

    return this.prisma.booking.upsert({
      where: { id: autoId },
      update: {
        customerName: lead.customerName,
        phone: lead.phone,
        serviceId: lead.serviceId,
        location: lead.location || "Riyadh",
        amountSar: Number(lead.estimatedValue ?? 0),
        agentId,
        brand: lead.brand || "MServe",
      },
      create: {
        id: autoId,
        ref,
        leadId: lead.id,
        customerName: lead.customerName,
        phone: lead.phone,
        serviceId: lead.serviceId,
        serviceDate: threeDaysFromNowIso(),
        timeSlot: "10:00",
        propertyType: "Villa",
        location: lead.location || "Riyadh",
        amountSar: Number(lead.estimatedValue ?? 0),
        status: "scheduled",
        agentId,
        brand: lead.brand || "MServe",
        createdAt: now,
      },
    })
  }

  @Public()
  @Get("health")
  async getHealth() {
    let dbStatus = "ok"
    let redisStatus = this.redis.isEnabled ? "ok" : "disabled (in-memory cache)"

    try {
      await this.prisma.$queryRaw`SELECT 1`
    } catch {
      dbStatus = "error"
    }

    if (this.redis.isEnabled) {
      try {
        await this.redis.ping()
      } catch {
        redisStatus = "error"
      }
    }

    const isHealthy = dbStatus === "ok" && (redisStatus === "ok" || !this.redis.isEnabled)

    return {
      status: isHealthy ? "ok" : "degraded",
      postgres: dbStatus,
      redis: redisStatus,
      timestamp: new Date().toISOString(),
    }
  }

  @Get("bootstrap")
  async getBootstrap(@Req() req?: any) {
    const cached = await this.redis.getJson<any>(STATE_CACHE_KEY)
    const hasMissingFollowUp =
      cached &&
      (cached.leads ?? []).some(
        (l: any) =>
          l.status === "followup" &&
          !(cached.followUps ?? []).some(
            (f: any) => f.leadId === l.id && f.status === "pending",
          ),
      )
    const hasMissingBooking =
      cached &&
      (cached.leads ?? []).some(
        (l: any) =>
          l.status === "booked" &&
          !(cached.bookings ?? []).some((b: any) => b.leadId === l.id),
      )
    if (cached && !hasMissingFollowUp && !hasMissingBooking) {
      return { ...cached, currentUser: req?.user ?? null }
    }

    const [
      users,
      leads,
      remarks,
      statusHistory,
      followUps,
      bookings,
      marketingSpend,
      importBatches,
      notifications,
      statuses,
      services,
      sources,
      roles,
      channels,
      zones,
    ] = await Promise.all([
      this.prisma.user.findMany({ orderBy: { joinedAt: "asc" } }),
      this.prisma.lead.findMany({ orderBy: { createdAt: "desc" } }),
      this.prisma.remark.findMany({ orderBy: { createdAt: "desc" } }),
      this.prisma.statusChange.findMany({ orderBy: { changedAt: "desc" } }),
      this.prisma.followUp.findMany({ orderBy: { dueAt: "asc" } }),
      this.prisma.booking.findMany({ orderBy: { createdAt: "desc" } }),
      this.prisma.marketingSpend.findMany({ orderBy: { month: "desc" } }),
      this.prisma.importBatch.findMany({ orderBy: { createdAt: "desc" } }),
      this.prisma.appNotification.findMany({ orderBy: { createdAt: "desc" } }),
      this.prisma.leadStatus.findMany({ orderBy: { order: "asc" } }),
      this.prisma.serviceTaxonomy.findMany(),
      this.prisma.sourceTaxonomy.findMany(),
      this.roleTaxonomy.findMany(),
      this.channelTaxonomy.findMany(),
      this.zoneTaxonomy.findMany(),
    ])

    let finalUsers = users.map(({ password: _, ...u }: any) => u)
    if (finalUsers.length === 0) {
      const defaultAdmin = await this.prisma.user.create({
        data: {
          id: uid("u"),
          name: "Muhammed Sheikh",
          email: "nataraj.eshwar@musanadah.com.sa",
          phone: "+966500000000",
          password: await hashPassword("admin"),
          role: "super_admin",
          active: true,
          joinedAt: new Date().toISOString(),
          avatarColor: "#001E60",
          brand: "MServe",
        },
      })
      finalUsers = [defaultAdmin]
    }

    let finalStatuses = statuses
    if (finalStatuses.length === 0) {
      await this.prisma.leadStatus.createMany({ data: LEAD_STATUSES, skipDuplicates: true })
      finalStatuses = await this.prisma.leadStatus.findMany({ orderBy: { order: "asc" } })
    }

    let finalServices = services
    if (finalServices.length === 0) {
      await this.prisma.serviceTaxonomy.createMany({ data: SERVICES, skipDuplicates: true })
      finalServices = await this.prisma.serviceTaxonomy.findMany()
    }

    let finalSources = sources
    if (finalSources.length === 0) {
      await this.prisma.sourceTaxonomy.createMany({ data: SOURCES, skipDuplicates: true })
      finalSources = await this.prisma.sourceTaxonomy.findMany()
    }

    let finalRoles = roles
    if (finalRoles.length === 0) {
      await this.roleTaxonomy.createMany({ data: ROLES, skipDuplicates: true })
      finalRoles = await this.roleTaxonomy.findMany()
    }

    let finalChannels = channels
    if (finalChannels.length === 0) {
      await this.channelTaxonomy.createMany({ data: AD_CHANNELS, skipDuplicates: true })
      finalChannels = await this.channelTaxonomy.findMany()
    }

    let finalZones = zones
    if (finalZones.length === 0) {
      await this.zoneTaxonomy.createMany({ data: ZONE_ITEMS, skipDuplicates: true })
      finalZones = await this.zoneTaxonomy.findMany()
    }

    // Backfill pending FollowUp rows for any lead in "followup" status without one
    let finalFollowUps = followUps
    const leadsMissingFollowUp = leads.filter(
      (l) =>
        l.status === "followup" &&
        !finalFollowUps.some((f) => f.leadId === l.id && f.status === "pending"),
    )
    const fallbackUserId = finalUsers[0]?.id
    if (leadsMissingFollowUp.length > 0 && fallbackUserId) {
      const validUserIds = new Set(finalUsers.map((u) => u.id))
      const createdFollowUps = await Promise.all(
        leadsMissingFollowUp.map((l) => {
          const latestRemark = remarks.find((r) => r.leadId === l.id)
          const candidateAgent = l.assignedAgentId ?? l.createdBy
          const agentId =
            candidateAgent && validUserIds.has(candidateAgent)
              ? candidateAgent
              : fallbackUserId
          const autoId = `f-auto-${l.id}`
          const data = {
            leadId: l.id,
            agentId,
            dueAt: twoDaysFromNowIso(),
            method: l.sourceId === "whatsapp" ? "whatsapp" : "call",
            status: "pending",
            note: latestRemark?.text || "Follow-up required",
            outcome: null,
            completedAt: null,
            reminderSentAt: null,
          }
          return this.prisma.followUp.upsert({
            where: { id: autoId },
            update: data,
            create: { id: autoId, ...data },
          })
        }),
      )
      const createdIds = new Set(createdFollowUps.map((f) => f.id))
      finalFollowUps = [
        ...finalFollowUps.filter((f) => !createdIds.has(f.id)),
        ...createdFollowUps,
      ].sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    }

    // Backfill Booking rows for any lead in "booked" status without one
    let finalBookings = bookings
    const leadsMissingBooking = leads.filter(
      (l) => l.status === "booked" && !finalBookings.some((b) => b.leadId === l.id),
    )
    if (leadsMissingBooking.length > 0 && fallbackUserId) {
      const createdBookings: any[] = []
      for (const l of leadsMissingBooking) {
        const bk = await this.ensureBookingForLead(l, req?.user?.id ?? fallbackUserId)
        if (bk) createdBookings.push(bk)
      }
      if (createdBookings.length > 0) {
        const createdBookingIds = new Set(createdBookings.map((b) => b.id))
        finalBookings = [
          ...createdBookings,
          ...finalBookings.filter((b) => !createdBookingIds.has(b.id)),
        ].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      }
    }

    const state = {
      users: finalUsers,
      leads: leads.map((l) => ({
        ...l,
        secondaryPhone: l.secondaryPhone ?? undefined,
        zone: (l as any).zone ?? undefined,
        leadType: (l as any).leadType ?? undefined,
      })),
      remarks,
      statusHistory,
      followUps: finalFollowUps.map((f) => ({
        ...f,
        outcome: f.outcome ?? undefined,
        completedAt: f.completedAt ?? undefined,
      })),
      bookings: finalBookings,
      marketingSpend,
      importBatches,
      notifications,
      statuses: finalStatuses,
      services: finalServices,
      sources: finalSources,
      roles: finalRoles,
      channels: finalChannels,
      zones: finalZones,
    }

    await this.redis.setJson(STATE_CACHE_KEY, state, 60)
    return { ...state, currentUser: req?.user ?? null }
  }

  @Get("auth/me")
  async getMe(@Req() req: any) {
    if (!req?.user) {
      throw new UnauthorizedException("Not authenticated.")
    }
    return req.user
  }

  @Public()
  @Post("auth/login")
  async login(@Body() body: { email?: string; password?: string }) {
    const email = (body.email ?? "").trim().toLowerCase()
    const password = body.password ?? ""

    if (!email || !password) {
      throw new UnauthorizedException("Please enter your email and password.")
    }

    const user = await this.prisma.user.findFirst({
      where: {
        email: {
          equals: email,
          mode: "insensitive",
        },
      },
    })

    if (!user) {
      throw new UnauthorizedException("Invalid email or password.")
    }

    if (!user.active) {
      throw new UnauthorizedException(
        "Your account has been deactivated. Please contact your administrator.",
      )
    }

    const storedPassword = (user as any).password || "MServe@123"
    const isPasswordValid = await comparePassword(password, storedPassword)
    if (!isPasswordValid) {
      throw new UnauthorizedException("Invalid email or password.")
    }

    // Automatically upgrade legacy plaintext password to bcrypt hash in database
    if (storedPassword && !storedPassword.startsWith("$2")) {
      const hashed = await hashPassword(password)
      await (this.prisma.user as any).update({
        where: { id: user.id },
        data: { password: hashed },
      })
    }

    const token = signAuthToken(
      { id: user.id, email: user.email, role: user.role },
      this.authSecret,
    )

    const { password: _, ...userSafe } = user as any
    return { user: userSafe, token }
  }

  // --- Leads ---
  @Get("leads")
  async getLeads() {
    return this.prisma.lead.findMany({ orderBy: { createdAt: "desc" } })
  }

  @Post("leads")
  async createLead(@Req() req: any, @Body() body: any) {
    const createdAt = body.createdAt ?? new Date().toISOString()
    const id = body.id ?? uid("l")
    const ref = await this.nextLeadRef(body.ref)

    const lead = await (this.prisma.lead as any).create({
      data: {
        id,
        ref,
        customerName: body.customerName,
        phone: body.phone,
        secondaryPhone: body.secondaryPhone ?? null,
        sourceId: body.sourceId,
        serviceId: body.serviceId,
        status: body.status,
        assignedAgentId: body.assignedAgentId || null,
        entryType: body.entryType,
        createdBy: body.createdBy || req?.user?.id || "",
        brand: body.brand || "MServe",
        location: body.location,
        zone: body.zone ?? null,
        leadType: body.leadType ?? null,
        campaign: body.campaign ?? null,
        createdAt,
        lastContactedAt: body.lastContactedAt ?? null,
        estimatedValue: Number(body.estimatedValue ?? 0),
      },
    })

    const statusChange = await this.prisma.statusChange.create({
      data: {
        id: body.statusChangeId ?? uid("sh"),
        leadId: lead.id,
        from: null,
        to: lead.status,
        changedBy: body.changedBy ?? req?.user?.id ?? lead.createdBy,
        changedAt: createdAt,
      },
    })

    if (lead.status === "followup") {
      await this.ensurePendingFollowUp(lead)
    }

    let booking: any = null
    if (lead.status === "booked") {
      booking = await this.ensureBookingForLead(lead, req?.user?.id)
    }

    await this.invalidateCache()
    return { lead, statusChange, booking }
  }

  @Patch("leads/:id")
  async updateLead(@Param("id") id: string, @Req() req: any, @Body() body: any) {
    const existing = await this.prisma.lead.findUnique({ where: { id } })
    const { changedBy, statusChangeId, ...patch } = body

    const updated = await this.prisma.lead.update({
      where: { id },
      data: patch,
    })

    let statusChange: any = null
    if (existing && patch.status && patch.status !== existing.status) {
      statusChange = await this.prisma.statusChange.create({
        data: {
          id: statusChangeId ?? uid("sh"),
          leadId: id,
          from: existing.status,
          to: patch.status,
          changedBy: changedBy ?? req?.user?.id ?? existing.createdBy,
          changedAt: new Date().toISOString(),
        },
      })
    }

    if (updated.status === "followup") {
      await this.ensurePendingFollowUp(updated)
    }

    let booking: any = null
    if (updated.status === "booked") {
      booking = await this.ensureBookingForLead(updated, req?.user?.id)
    }

    if (patch.assignedAgentId) {
      await Promise.all([
        this.prisma.followUp.updateMany({
          where: { leadId: id, status: "pending" },
          data: { agentId: patch.assignedAgentId },
        }),
        this.prisma.booking.updateMany({
          where: { leadId: id, status: { in: ["scheduled", "rescheduled"] } },
          data: { agentId: patch.assignedAgentId },
        }),
      ])
    }

    await this.invalidateCache()
    return { lead: updated, statusChange, booking }
  }

  @Post("leads/bulk-status")
  async bulkStatus(
    @Req() req: any,
    @Body() body: { ids: string[]; status: string; changedBy?: string; now?: string },
  ) {
    const now = body.now ?? new Date().toISOString()
    const existing = await this.prisma.lead.findMany({
      where: { id: { in: body.ids } },
    })

    const toUpdate = existing.filter((l) => l.status !== body.status)
    if (toUpdate.length > 0) {
      await this.prisma.$transaction([
        this.prisma.lead.updateMany({
          where: { id: { in: toUpdate.map((l) => l.id) } },
          data: { status: body.status, lastContactedAt: now },
        }),
        this.prisma.statusChange.createMany({
          data: toUpdate.map((l) => ({
            id: uid("sh"),
            leadId: l.id,
            from: l.status,
            to: body.status,
            changedBy: body.changedBy || req?.user?.id || l.createdBy,
            changedAt: now,
          })),
        }),
      ])

      if (body.status === "followup") {
        await Promise.all(
          toUpdate.map((l) =>
            this.ensurePendingFollowUp({ ...l, lastContactedAt: now }),
          ),
        )
      }
    }

    if (body.status === "booked") {
      for (const l of existing) {
        await this.ensureBookingForLead(l, req?.user?.id)
      }
    }

    await this.invalidateCache()
    return { updatedCount: toUpdate.length }
  }

  @Post("leads/bulk-assign")
  async bulkAssign(@Body() body: { ids: string[]; agentId: string }) {
    await this.prisma.$transaction([
      this.prisma.lead.updateMany({
        where: { id: { in: body.ids } },
        data: {
          assignedAgentId: body.agentId,
          entryType: "supervisor_assigned",
        },
      }),
      this.prisma.followUp.updateMany({
        where: { leadId: { in: body.ids }, status: "pending" },
        data: { agentId: body.agentId },
      }),
      this.prisma.booking.updateMany({
        where: { leadId: { in: body.ids }, status: { in: ["scheduled", "rescheduled"] } },
        data: { agentId: body.agentId },
      }),
    ])
    await this.invalidateCache()
    return { assignedCount: body.ids.length }
  }

  @Post("leads/bulk-delete")
  async bulkDelete(@Body() body: { ids: string[] }) {
    await this.prisma.lead.deleteMany({
      where: { id: { in: body.ids } },
    })
    await this.invalidateCache()
    return { deletedCount: body.ids.length }
  }

  // --- Remarks ---
  @Post("leads/:id/remarks")
  async addRemark(@Param("id") leadId: string, @Req() req: any, @Body() body: any) {
    const now = body.createdAt ?? new Date().toISOString()
    const authorId = body.authorId || req?.user?.id
    const fallbackAuthor =
      (authorId ? await this.prisma.user.findUnique({ where: { id: authorId } }) : null) ??
      (req?.user?.id ? await this.prisma.user.findUnique({ where: { id: req.user.id } }) : null) ??
      (await this.prisma.user.findFirst({ where: { active: true }, orderBy: { joinedAt: "asc" } }))

    if (!fallbackAuthor) {
      throw new BadRequestException("No active user found to author remark.")
    }

    const [remark] = await this.prisma.$transaction([
      this.prisma.remark.create({
        data: {
          id: body.id ?? uid("r"),
          leadId,
          authorId: fallbackAuthor.id,
          text: body.text,
          createdAt: now,
        },
      }),
      this.prisma.lead.update({
        where: { id: leadId },
        data: { lastContactedAt: now },
      }),
    ])
    await this.invalidateCache()
    return remark
  }

  // --- Follow-ups ---
  @Post("followups")
  async scheduleFollowUp(@Body() body: any) {
    const followUp = await this.prisma.followUp.create({
      data: {
        id: body.id ?? uid("f"),
        leadId: body.leadId,
        agentId: body.agentId,
        dueAt: body.dueAt,
        method: body.method,
        status: "pending",
        note: body.note,
        outcome: body.outcome ?? null,
        completedAt: body.completedAt ?? null,
        reminderSentAt: null,
      },
    })
    await this.invalidateCache()
    return followUp
  }

  @Post("followups/:id/complete")
  async completeFollowUp(@Param("id") id: string, @Body() body: any) {
    const now = body.completedAt ?? new Date().toISOString()
    let existing = await this.prisma.followUp.findUnique({ where: { id } })
    if (!existing && id.startsWith("f-auto-")) {
      const leadId = id.slice("f-auto-".length)
      const lead = await this.prisma.lead.findUnique({ where: { id: leadId } })
      if (lead) {
        existing = await this.ensurePendingFollowUp(lead)
      }
    }
    const fu = await this.prisma.followUp.update({
      where: { id },
      data: {
        status: "done",
        outcome: body.outcome,
        completedAt: now,
      },
    })

    const isNoAnswer = Boolean(body.noAnswer)
    let leadStatusUpdatedToLost = false
    let nextScheduledFollowUp: any = null

    if (isNoAnswer) {
      // Count total completed "no answer" follow-ups for this lead
      const allFollowUps = await this.prisma.followUp.findMany({
        where: { leadId: fu.leadId },
        orderBy: { dueAt: "asc" },
      })
      const noAnswerCount = allFollowUps.filter(
        (f) =>
          f.status === "done" &&
          (f.id === fu.id || (f.outcome && f.outcome.toLowerCase().includes("no answer"))),
      ).length

      if (noAnswerCount >= 3) {
        // Move lead to lost
        leadStatusUpdatedToLost = true
        await this.prisma.lead.update({
          where: { id: fu.leadId },
          data: { status: "lost", lastContactedAt: now },
        })
        await this.prisma.statusChange.create({
          data: {
            id: uid("sh"),
            leadId: fu.leadId,
            from: "followup",
            to: "lost",
            changedBy: body.authorId ?? fu.agentId,
            changedAt: now,
          },
        })
      } else {
        // Automatically schedule next follow up in 2 days at 10:00 AM
        const nextDate = new Date()
        nextDate.setDate(nextDate.getDate() + 2)
        nextDate.setHours(10, 0, 0, 0)
        nextScheduledFollowUp = await this.prisma.followUp.create({
          data: {
            id: uid("f"),
            leadId: fu.leadId,
            agentId: fu.agentId,
            dueAt: nextDate.toISOString(),
            method: fu.method,
            status: "pending",
            note: `Follow-up #${noAnswerCount + 1} (Previous: No answer)`,
            outcome: null,
            completedAt: null,
            reminderSentAt: null,
          },
        })
      }
    }

    await this.prisma.$transaction([
      this.prisma.remark.create({
        data: {
          id: body.remarkId ?? uid("r"),
          leadId: fu.leadId,
          authorId: body.authorId ?? fu.agentId,
          text: `Follow-up completed: ${body.outcome}${
            leadStatusUpdatedToLost
              ? " — 3 follow-ups unanswered, marked as Lost"
              : isNoAnswer
                ? " (Follow-up scheduled in 2 days)"
                : ""
          }`,
          createdAt: now,
        },
      }),
      this.prisma.lead.update({
        where: { id: fu.leadId },
        data: { lastContactedAt: now },
      }),
    ])

    await this.invalidateCache()
    return {
      followUp: fu,
      nextFollowUp: nextScheduledFollowUp,
      leadLost: leadStatusUpdatedToLost,
    }
  }

  @Patch("followups/:id/snooze")
  async snoozeFollowUp(@Param("id") id: string, @Body() body: { dueAt: string }) {
    let existing = await this.prisma.followUp.findUnique({ where: { id } })
    if (!existing && id.startsWith("f-auto-")) {
      const leadId = id.slice("f-auto-".length)
      const lead = await this.prisma.lead.findUnique({ where: { id: leadId } })
      if (lead) {
        existing = await this.ensurePendingFollowUp(lead)
      }
    }
    const fu = await this.prisma.followUp.update({
      where: { id },
      data: { dueAt: body.dueAt, reminderSentAt: null },
    })
    await this.invalidateCache()
    return fu
  }

  // --- Bookings ---
  @Get("bookings")
  async getBookings() {
    return this.prisma.booking.findMany({
      orderBy: [{ serviceDate: "desc" }, { createdAt: "desc" }],
    })
  }

  @Get("bookings/:id")
  async getBooking(@Param("id") id: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id } })
    if (!booking) {
      throw new NotFoundException("Booking not found.")
    }
    return booking
  }

  @Post("bookings")
  async createBooking(@Req() req: any, @Body() body: any) {
    if (!body.leadId) {
      throw new BadRequestException("A valid leadId is required to create a booking.")
    }

    const existingLead = await this.prisma.lead.findUnique({
      where: { id: body.leadId },
    })
    if (!existingLead) {
      throw new BadRequestException("Referenced lead does not exist.")
    }

    const agentId = await this.resolveValidUserId(
      body.agentId,
      existingLead.assignedAgentId,
      req?.user?.id,
      existingLead.createdBy,
    )
    if (!agentId) {
      throw new BadRequestException("No valid agent/user found to assign the booking.")
    }

    const now = body.createdAt ?? new Date().toISOString()
    const id = body.id ?? uid("b")
    const ref = await this.nextBookingRef(body.ref)
    const amountSar = Number(body.amountSar ?? 0)

    // Remove auto-placeholder booking if user is replacing it with a confirmed booking
    const autoPlaceholderId = `b-auto-${body.leadId}`
    if (id !== autoPlaceholderId) {
      await this.prisma.booking.deleteMany({
        where: { id: autoPlaceholderId, amountSar: 0 },
      })
    }

    const data = {
      leadId: body.leadId,
      customerName: body.customerName || existingLead.customerName,
      phone: body.phone || existingLead.phone,
      serviceId: body.serviceId || existingLead.serviceId,
      serviceDate: body.serviceDate || threeDaysFromNowIso(),
      timeSlot: body.timeSlot || "10:00",
      propertyType: body.propertyType || "Villa",
      location: body.location || existingLead.location || "Riyadh",
      amountSar,
      status: body.status || "scheduled",
      agentId,
      brand: body.brand || existingLead.brand || "MServe",
      bookingType: body.bookingType || "one_off",
      frequency: body.frequency || null,
      daysOfWeek: Array.isArray(body.daysOfWeek) ? body.daysOfWeek : [],
      endDate: body.endDate || null,
      totalVisits: Number(body.totalVisits ?? 1),
      createdAt: now,
    }

    const booking = await this.prisma.booking.upsert({
      where: { id },
      update: data,
      create: { id, ref, ...data },
    })

    await this.prisma.lead.update({
      where: { id: body.leadId },
      data: {
        status: "booked",
        lastContactedAt: now,
        ...(amountSar > 0 ? { estimatedValue: amountSar } : {}),
        ...(!existingLead.assignedAgentId ? { assignedAgentId: agentId } : {}),
      },
    })

    if (existingLead.status !== "booked") {
      await this.prisma.statusChange.create({
        data: {
          id: body.statusChangeId ?? uid("sh"),
          leadId: body.leadId,
          from: existingLead.status,
          to: "booked",
          changedBy: body.changedBy || req?.user?.id || agentId,
          changedAt: now,
        },
      })
    }

    await this.invalidateCache()
    return booking
  }

  @Patch("bookings/:id")
  async updateBooking(@Param("id") id: string, @Body() body: any) {
    const existing = await this.prisma.booking.findUnique({ where: { id } })
    if (!existing) {
      throw new NotFoundException("Booking not found.")
    }

    const patch: Record<string, any> = {}
    if (body.customerName !== undefined) patch.customerName = String(body.customerName)
    if (body.phone !== undefined) patch.phone = String(body.phone)
    if (body.serviceId !== undefined) patch.serviceId = String(body.serviceId)
    if (body.serviceDate !== undefined) patch.serviceDate = String(body.serviceDate)
    if (body.timeSlot !== undefined) patch.timeSlot = String(body.timeSlot)
    if (body.propertyType !== undefined) patch.propertyType = String(body.propertyType)
    if (body.location !== undefined) patch.location = String(body.location)
    if (body.amountSar !== undefined) patch.amountSar = Number(body.amountSar)
    if (body.status !== undefined) patch.status = String(body.status)
    if (body.brand !== undefined) patch.brand = String(body.brand)
    if (body.bookingType !== undefined) patch.bookingType = String(body.bookingType)
    if (body.frequency !== undefined) patch.frequency = body.frequency ? String(body.frequency) : null
    if (body.daysOfWeek !== undefined) patch.daysOfWeek = Array.isArray(body.daysOfWeek) ? body.daysOfWeek : []
    if (body.endDate !== undefined) patch.endDate = body.endDate ? String(body.endDate) : null
    if (body.totalVisits !== undefined) patch.totalVisits = Number(body.totalVisits)
    if (body.agentId !== undefined) {
      const validAgentId = await this.resolveValidUserId(body.agentId, existing.agentId)
      if (validAgentId) patch.agentId = validAgentId
    }

    const booking = await this.prisma.booking.update({
      where: { id },
      data: patch,
    })

    if (patch.amountSar !== undefined && patch.amountSar > 0) {
      await this.prisma.lead.updateMany({
        where: { id: existing.leadId },
        data: { estimatedValue: patch.amountSar },
      })
    }

    await this.invalidateCache()
    return booking
  }

  @Delete("bookings/:id")
  async deleteBooking(@Param("id") id: string, @Req() req: any) {
    const existing = await this.prisma.booking.findUnique({ where: { id } })
    if (!existing) {
      throw new NotFoundException("Booking not found.")
    }

    await this.prisma.booking.delete({ where: { id } })

    const remainingCount = await this.prisma.booking.count({
      where: { leadId: existing.leadId },
    })

    let revertedLeadId: string | null = null
    if (remainingCount === 0) {
      const lead = await this.prisma.lead.findUnique({ where: { id: existing.leadId } })
      if (lead && lead.status === "booked") {
        const now = new Date().toISOString()
        await this.prisma.$transaction([
          this.prisma.lead.update({
            where: { id: lead.id },
            data: { status: "interested", lastContactedAt: now },
          }),
          this.prisma.statusChange.create({
            data: {
              id: uid("sh"),
              leadId: lead.id,
              from: "booked",
              to: "interested",
              changedBy: req?.user?.id || existing.agentId,
              changedAt: now,
            },
          }),
        ])
        revertedLeadId = lead.id
      }
    }

    await this.invalidateCache()
    return { deleted: true, revertedLeadId }
  }

  // --- Marketing Spend ---
  @Post("marketing-spend")
  async upsertSpend(@Body() body: any) {
    const id = body.id ?? uid("ms")
    const startDate =
      body.startDate || (body.month ? `${body.month}-01` : new Date().toISOString().slice(0, 10))
    const endDate = body.endDate || startDate
    const month = body.month || startDate.slice(0, 7)
    const data = {
      campaign: body.campaign,
      channel: body.channel,
      sourceId: body.sourceId ?? "",
      startDate,
      endDate,
      month,
      amountSar: Number(body.amountSar),
      brand: body.brand ?? "MServe",
      notes: body.notes ?? null,
    }
    const spend = await this.prisma.marketingSpend.upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    })
    await this.invalidateCache()
    return spend
  }

  @Delete("marketing-spend/:id")
  async deleteSpend(@Param("id") id: string) {
    await this.prisma.marketingSpend.delete({ where: { id } })
    await this.invalidateCache()
    return { deleted: true }
  }

  // --- Campaign Management (Super Admin) ---
  @Post("campaigns/update")
  async updateCampaign(@Body() body: { oldName: string; newName: string; channel?: string }) {
    const { oldName, newName, channel } = body
    if (!oldName) throw new BadRequestException("oldName is required")

    const spendUpdate: any = {}
    if (newName && newName !== oldName) spendUpdate.campaign = newName
    if (channel) spendUpdate.channel = channel

    if (Object.keys(spendUpdate).length > 0) {
      await this.prisma.marketingSpend.updateMany({
        where: { campaign: oldName },
        data: spendUpdate,
      })
    }

    if (newName && newName !== oldName) {
      await this.prisma.lead.updateMany({
        where: { campaign: oldName },
        data: { campaign: newName },
      })
    }

    await this.invalidateCache()
    return { success: true }
  }

  @Delete("campaigns/:name")
  async deleteCampaign(@Param("name") name: string) {
    const decodedName = decodeURIComponent(name)
    await this.prisma.marketingSpend.deleteMany({
      where: { campaign: decodedName },
    })
    await this.prisma.lead.updateMany({
      where: { campaign: decodedName },
      data: { campaign: null },
    })
    await this.invalidateCache()
    return { success: true }
  }

  // --- Users ---
  @Post("users")
  async upsertUser(@Body() body: any) {
    const id = body.id ?? uid("u")
    const existing = await this.prisma.user.findUnique({ where: { id } })

    let password = (existing as any)?.password
    if (body.password && body.password !== "••••••••") {
      password = body.password.startsWith("$2") ? body.password : await hashPassword(body.password)
    } else if (!password) {
      password = await hashPassword("MServe@123")
    }

    const data: any = {
      name: body.name,
      email: body.email,
      phone: body.phone,
      role: body.role,
      active: Boolean(body.active),
      joinedAt: body.joinedAt || existing?.joinedAt || new Date().toISOString(),
      avatarColor: body.avatarColor,
      avatarUrl: body.avatarUrl ?? null,
      brand: body.brand,
      password,
    }
    const user = await (this.prisma.user as any).upsert({
      where: { id },
      update: data,
      create: { id, ...data },
    })
    await this.invalidateCache()
    return user
  }

  @Patch("users/:id/reset-password")
  async resetUserPassword(@Param("id") id: string, @Body() body: { password: string }) {
    const hashedPassword = await hashPassword(body.password)
    const user = await (this.prisma.user as any).update({
      where: { id },
      data: { password: hashedPassword },
    })
    await this.invalidateCache()
    return user
  }

  @Patch("users/:id/toggle-active")
  async toggleUserActive(@Param("id") id: string) {
    const existing = await this.prisma.user.findUniqueOrThrow({ where: { id } })
    const user = await this.prisma.user.update({
      where: { id },
      data: { active: !existing.active },
    })
    await this.invalidateCache()
    return user
  }

  @Delete("users/:id")
  async deleteUser(@Param("id") id: string) {
    await this.prisma.user.delete({ where: { id } })
    await this.invalidateCache()
    return { deleted: true }
  }

  // --- Taxonomy & Statuses ---
  @Post("taxonomy/:kind")
  async upsertTaxonomy(
    @Param("kind") kind: "services" | "sources" | "roles" | "channels" | "zones",
    @Body() body: any,
  ) {
    const data = { name: body.name, active: Boolean(body.active) }
    const roleData: any = {
      ...data,
      ...(Array.isArray(body.modules) ? { modules: body.modules } : {}),
    }
    const result =
      kind === "services"
        ? await this.prisma.serviceTaxonomy.upsert({
            where: { id: body.id },
            update: data,
            create: { id: body.id, ...data },
          })
        : kind === "sources"
          ? await this.prisma.sourceTaxonomy.upsert({
              where: { id: body.id },
              update: data,
              create: { id: body.id, ...data },
            })
          : kind === "channels"
            ? await this.channelTaxonomy.upsert({
                where: { id: body.id },
                update: data,
                create: { id: body.id, ...data },
              })
            : kind === "zones"
              ? await this.zoneTaxonomy.upsert({
                  where: { id: body.id },
                  update: data,
                  create: { id: body.id, ...data },
                })
              : await (this.roleTaxonomy as any).upsert({
                  where: { id: body.id },
                  update: roleData,
                  create: { id: body.id, ...roleData },
                })
    await this.invalidateCache()
    return result
  }

  @Patch("taxonomy/:kind/:id/toggle")
  async toggleTaxonomy(
    @Param("kind") kind: "services" | "sources" | "roles" | "channels" | "zones",
    @Param("id") id: string,
  ) {
    if (kind === "services") {
      const existing = await this.prisma.serviceTaxonomy.findUniqueOrThrow({ where: { id } })
      const updated = await this.prisma.serviceTaxonomy.update({
        where: { id },
        data: { active: !existing.active },
      })
      await this.invalidateCache()
      return updated
    } else if (kind === "sources") {
      const existing = await this.prisma.sourceTaxonomy.findUniqueOrThrow({ where: { id } })
      const updated = await this.prisma.sourceTaxonomy.update({
        where: { id },
        data: { active: !existing.active },
      })
      await this.invalidateCache()
      return updated
    } else if (kind === "channels") {
      const existing = await this.channelTaxonomy.findUniqueOrThrow({ where: { id } })
      const updated = await this.channelTaxonomy.update({
        where: { id },
        data: { active: !existing.active },
      })
      await this.invalidateCache()
      return updated
    } else if (kind === "zones") {
      const existing = await this.zoneTaxonomy.findUniqueOrThrow({ where: { id } })
      const updated = await this.zoneTaxonomy.update({
        where: { id },
        data: { active: !existing.active },
      })
      await this.invalidateCache()
      return updated
    } else {
      const existing = await this.roleTaxonomy.findUniqueOrThrow({ where: { id } })
      const updated = await this.roleTaxonomy.update({
        where: { id },
        data: { active: !existing.active },
      })
      await this.invalidateCache()
      return updated
    }
  }

  @Delete("taxonomy/:kind/:id")
  async deleteTaxonomy(
    @Param("kind") kind: "services" | "sources" | "roles" | "channels" | "zones",
    @Param("id") id: string,
  ) {
    if (kind === "services") {
      await this.prisma.serviceTaxonomy.delete({ where: { id } })
    } else if (kind === "sources") {
      await this.prisma.sourceTaxonomy.delete({ where: { id } })
    } else if (kind === "channels") {
      await this.channelTaxonomy.delete({ where: { id } })
    } else if (kind === "zones") {
      await this.zoneTaxonomy.delete({ where: { id } })
    } else {
      await this.roleTaxonomy.delete({ where: { id } })
    }
    await this.invalidateCache()
    return { deleted: true }
  }

  @Patch("statuses/:id")
  async updateStatus(@Param("id") id: string, @Body() body: any) {
    const updated = await this.prisma.leadStatus.update({
      where: { id },
      data: body,
    })
    await this.invalidateCache()
    return updated
  }

  // --- Imports ---
  @Post("imports")
  async commitImport(@Req() req: any, @Body() body: any) {
    const batchId = body.id ?? uid("ib")
    const createdAt = body.createdAt ?? new Date().toISOString()
    const leadsToCreate = Array.isArray(body.leads) ? body.leads : []
    const uploadedBy = body.uploadedBy || req?.user?.id || ""

    const createdLeads: any[] = []
    if (leadsToCreate.length > 0) {
      const refs = await this.prisma.lead.findMany({ select: { ref: true } })
      let maxNum = refs.reduce((max, r) => {
        const n = Number.parseInt(r.ref.replace(/^LD-/, ""), 10)
        return Number.isFinite(n) && n > max ? n : max
      }, 1000)

      for (const item of leadsToCreate) {
        maxNum++
        const leadId = item.id || uid("l")
        const leadRef = item.ref || `LD-${maxNum}`
        const itemCreated = item.createdAt || createdAt
        const status = item.status || "new"

        const newLead = await (this.prisma.lead as any).create({
          data: {
            id: leadId,
            ref: leadRef,
            customerName: item.customerName || "Customer",
            phone: item.phone || "",
            secondaryPhone: item.secondaryPhone ?? null,
            sourceId: item.sourceId || "website",
            serviceId: item.serviceId || "maid",
            status,
            assignedAgentId: item.assignedAgentId || null,
            entryType: item.assignedAgentId ? "supervisor_assigned" : "self_entered",
            createdBy: uploadedBy,
            brand: item.brand || "MServe",
            location: item.location || "Riyadh",
            zone: item.zone ?? null,
            leadType: item.leadType ?? "marketing",
            campaign: item.campaign ?? null,
            createdAt: itemCreated,
            lastContactedAt: null,
            estimatedValue: Number(item.estimatedValue ?? 0),
          },
        })

        await this.prisma.statusChange.create({
          data: {
            id: uid("sh"),
            leadId: newLead.id,
            from: null,
            to: status,
            changedBy: uploadedBy,
            changedAt: itemCreated,
          },
        })

        if (item.remark?.trim()) {
          await this.prisma.remark.create({
            data: {
              id: uid("r"),
              leadId: newLead.id,
              authorId: uploadedBy,
              text: item.remark.trim(),
              createdAt: itemCreated,
            },
          })
        }

        createdLeads.push(newLead)
      }
    }

    const batch = await this.prisma.importBatch.create({
      data: {
        id: batchId,
        fileName: body.fileName,
        sourceType: body.sourceType,
        uploadedBy,
        totalRows: Number(body.totalRows ?? leadsToCreate.length),
        importedRows: Number(body.importedRows ?? createdLeads.length),
        flaggedRows: Number(body.flaggedRows ?? 0),
        status: body.status ?? "completed",
        createdAt,
      },
    })
    await this.invalidateCache()
    return { batch, createdCount: createdLeads.length }
  }

  // --- Notifications ---
  @Patch("notifications/:id/read")
  async markNotificationRead(@Param("id") id: string) {
    const notif = await this.prisma.appNotification.update({
      where: { id },
      data: { readAt: new Date().toISOString() },
    })
    await this.invalidateCache()
    return notif
  }

  @Post("notifications/read-all")
  async markAllNotificationsRead() {
    await this.prisma.appNotification.updateMany({
      where: { readAt: null },
      data: { readAt: new Date().toISOString() },
    })
    await this.invalidateCache()
    return { updated: true }
  }
}

