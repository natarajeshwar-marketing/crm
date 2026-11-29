import { useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import {
  AlertTriangle,
  CalendarCheck,
  Clock4,
  Percent,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react"
import { PageHeader } from "@/components/common/page-header"
import { FilterBar } from "@/components/common/filter-bar"
import { KpiCard } from "@/components/common/kpi-card"
import { AXIS, CHART_COLORS, ChartCard, ChartTooltip } from "@/components/charts/chart-kit"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { AgentAvatar } from "@/components/common/agent-avatar"
import { StatusBadge } from "@/components/common/status-badge"
import { useApp, useCurrentUser } from "@/data/store"
import {
  computeKpis,
  defaultFilters,
  leadsBySource,
  monthlyTrend,
  statusFunnel,
  useAgentStats,
  useFollowUpQueue,
  useRoi,
  useScopedData,
  type Filters,
} from "@/data/selectors"
import { monthLabel, num, pct, sar } from "@/lib/format"
import { sourceName, statusName } from "@/data/taxonomy"

export default function DashboardPage() {
  const me = useCurrentUser()
  const navigate = useNavigate()
  const statuses = useApp((s) => s.statuses)
  const setSelectedAgentId = useApp((s) => s.setSelectedAgentId)
  const [filters, setFilters] = useState<Filters>(defaultFilters)
  const { leads, bookings } = useScopedData(filters)
  const kpis = useMemo(() => computeKpis(leads, bookings), [leads, bookings])
  const agentStats = useAgentStats(filters)
  const queue = useFollowUpQueue()
  const roi = useRoi(6, filters.brand)

  const isAgent = me.role === "agent"
  const isMarketing = me.role === "marketing"

  const trend = useMemo(() => monthlyTrend(leads, bookings), [leads, bookings])
  const sources = useMemo(() => leadsBySource(leads, sourceName), [leads])
  const funnel = useMemo(() => statusFunnel(leads), [leads])
  const overdue = queue.filter((f) => f.bucket === "overdue")
  const dueToday = queue.filter((f) => f.bucket === "today")

  const leadsRoute = isAgent ? "/my-leads" : "/leads"
  const topAgents = agentStats.filter((a) => a.leads > 0).slice(0, 6)

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAgent ? `Welcome back, ${me.name.split(" ")[0]}` : "Dashboard"}
        description={
          isAgent
            ? "Your personal pipeline — leads you logged yourself and leads assigned to you."
            : "Company-wide lead, booking and revenue performance across MServe."
        }
      />

      <FilterBar
        value={filters}
        onChange={setFilters}
        show={isAgent ? ["date", "service", "source"] : ["date", "agent", "service", "source"]}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Leads"
          value={num(kpis.total)}
          sub={`${num(kpis.open)} still open`}
          icon={Users}
          tone="primary"
          onClick={() => navigate(leadsRoute)}
        />
        <KpiCard
          label="Bookings"
          value={num(kpis.booked)}
          sub={`${num(kpis.interested)} interested`}
          icon={CalendarCheck}
          tone="success"
          onClick={() => navigate("/bookings")}
        />
        <KpiCard
          label="Conversion Rate"
          value={pct(kpis.conversion)}
          sub="booked ÷ valid leads"
          icon={Percent}
          tone="accent"
        />
        <KpiCard
          label="Booked Amount"
          value={sar(kpis.revenue)}
          sub={`${sar(kpis.scheduledRevenue)} active`}
          icon={Wallet}
          tone="primary"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Invalid Leads"
          value={num(kpis.invalid)}
          sub={`${pct(kpis.total ? (kpis.invalid / kpis.total) * 100 : 0)} of total`}
          icon={AlertTriangle}
          tone="danger"
        />
        <KpiCard
          label="Avg. Booking Value"
          value={sar(kpis.avgTicket)}
          sub="per confirmed booking"
          icon={TrendingUp}
        />
        <KpiCard
          label="Overdue Follow-ups"
          value={num(overdue.length)}
          sub={`${dueToday.length} due today`}
          icon={Clock4}
          tone={overdue.length ? "danger" : "default"}
          onClick={() => navigate("/followups")}
        />
        {isAgent ? (
          <KpiCard
            label="Self-entered Leads"
            value={num(leads.filter((l) => l.entryType === "self_entered").length)}
            sub={`${num(leads.filter((l) => l.entryType === "supervisor_assigned").length)} assigned to you`}
            icon={Sparkles}
            tone="accent"
          />
        ) : (
          <KpiCard
            label="Marketing ROI"
            value={`${roi.totals.roi.toFixed(2)}×`}
            sub={`${sar(roi.totals.cpl)} cost per lead`}
            icon={Sparkles}
            tone="accent"
            onClick={() => navigate("/marketing")}
          />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          title="Monthly trend"
          description="Leads received vs. bookings confirmed"
          className="lg:col-span-2"
        >
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="month" tickFormatter={monthLabel} {...AXIS} />
              <YAxis {...AXIS} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                content={<ChartTooltip labelFormatter={monthLabel} />}
              />
              <Bar
                isAnimationActive={false}
                dataKey="leads"
                name="Leads"
                fill="var(--chart-1)"
                radius={[4, 4, 0, 0]}
                maxBarSize={38}
              />
              <Bar
                isAnimationActive={false}
                dataKey="bookings"
                name="Bookings"
                fill="var(--chart-2)"
                radius={[4, 4, 0, 0]}
                maxBarSize={38}
              />
              <Line
                isAnimationActive={false}
                type="monotone"
                dataKey="revenue"
                name="Revenue"
                stroke="var(--chart-3)"
                strokeWidth={2}
                dot={false}
                hide
              />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Leads by source" description="Where the pipeline comes from">
          <div className="flex items-center gap-2">
            <ResponsiveContainer width="55%" height={200}>
              <PieChart>
                <Pie
                  isAnimationActive={false}
                  data={sources}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={44}
                  outerRadius={72}
                  paddingAngle={2}
                  stroke="none"
                >
                  {sources.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="min-w-0 flex-1 space-y-1.5 pr-2">
              {sources.map((s, i) => (
                <li key={s.id} className="flex items-center gap-2 text-xs">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                  />
                  <span className="truncate">{s.name}</span>
                  <span className="text-muted-foreground ml-auto tabular-nums">{s.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Status funnel" description="Pipeline health by stage">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart
              data={funnel}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
            >
              <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis type="number" {...AXIS} />
              <YAxis
                type="category"
                dataKey="key"
                width={72}
                tickFormatter={statusName}
                {...AXIS}
              />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                content={<ChartTooltip labelFormatter={statusName} />}
              />
              <Bar
                isAnimationActive={false}
                dataKey="value"
                name="Leads"
                radius={[0, 4, 4, 0]}
                maxBarSize={24}
              >
                {funnel.map((f) => (
                  <Cell
                    key={f.key}
                    fill={statuses.find((s) => s.id === f.key)?.color ?? "var(--chart-1)"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {isAgent ? (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-sm font-semibold">Today's follow-ups</CardTitle>
              <CardAction>
                <Button variant="ghost" size="sm" onClick={() => navigate("/followups")}>
                  View all
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-2">
              {[...overdue, ...dueToday].slice(0, 6).map((f) => (
                <div
                  key={f.id}
                  className="hover:bg-muted/50 flex items-center gap-3 rounded-lg border px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{f.lead.customerName}</p>
                    <p className="text-muted-foreground truncate text-xs">{f.note}</p>
                  </div>
                  <StatusBadge status={f.lead.status} />
                  <Badge
                    variant={f.bucket === "overdue" ? "destructive" : "secondary"}
                    className="shrink-0 text-[10px]"
                  >
                    {f.bucket === "overdue" ? "Overdue" : "Due today"}
                  </Badge>
                </div>
              ))}
              {overdue.length + dueToday.length === 0 && (
                <p className="text-muted-foreground py-8 text-center text-sm">
                  Nothing due today. Nice work.
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <ChartCard
            title="Agent leaderboard"
            description="Booked revenue and conversion by agent"
            className="lg:col-span-2"
          >
            <div className="space-y-2.5 px-2 pt-1 pb-2">
              {topAgents.map((a) => {
                const max = Math.max(...topAgents.map((x) => x.revenue), 1)
                return (
                  <button
                    key={a.agentId}
                    onClick={() => setSelectedAgentId(a.agentId)}
                    className="group hover:bg-muted/50 flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left"
                  >
                    <AgentAvatar agentId={a.agentId} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium transition-colors group-hover:text-[#EF8421]">
                          {a.name}
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums">
                          {sar(a.revenue)}
                        </span>
                      </div>
                      <Progress value={(a.revenue / max) * 100} className="mt-1.5 h-1.5" />
                      <div className="text-muted-foreground mt-1 flex gap-3 text-[11px]">
                        <span>{a.leads} leads</span>
                        <span>{a.booked} booked</span>
                        <span>{pct(a.conversion, 0)} conv.</span>
                        {a.overdue > 0 && (
                          <span className="text-destructive font-medium">{a.overdue} overdue</span>
                        )}
                      </div>
                    </div>
                  </button>
                )
              })}
              {topAgents.length === 0 && (
                <p className="text-muted-foreground py-8 text-center text-sm">
                  No agent activity in this period.
                </p>
              )}
            </div>
          </ChartCard>
        )}
      </div>

      {!isAgent && (
        <ChartCard
          title="Revenue vs. marketing spend"
          description={`Last 6 months${isMarketing ? "" : " — all channels"}`}
        >
          <ResponsiveContainer width="100%" height={240}>
            <ComposedChart data={roi.monthly} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="month" tickFormatter={monthLabel} {...AXIS} />
              <YAxis tickFormatter={(v) => sar(Number(v), true)} width={64} {...AXIS} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                content={
                  <ChartTooltip
                    labelFormatter={monthLabel}
                    formatter={(v, name) => (name === "Leads" ? num(v) : sar(v))}
                  />
                }
              />
              <Bar
                isAnimationActive={false}
                dataKey="revenue"
                name="Booked revenue"
                fill="var(--chart-1)"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
              />
              <Bar
                isAnimationActive={false}
                dataKey="spend"
                name="Marketing spend"
                fill="var(--chart-2)"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>
      )}
    </div>
  )
}
