import { useMemo, useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { FileSpreadsheet } from "lucide-react"
import { PageHeader } from "@/components/common/page-header"
import { FilterBar } from "@/components/common/filter-bar"
import { AXIS, ChartCard, ChartTooltip } from "@/components/charts/chart-kit"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { SelectField } from "@/components/common/select-field"
import { useApp, useCurrentUser } from "@/data/store"
import {
  computeBookedRevenue,
  computeKpis,
  defaultFilters,
  leadsByService,
  useAgentStats,
  useScopedData,
  type Filters,
} from "@/data/selectors"
import { serviceName, sourceName, statusName } from "@/data/taxonomy"
import { fmtDate, num, pct, sar } from "@/lib/format"
import { exportMultiSheetXls, exportXls } from "@/lib/export"

export default function ReportsPage() {
  const me = useCurrentUser()
  const users = useApp((s) => s.users)
  const rawLeads = useApp((s) => s.leads)
  const rawBookings = useApp((s) => s.bookings)
  const [activeTab, setActiveTab] = useState("monthly")
  const [filters, setFilters] = useState<Filters>(defaultFilters)
  const { leads, bookings } = useScopedData(filters)
  const agentStats = useAgentStats(filters)
  const kpis = useMemo(() => computeKpis(leads, bookings), [leads, bookings])
  const byService = useMemo(() => leadsByService(leads, serviceName), [leads])

  const availableYears = useMemo(() => {
    const years = new Set<number>()
    const currentYear = new Date().getFullYear()
    years.add(currentYear)
    years.add(currentYear - 1)
    rawLeads.forEach((l) => {
      const yr = Number.parseInt(l.createdAt.slice(0, 4), 10)
      if (Number.isFinite(yr)) years.add(yr)
    })
    rawBookings.forEach((b) => {
      const yr = Number.parseInt(b.createdAt.slice(0, 4), 10)
      if (Number.isFinite(yr)) years.add(yr)
    })
    return Array.from(years).sort((a, b) => b - a)
  }, [rawLeads, rawBookings])

  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear())

  // Scoped to the entire selected year (Jan - Dec) and not affected by the top date range filter
  const yearLeads = useMemo(() => {
    const agentScope = me.role === "agent" ? me.id : filters.agentId
    return rawLeads.filter((l) => {
      const yr = Number.parseInt(l.createdAt.slice(0, 4), 10)
      return (
        yr === selectedYear &&
        (agentScope === "all" || l.assignedAgentId === agentScope) &&
        (filters.serviceId === "all" || l.serviceId === filters.serviceId) &&
        (filters.sourceId === "all" || l.sourceId === filters.sourceId) &&
        (filters.brand === "all" || l.brand === filters.brand)
      )
    })
  }, [rawLeads, selectedYear, filters, me])

  const yearBookings = useMemo(() => {
    const agentScope = me.role === "agent" ? me.id : filters.agentId
    return rawBookings.filter((b) => {
      const yr = Number.parseInt(b.createdAt.slice(0, 4), 10)
      return (
        yr === selectedYear &&
        b.status !== "cancelled" &&
        (agentScope === "all" || b.agentId === agentScope) &&
        (filters.serviceId === "all" || b.serviceId === filters.serviceId) &&
        (filters.brand === "all" || b.brand === filters.brand)
      )
    })
  }, [rawBookings, selectedYear, filters, me])

  const monthlyRows = useMemo(() => {
    const monthNames = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ]
    return monthNames.map((label, idx) => {
      const monthStr = `${selectedYear}-${String(idx + 1).padStart(2, "0")}`
      const monthLeads = yearLeads.filter((l) => l.createdAt.slice(0, 7) === monthStr)
      const monthBookings = yearBookings.filter((b) => b.createdAt.slice(0, 7) === monthStr)
      const bookedCount = Math.max(
        monthLeads.filter((l) => l.status === "booked").length,
        monthBookings.length,
      )
      const invalid = monthLeads.filter((l) => l.status === "invalid").length
      const valid = monthLeads.length - invalid
      const revenue = computeBookedRevenue(monthLeads, monthBookings)

      return {
        month: monthStr,
        label,
        leads: monthLeads.length,
        bookings: bookedCount,
        invalid,
        conversion: valid > 0 ? (bookedCount / valid) * 100 : 0,
        revenue,
      }
    })
  }, [selectedYear, yearLeads, yearBookings])

  const monthlyKpis = useMemo(() => {
    const totalLeads = monthlyRows.reduce((s, r) => s + r.leads, 0)
    const totalBookings = monthlyRows.reduce((s, r) => s + r.bookings, 0)
    const totalInvalid = monthlyRows.reduce((s, r) => s + r.invalid, 0)
    const validLeads = totalLeads - totalInvalid
    const conversion = validLeads > 0 ? (totalBookings / validLeads) * 100 : 0
    const totalRevenue = monthlyRows.reduce((s, r) => s + r.revenue, 0)
    return {
      total: totalLeads,
      booked: totalBookings,
      conversion,
      revenue: totalRevenue,
    }
  }, [monthlyRows])

  const displayedKpis = activeTab === "monthly" ? monthlyKpis : kpis

  const serviceRows = useMemo(
    () =>
      byService.map((s) => {
        const sLeads = leads.filter((l) => l.serviceId === s.id)
        const ids = new Set(sLeads.map((l) => l.id))
        const sBookings = bookings.filter((b) => ids.has(b.leadId) && b.status !== "cancelled")
        const bookedCount = Math.max(
          sLeads.filter((l) => l.status === "booked").length,
          sBookings.length,
        )
        const valid = sLeads.length - sLeads.filter((l) => l.status === "invalid").length
        return {
          id: s.id,
          name: s.name,
          leads: sLeads.length,
          bookings: bookedCount,
          conversion: valid ? (bookedCount / valid) * 100 : 0,
          revenue: computeBookedRevenue(sLeads, sBookings),
        }
      }),
    [byService, leads, bookings],
  )

  const agentRows = useMemo(() => {
    const raw = me.role === "agent" ? agentStats.filter((a) => a.agentId === me.id) : agentStats
    return raw.map((a) => {
      const cleanName = a.name.trim()
      const first = cleanName.split(/\s+/)[0] || cleanName
      return {
        ...a,
        name: cleanName,
        displayName: first,
      }
    })
  }, [agentStats, me])

  const exportAgentExcel = () =>
    exportXls(
      "mserve-agent-performance.xls",
      agentRows.map((a) => ({
        Agent: a.name,
        Brand: a.brand || "—",
        Leads: a.leads,
        Booked: a.booked,
        Lost: a.lost,
        Open: a.open,
        "Conversion %": Number(a.conversion.toFixed(1)),
        "Revenue (SAR)": a.revenue,
      })),
      "Agent Performance",
      {
        Agent: "Total",
        Brand: "All",
        Leads: agentRows.reduce((s, a) => s + a.leads, 0),
        Booked: agentRows.reduce((s, a) => s + a.booked, 0),
        Lost: agentRows.reduce((s, a) => s + a.lost, 0),
        Open: agentRows.reduce((s, a) => s + a.open, 0),
        "Conversion %": Number(kpis.conversion.toFixed(1)),
        "Revenue (SAR)": agentRows.reduce((s, a) => s + a.revenue, 0),
      },
    )

  const exportServiceExcel = () =>
    exportXls(
      "mserve-service-demand.xls",
      serviceRows.map((r) => ({
        Service: r.name,
        Leads: r.leads,
        Bookings: r.bookings,
        "Conversion %": Number(r.conversion.toFixed(1)),
        "Revenue (SAR)": r.revenue,
      })),
      "Service Demand",
      {
        Service: "Total",
        Leads: serviceRows.reduce((s, r) => s + r.leads, 0),
        Bookings: serviceRows.reduce((s, r) => s + r.bookings, 0),
        "Conversion %": Number(kpis.conversion.toFixed(1)),
        "Revenue (SAR)": serviceRows.reduce((s, r) => s + r.revenue, 0),
      },
    )

  const exportCompleteReport = () => {
    const dateRangeLabel =
      filters.preset === "custom" && (filters.from || filters.to)
        ? `${filters.from || "Start"} to ${filters.to || "Now"}`
        : filters.preset.replace(/_/g, " ").toUpperCase()

    const summaryRows = [
      { Metric: "Total Leads", Value: kpis.total },
      { Metric: "Confirmed Bookings", Value: kpis.booked },
      { Metric: "Overall Conversion Rate", Value: `${kpis.conversion.toFixed(1)}%` },
      { Metric: "Total Booked Revenue (SAR)", Value: kpis.revenue },
      { Metric: "Filter: Date Preset", Value: dateRangeLabel },
      { Metric: "Filter: Brand", Value: filters.brand === "all" ? "All Brands" : filters.brand },
      { Metric: "Filter: Service", Value: filters.serviceId === "all" ? "All Services" : serviceName(filters.serviceId) },
      { Metric: "Filter: Source", Value: filters.sourceId === "all" ? "All Sources" : sourceName(filters.sourceId) },
      { Metric: "Exported At", Value: new Date().toLocaleString("en-GB") },
    ]

    const monthlyData = monthlyRows.map((r) => ({
      Month: `${r.label} ${selectedYear}`,
      Leads: r.leads,
      Bookings: r.bookings,
      "Invalid leads": r.invalid,
      "Conversion %": Number(r.conversion.toFixed(1)),
      "Revenue (SAR)": r.revenue,
    }))

    const validMonthlyLeads = monthlyRows.reduce((s, r) => s + r.leads - r.invalid, 0)
    const monthlyFooter = {
      Month: `Total (${selectedYear})`,
      Leads: monthlyRows.reduce((s, r) => s + r.leads, 0),
      Bookings: monthlyRows.reduce((s, r) => s + r.bookings, 0),
      "Invalid leads": monthlyRows.reduce((s, r) => s + r.invalid, 0),
      "Conversion %": Number(
        validMonthlyLeads > 0
          ? Number(((monthlyRows.reduce((s, r) => s + r.bookings, 0) / validMonthlyLeads) * 100).toFixed(1))
          : 0,
      ),
      "Revenue (SAR)": monthlyRows.reduce((s, r) => s + r.revenue, 0),
    }

    const agentData = agentRows.map((a) => ({
      Agent: a.name,
      Brand: a.brand || "—",
      Leads: a.leads,
      Booked: a.booked,
      Lost: a.lost,
      Open: a.open,
      "Conversion %": Number(a.conversion.toFixed(1)),
      "Revenue (SAR)": a.revenue,
    }))

    const agentFooter = {
      Agent: "Total",
      Brand: "All",
      Leads: agentRows.reduce((s, a) => s + a.leads, 0),
      Booked: agentRows.reduce((s, a) => s + a.booked, 0),
      Lost: agentRows.reduce((s, a) => s + a.lost, 0),
      Open: agentRows.reduce((s, a) => s + a.open, 0),
      "Conversion %": Number(kpis.conversion.toFixed(1)),
      "Revenue (SAR)": agentRows.reduce((s, a) => s + a.revenue, 0),
    }

    const serviceData = serviceRows.map((r) => ({
      Service: r.name,
      Leads: r.leads,
      Bookings: r.bookings,
      "Conversion %": Number(r.conversion.toFixed(1)),
      "Revenue (SAR)": r.revenue,
    }))

    const serviceFooter = {
      Service: "Total",
      Leads: serviceRows.reduce((s, r) => s + r.leads, 0),
      Bookings: serviceRows.reduce((s, r) => s + r.bookings, 0),
      "Conversion %": Number(kpis.conversion.toFixed(1)),
      "Revenue (SAR)": serviceRows.reduce((s, r) => s + r.revenue, 0),
    }

    const leadsDetailData = leads.map((l) => {
      const agent = users.find((u) => u.id === l.assignedAgentId)
      return {
        "Lead Ref": l.ref,
        "Customer Name": l.customerName,
        "Phone": l.phone,
        "Service": serviceName(l.serviceId),
        "Source": sourceName(l.sourceId),
        "Status": statusName(l.status),
        "Assigned Agent": agent?.name ?? "Unassigned",
        "Brand": l.brand,
        "Location": l.location,
        "Zone": l.zone || "—",
        "Estimated Value (SAR)": l.estimatedValue,
        "Created Date": fmtDate(l.createdAt),
      }
    })

    exportMultiSheetXls("mserve-report-full.xls", [
      { name: "Executive Summary", rows: summaryRows },
      { name: "Monthly Results", rows: monthlyData, footerRow: monthlyFooter },
      ...(me.role !== "agent"
        ? [{ name: "Agent Performance", rows: agentData, footerRow: agentFooter }]
        : []),
      { name: "Service Demand", rows: serviceData, footerRow: serviceFooter },
      { name: "Detailed Leads", rows: leadsDetailData },
    ])
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        description={
          me.role === "agent"
            ? "Your own performance report for the selected period."
            : "Pre-built management reports — monthly results, agent performance and service demand."
        }
        actions={
          <Button variant="outline" onClick={exportCompleteReport}>
            <FileSpreadsheet className="size-4" /> Export Excel
          </Button>
        }
      />

      <FilterBar
        value={filters}
        onChange={setFilters}
        show={
          activeTab === "monthly"
            ? (me.role === "agent" ? ["service", "source"] : ["agent", "service", "source"])
            : (me.role === "agent" ? ["date", "service", "source"] : ["date", "agent", "service", "source"])
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryTile label="Leads" value={num(displayedKpis.total)} />
        <SummaryTile label="Bookings" value={num(displayedKpis.booked)} />
        <SummaryTile label="Conversion" value={pct(displayedKpis.conversion)} />
        <SummaryTile label="Booked revenue" value={sar(displayedKpis.revenue)} />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="monthly">Monthly results</TabsTrigger>
          {me.role !== "agent" && <TabsTrigger value="agents">Agent performance</TabsTrigger>}
          <TabsTrigger value="services">Service demand</TabsTrigger>
        </TabsList>

        <TabsContent value="monthly" className="mt-4 space-y-4">
          <ChartCard
            title="Monthly results"
            description={`Leads received, bookings confirmed, and revenue generated (Jan – Dec ${selectedYear})`}
            action={
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground font-medium">Year:</span>
                <SelectField
                  value={String(selectedYear)}
                  onValueChange={(val) => setSelectedYear(Number(val))}
                  options={availableYears.map((yr) => ({
                    value: String(yr),
                    label: String(yr),
                  }))}
                  size="sm"
                  className="w-24 h-8 text-xs font-semibold"
                />
              </div>
            }
          >
            <ResponsiveContainer width="100%" height={290}>
              <ComposedChart
                data={monthlyRows}
                margin={{ top: 12, right: 12, left: -10, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="label" {...AXIS} />
                <YAxis
                  yAxisId="left"
                  orientation="left"
                  allowDecimals={false}
                  {...AXIS}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tickFormatter={(v) => sar(Number(v), true)}
                  width={60}
                  {...AXIS}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.3 }}
                  content={
                    <ChartTooltip
                      labelFormatter={(lbl) => `${lbl} ${selectedYear}`}
                      formatter={(v, name) => (name === "Revenue" ? sar(v) : num(v))}
                    />
                  }
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  wrapperStyle={{ fontSize: 11, paddingBottom: 8 }}
                />
                <Bar
                  yAxisId="left"
                  isAnimationActive={false}
                  dataKey="leads"
                  name="Leads"
                  fill="var(--chart-1)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  yAxisId="left"
                  isAnimationActive={false}
                  dataKey="bookings"
                  name="Bookings"
                  fill="var(--chart-2)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Line
                  yAxisId="right"
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="#F59E0B"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#F59E0B" }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartCard>

          <ReportTable
            title={`Monthly results report (${selectedYear})`}
            action={
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground font-medium">Year:</span>
                <SelectField
                  value={String(selectedYear)}
                  onValueChange={(val) => setSelectedYear(Number(val))}
                  options={availableYears.map((yr) => ({
                    value: String(yr),
                    label: String(yr),
                  }))}
                  size="sm"
                  className="w-24 h-8 text-xs font-semibold"
                />
              </div>
            }
            head={["Month", "Leads", "Bookings", "Invalid", "Conversion", "Revenue"]}
            rows={monthlyRows.map((r) => [
              `${r.label} ${selectedYear}`,
              num(r.leads),
              num(r.bookings),
              num(r.invalid),
              pct(r.conversion, 1),
              sar(r.revenue),
            ])}
            footer={[
              "Total",
              num(monthlyRows.reduce((s, r) => s + r.leads, 0)),
              num(monthlyRows.reduce((s, r) => s + r.bookings, 0)),
              num(monthlyRows.reduce((s, r) => s + r.invalid, 0)),
              pct(
                monthlyRows.reduce((s, r) => s + r.leads - r.invalid, 0) > 0
                  ? (monthlyRows.reduce((s, r) => s + r.bookings, 0) /
                      monthlyRows.reduce((s, r) => s + r.leads - r.invalid, 0)) *
                      100
                  : 0,
                1,
              ),
              sar(monthlyRows.reduce((s, r) => s + r.revenue, 0)),
            ]}
          />
        </TabsContent>

        {me.role !== "agent" && (
          <TabsContent value="agents" className="mt-4 space-y-4">
            <ChartCard
              title="Agent performance overview"
              description="Conversion rate and booked revenue generated by agent"
            >
              <ResponsiveContainer width="100%" height={300}>
                <ComposedChart
                  data={agentRows.filter((a) => a.leads > 0)}
                  barGap={14}
                  barCategoryGap="25%"
                  margin={{ top: 24, right: 16, left: -10, bottom: 8 }}
                >
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="displayName"
                    interval={0}
                    height={46}
                    tick={({ x, y, payload }: any) => {
                      const agent = agentRows.find(
                        (a) => a.displayName === payload.value || a.name === payload.value,
                      )
                      return (
                        <g transform={`translate(${x},${y})`}>
                          <text
                            x={0}
                            y={0}
                            dy={12}
                            textAnchor="middle"
                            className="text-xs font-semibold fill-foreground"
                          >
                            {payload.value}
                          </text>
                          {agent && (
                            <text
                              x={0}
                              y={0}
                              dy={27}
                              textAnchor="middle"
                              className="text-[10px] font-medium fill-muted-foreground"
                            >
                              {`${agent.booked} / ${agent.leads} booked`}
                            </text>
                          )}
                        </g>
                      )
                    }}
                    {...AXIS}
                  />
                  <YAxis
                    yAxisId="left"
                    orientation="left"
                    domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.25)]}
                    tickFormatter={(v) => `${v}%`}
                    {...AXIS}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.25)]}
                    tickFormatter={(v) => sar(Number(v), true)}
                    width={55}
                    {...AXIS}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.3 }}
                    content={
                      <ChartTooltip
                        labelFormatter={(lbl) => {
                          const matched = agentRows.find((a) => a.displayName === lbl || a.name === lbl)
                          return matched ? matched.name : String(lbl)
                        }}
                        formatter={(v, name) => {
                          if (name === "Conversion") return pct(Number(v), 1)
                          if (name === "Revenue") return sar(Number(v))
                          return num(Number(v))
                        }}
                      />
                    }
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ fontSize: 11, paddingBottom: 8 }}
                  />
                  <Bar
                    yAxisId="left"
                    isAnimationActive={false}
                    dataKey="conversion"
                    name="Conversion"
                    fill="var(--chart-1)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  >
                    <LabelList
                      dataKey="conversion"
                      position="insideTop"
                      formatter={(v: any) => `${Number(v).toFixed(1)}%`}
                      fontSize={11}
                      fontWeight={600}
                      fill="#FFFFFF"
                      offset={8}
                    />
                  </Bar>
                  <Bar
                    yAxisId="right"
                    isAnimationActive={false}
                    dataKey="revenue"
                    name="Revenue"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  >
                    <LabelList
                      dataKey="revenue"
                      position="top"
                      formatter={(v: any) => sar(Number(v), true)}
                      fontSize={11}
                      fontWeight={600}
                      fill="var(--foreground)"
                      offset={6}
                    />
                  </Bar>
                </ComposedChart>
              </ResponsiveContainer>
            </ChartCard>

            <ReportTable
              title="Agent performance report"
              onExport={exportAgentExcel}
              head={["Agent", "Leads", "Booked", "Lost", "Conversion", "Revenue"]}
              rows={agentRows.map((a) => [
                a.name,
                num(a.leads),
                num(a.booked),
                num(a.lost),
                pct(a.conversion, 1),
                sar(a.revenue),
              ])}
            />
          </TabsContent>
        )}

        <TabsContent value="services" className="mt-4 space-y-4">
          <ChartCard
            title="Service demand overview"
            description="Leads received vs. confirmed bookings by service category"
          >
            <ResponsiveContainer width="100%" height={300}>
              <BarChart
                data={serviceRows}
                barGap={14}
                barCategoryGap="25%"
                margin={{ top: 24, right: 16, left: -10, bottom: 8 }}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  height={46}
                  tick={({ x, y, payload }: any) => {
                    const s = serviceRows.find((item) => item.name === payload.value)
                    return (
                      <g transform={`translate(${x},${y})`}>
                        <text
                          x={0}
                          y={0}
                          dy={12}
                          textAnchor="middle"
                          className="text-xs font-semibold fill-foreground"
                        >
                          {payload.value}
                        </text>
                        {s && (
                          <text
                            x={0}
                            y={0}
                            dy={27}
                            textAnchor="middle"
                            className="text-[10px] font-medium fill-muted-foreground"
                          >
                            {`${pct(s.conversion, 1)} conv · ${sar(s.revenue, true)}`}
                          </text>
                        )}
                      </g>
                    )
                  }}
                  {...AXIS}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.25)]}
                  {...AXIS}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.3 }}
                  content={
                    <ChartTooltip
                      labelFormatter={(lbl) => String(lbl)}
                      formatter={(v) => num(Number(v))}
                    />
                  }
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  wrapperStyle={{ fontSize: 11, paddingBottom: 8 }}
                />
                <Bar
                  isAnimationActive={false}
                  dataKey="leads"
                  name="Leads"
                  fill="#2563EB"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                >
                  <LabelList
                    dataKey="leads"
                    position="top"
                    formatter={(v: any) => num(Number(v))}
                    fontSize={11}
                    fontWeight={600}
                    fill="var(--foreground)"
                    offset={6}
                  />
                </Bar>
                <Bar
                  isAnimationActive={false}
                  dataKey="bookings"
                  name="Bookings"
                  fill="#F97316"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                >
                  <LabelList
                    dataKey="bookings"
                    position="top"
                    formatter={(v: any) => num(Number(v))}
                    fontSize={11}
                    fontWeight={600}
                    fill="var(--foreground)"
                    offset={6}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ReportTable
            title="Service demand report"
            onExport={exportServiceExcel}
            head={["Service", "Leads", "Bookings", "Conversion", "Revenue"]}
            rows={serviceRows.map((r) => [
              r.name,
              num(r.leads),
              num(r.bookings),
              pct(r.conversion, 1),
              sar(r.revenue),
            ])}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <Card className="gap-1 p-4">
      <span className="text-muted-foreground text-xs tracking-wide uppercase">{label}</span>
      <span className="text-xl font-semibold tabular-nums">{value}</span>
    </Card>
  )
}

function ReportTable({
  title,
  head,
  rows,
  footer,
  action,
  onExport,
}: {
  title: string
  head: string[]
  rows: string[][]
  footer?: string[]
  action?: React.ReactNode
  onExport?: () => void
}) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        <div className="flex items-center gap-2">
          {action}
          {onExport && (
            <Button variant="outline" size="sm" onClick={onExport}>
              <FileSpreadsheet className="size-4" /> Export Excel
            </Button>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {head.map((h, i) => (
                <TableHead key={h} className={i === 0 ? "" : "text-right"}>
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, ri) => (
              <TableRow key={ri}>
                {r.map((c, ci) => (
                  <TableCell
                    key={ci}
                    className={ci === 0 ? "font-medium" : "text-right tabular-nums"}
                  >
                    {c}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
          {footer && (
            <TableFooter>
              <TableRow>
                {footer.map((c, ci) => (
                  <TableCell
                    key={ci}
                    className={ci === 0 ? "font-semibold" : "text-right font-semibold tabular-nums"}
                  >
                    {c}
                  </TableCell>
                ))}
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>
    </Card>
  )
}
