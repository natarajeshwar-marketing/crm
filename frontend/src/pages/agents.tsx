import { useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { ArrowRight, Download, Users } from "lucide-react"
import { PageHeader } from "@/components/common/page-header"
import { FilterBar } from "@/components/common/filter-bar"
import { AXIS, ChartCard, ChartTooltip } from "@/components/charts/chart-kit"
import { AgentAvatar } from "@/components/common/agent-avatar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useApp } from "@/data/store"
import { defaultFilters, useAgentStats, type Filters } from "@/data/selectors"
import { fmtDate, num, pct, sar } from "@/lib/format"
import { exportCsv } from "@/lib/export"

export default function AgentsPage() {
  const users = useApp((s) => s.users)
  const toggleActive = useApp((s) => s.toggleUserActive)
  const setSelectedAgentId = useApp((s) => s.setSelectedAgentId)
  const [filters, setFilters] = useState<Filters>(defaultFilters)
  const [sortBy, setSortBy] = useState<"revenue" | "conversion" | "leads">("revenue")
  const stats = useAgentStats(filters)

  const sorted = [...stats].sort((a, b) =>
    sortBy === "revenue"
      ? b.revenue - a.revenue
      : sortBy === "conversion"
        ? b.conversion - a.conversion
        : b.leads - a.leads,
  )
  const activeOrRanked = sorted.filter((a) => (sortBy === "revenue" ? a.revenue > 0 : a.leads > 0))
  const chartData = (activeOrRanked.length > 0 ? activeOrRanked : sorted).slice(0, 8)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agents"
        description="Team roster, workload balance and side-by-side performance comparison."
        actions={
          <Button
            variant="outline"
            onClick={() =>
              exportCsv(
                "mserve-agent-performance.csv",
                sorted.map((a) => ({
                  Agent: a.name,
                  Brand: a.brand,
                  Status: a.active ? "Active" : "Inactive",
                  Leads: a.leads,
                  Open: a.open,
                  Booked: a.booked,
                  Lost: a.lost,
                  "Conversion %": a.conversion.toFixed(1),
                  "Revenue (SAR)": a.revenue,
                  "Overdue follow-ups": a.overdue,
                  "Self-entered": a.selfEntered,
                  Assigned: a.assigned,
                })),
              )
            }
          >
            <Download className="size-4" /> Export
          </Button>
        }
      />

      <FilterBar
        value={filters}
        onChange={setFilters}
        show={["date", "service"]}
        prefix={
          <Tabs value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
            <TabsList>
              <TabsTrigger value="revenue">By revenue</TabsTrigger>
              <TabsTrigger value="conversion">By conversion</TabsTrigger>
              <TabsTrigger value="leads">By volume</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      <ChartCard
        title="Performance comparison"
        description={
          sortBy === "revenue"
            ? "Booked revenue by agent in the selected period"
            : sortBy === "conversion"
              ? "Lead-to-booking conversion rate by agent"
              : "Total lead volume by agent in the selected period"
        }
      >
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis
              dataKey="name"
              tickFormatter={(v: string) => v.split(" ")[0]}
              interval={0}
              {...AXIS}
            />
            <YAxis
              tickFormatter={(v) =>
                sortBy === "revenue"
                  ? sar(Number(v), true)
                  : sortBy === "conversion"
                    ? pct(Number(v), 0)
                    : num(Number(v))
              }
              width={64}
              {...AXIS}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.4 }}
              content={
                <ChartTooltip
                  formatter={(v) =>
                    sortBy === "revenue"
                      ? sar(v)
                      : sortBy === "conversion"
                        ? pct(Number(v), 1)
                        : `${num(Number(v))} leads`
                  }
                />
              }
            />
            <Bar
              isAnimationActive={false}
              dataKey={sortBy}
              name={
                sortBy === "revenue"
                  ? "Booked revenue"
                  : sortBy === "conversion"
                    ? "Conversion rate"
                    : "Total leads"
              }
              radius={[4, 4, 0, 0]}
              maxBarSize={48}
            >
              {chartData.map((a) => (
                <Cell key={a.agentId} fill={a.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="min-w-[200px]">Agent</TableHead>
                <TableHead>Brand</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Open</TableHead>
                <TableHead className="text-right">Booked</TableHead>
                <TableHead className="text-right">Conversion</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">Overdue</TableHead>
                <TableHead>Entry mix</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((a) => {
                const user = users.find((u) => u.id === a.agentId)!
                return (
                  <TableRow key={a.agentId}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => setSelectedAgentId(a.agentId)}
                        className="group flex cursor-pointer items-center gap-2.5 text-left"
                      >
                        <AgentAvatar agentId={a.agentId} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium transition-colors group-hover:text-[#EF8421]">
                              {a.name}
                            </span>
                            {!a.active && (
                              <Badge variant="secondary" className="text-[10px]">
                                Inactive
                              </Badge>
                            )}
                          </div>
                          <div className="text-muted-foreground truncate text-xs">
                            {user.email} · joined {fmtDate(user.joinedAt)}
                          </div>
                        </div>
                      </button>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                      {a.brand}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{num(a.leads)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(a.open)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(a.booked)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {pct(a.conversion, 0)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {sar(a.revenue)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {a.overdue > 0 ? (
                        <span className="text-destructive font-medium">{a.overdue}</span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="text-muted-foreground flex items-center gap-1 text-[11px]">
                        <span className="bg-primary/15 text-primary rounded px-1.5 py-0.5 font-medium">
                          {a.selfEntered} self
                        </span>
                        <span className="bg-accent/15 rounded px-1.5 py-0.5 font-medium">
                          {a.assigned} assigned
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => toggleActive(a.agentId)}>
                          {a.active ? "Deactivate" : "Activate"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label="Open agent details"
                          onClick={() => setSelectedAgentId(a.agentId)}
                        >
                          <ArrowRight className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        {sorted.length === 0 && (
          <div className="text-muted-foreground flex flex-col items-center gap-2 py-12 text-sm">
            <Users className="size-5" />
            No agents configured yet.
          </div>
        )}
      </Card>
    </div>
  )
}
