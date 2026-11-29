import { useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, CalendarCheck, Clock4, Percent, Users, Wallet } from "lucide-react"
import { PageHeader } from "@/components/common/page-header"
import { KpiCard } from "@/components/common/kpi-card"
import { LeadsTable } from "@/components/leads/leads-table"
import { LeadDetailSheet } from "@/components/leads/lead-detail-sheet"
import { AgentAvatar } from "@/components/common/agent-avatar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BookingStatusBadge, StatusBadge } from "@/components/common/status-badge"
import { useApp } from "@/data/store"
import { OPEN_STATUSES, bucketOf, computeBookedRevenue } from "@/data/selectors"
import { serviceName } from "@/data/taxonomy"
import { fmtDate, fmtDateTime, num, pct, sar } from "@/lib/format"

export default function AgentDetailPage() {
  const { agentId } = useParams()
  const users = useApp((s) => s.users)
  const leads = useApp((s) => s.leads)
  const bookings = useApp((s) => s.bookings)
  const followUps = useApp((s) => s.followUps)
  const [openLead, setOpenLead] = useState<string | null>(null)

  const agent = users.find((u) => u.id === agentId)

  const data = useMemo(() => {
    const mine = leads.filter((l) => l.assignedAgentId === agentId)
    const ids = new Set(mine.map((l) => l.id))
    const myBookings = bookings.filter((b) => ids.has(b.leadId))
    const live = myBookings.filter((b) => b.status !== "cancelled")
    const booked = mine.filter((l) => l.status === "booked").length
    const valid = mine.length - mine.filter((l) => l.status === "invalid").length
    const myFollowUps = followUps
      .filter((f) => f.agentId === agentId && f.status === "pending" && ids.has(f.leadId))
      .map((f) => ({ ...f, bucket: bucketOf(f), lead: leads.find((l) => l.id === f.leadId)! }))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    return {
      leads: mine,
      bookings: myBookings,
      revenue: computeBookedRevenue(mine, live),
      open: mine.filter((l) => OPEN_STATUSES.includes(l.status)).length,
      booked,
      conversion: valid ? (booked / valid) * 100 : 0,
      followUps: myFollowUps,
      overdue: myFollowUps.filter((f) => f.bucket === "overdue").length,
    }
  }, [leads, bookings, followUps, agentId])

  if (!agent) {
    return (
      <div className="space-y-4">
        <PageHeader title="Agent not found" description="This agent no longer exists." />
        <Button variant="outline" nativeButton={false} render={<Link to="/agents" />}>
          <ArrowLeft className="size-4" /> Back to agents
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2"
        nativeButton={false}
        render={<Link to="/agents" />}
      >
        <ArrowLeft className="size-4" /> All agents
      </Button>

      <div className="flex flex-wrap items-center gap-4">
        <AgentAvatar agentId={agent.id} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{agent.name}</h1>
            <Badge variant={agent.active ? "default" : "secondary"}>
              {agent.active ? "Active" : "Inactive"}
            </Badge>
          </div>
          <p className="text-muted-foreground text-sm">
            {agent.email} · {agent.phone} · {agent.brand} · joined {fmtDate(agent.joinedAt)}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          label="Total Leads"
          value={num(data.leads.length)}
          sub={`${num(data.open)} open`}
          icon={Users}
          tone="primary"
        />
        <KpiCard label="Booked" value={num(data.booked)} icon={CalendarCheck} tone="success" />
        <KpiCard label="Conversion" value={pct(data.conversion)} icon={Percent} tone="accent" />
        <KpiCard label="Revenue" value={sar(data.revenue)} icon={Wallet} />
        <KpiCard
          label="Overdue"
          value={num(data.overdue)}
          sub={`${data.followUps.length} pending`}
          icon={Clock4}
          tone={data.overdue ? "danger" : "default"}
        />
      </div>

      <Tabs defaultValue="leads">
        <TabsList>
          <TabsTrigger value="leads">Leads ({data.leads.length})</TabsTrigger>
          <TabsTrigger value="followups">Follow-ups ({data.followUps.length})</TabsTrigger>
          <TabsTrigger value="bookings">Bookings ({data.bookings.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="leads" className="mt-4">
          <LeadsTable leads={data.leads} onOpenLead={setOpenLead} showAgent={false} />
        </TabsContent>

        <TabsContent value="followups" className="mt-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">
                Pending follow-ups (read-only)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.followUps.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setOpenLead(f.leadId)}
                  className="hover:bg-muted/50 flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{f.lead?.customerName}</p>
                    <p className="text-muted-foreground truncate text-xs">{f.note}</p>
                  </div>
                  {f.lead && <StatusBadge status={f.lead.status} />}
                  <span
                    className={
                      f.bucket === "overdue"
                        ? "text-destructive shrink-0 text-xs font-medium"
                        : "text-muted-foreground shrink-0 text-xs"
                    }
                  >
                    {fmtDateTime(f.dueAt)}
                  </span>
                </button>
              ))}
              {!data.followUps.length && (
                <p className="text-muted-foreground py-8 text-center text-sm">
                  No pending follow-ups.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bookings" className="mt-4">
          <Card>
            <CardContent className="space-y-2 pt-4">
              {data.bookings.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2"
                >
                  <span className="text-muted-foreground font-mono text-xs">{b.ref}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {b.customerName}
                  </span>
                  <span className="text-muted-foreground text-xs">{serviceName(b.serviceId)}</span>
                  <span className="text-muted-foreground text-xs">{fmtDate(b.serviceDate)}</span>
                  <span className="text-sm font-medium tabular-nums">{sar(b.amountSar)}</span>
                  <BookingStatusBadge status={b.status} />
                </div>
              ))}
              {!data.bookings.length && (
                <p className="text-muted-foreground py-8 text-center text-sm">No bookings yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <LeadDetailSheet leadId={openLead} onOpenChange={(v) => !v && setOpenLead(null)} />
    </div>
  )
}
