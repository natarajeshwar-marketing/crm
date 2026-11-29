import { useEffect, useMemo, useState } from "react"
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import {
  Coins,
  Edit3,
  Plus,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/common/page-header"
import { KpiCard } from "@/components/common/kpi-card"
import { AXIS, CHART_COLORS, ChartCard, ChartTooltip } from "@/components/charts/chart-kit"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { DatePickerInput } from "@/components/common/date-picker-input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SelectField } from "@/components/common/select-field"
import { DateRangeSelector } from "@/components/common/date-range-selector"
import { useChannelOptions } from "@/data/options"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useApp, useCurrentUser } from "@/data/store"
import {
  computeBookedRevenue,
  defaultFilters,
  presetLabels,
  useRoi,
  type Filters,
} from "@/data/selectors"
import { fmtDate, formatDateYmd, num, sar } from "@/lib/format"
import type { Lead, MarketingSpend } from "@/data/types"
import { CampaignDetailDialog } from "@/components/marketing/campaign-detail-dialog"

const formatMonthTick = (m: string) => {
  const [, mo] = m.split("-").map(Number)
  return new Date(2000, mo - 1, 1).toLocaleDateString("en-GB", { month: "short" })
}

const formatMonthTooltip = (m: string) => {
  const [y, mo] = m.split("-").map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
}

export default function MarketingPage() {
  const me = useCurrentUser()
  const isSuperAdmin = me.role === "super_admin"

  const spend = useApp((s) => s.marketingSpend)
  const leads = useApp((s) => s.leads)
  const bookings = useApp((s) => s.bookings)
  const upsertSpend = useApp((s) => s.upsertSpend)

  const [filters, setFilters] = useState<Filters>({
    ...defaultFilters,
    preset: "30d",
  })
  const [formOpen, setFormOpen] = useState(false)
  const [selectedCampaign, setSelectedCampaign] = useState<string | null>(null)

  // Dynamic Year computation from entered dates across spend, leads, bookings, filters
  const [revenueYear, setRevenueYear] = useState<number>(() => new Date().getFullYear())
  const [cplYear, setCplYear] = useState<number>(() => new Date().getFullYear())

  const availableYears = useMemo(() => {
    const set = new Set<number>()
    set.add(new Date().getFullYear())
    if (revenueYear) set.add(revenueYear)
    if (cplYear) set.add(cplYear)

    const checkAndAdd = (dateStr?: string | null) => {
      if (!dateStr) return
      const y = parseInt(dateStr.slice(0, 4), 10)
      if (!isNaN(y) && y >= 2000 && y <= 2100) {
        set.add(y)
      }
    }

    checkAndAdd(filters.from)
    checkAndAdd(filters.to)
    spend.forEach((s) => {
      checkAndAdd(s.startDate)
      checkAndAdd(s.endDate)
      checkAndAdd(s.month)
    })
    leads.forEach((l) => checkAndAdd(l.createdAt))
    bookings.forEach((b) => {
      checkAndAdd(b.createdAt)
      checkAndAdd(b.serviceDate)
    })

    return Array.from(set).sort((a, b) => b - a)
  }, [spend, leads, bookings, filters.from, filters.to, revenueYear, cplYear])

  const activeRevenueYear = availableYears.includes(revenueYear) ? revenueYear : availableYears[0]
  const activeCplYear = availableYears.includes(cplYear) ? cplYear : availableYears[0]

  // Monthly dataset builder for a given year (Jan to Dec, 12 months)
  const buildYearlyChartData = (year: number) => {
    const isMarketingLead = (l: Lead) => l.leadType === "marketing"

    return Array.from({ length: 12 }, (_, i) => {
      const mm = String(i + 1).padStart(2, "0")
      const k = `${year}-${mm}`

      // Sum spend records active during this month
      const monthSpend = spend
        .filter((x) => {
          if (x.month === k) return true
          if (x.startDate) {
            const sm = x.startDate.slice(0, 7)
            const em = (x.endDate || x.startDate).slice(0, 7)
            return sm <= k && em >= k
          }
          return false
        })
        .reduce((acc, x) => acc + x.amountSar, 0)

      // Leads generated for marketing in this month
      const monthLeads = leads.filter(
        (l) => l.createdAt.slice(0, 7) === k && isMarketingLead(l)
      )
      const leadIds = new Set(monthLeads.map((l) => l.id))
      const monthBookings = bookings.filter(
        (b) => leadIds.has(b.leadId) && b.status !== "cancelled"
      )
      const rev = computeBookedRevenue(monthLeads, monthBookings)

      return {
        month: k,
        spend: monthSpend,
        leads: monthLeads.length,
        revenue: rev,
        cpl: monthLeads.length ? monthSpend / monthLeads.length : 0,
      }
    })
  }

  const revenueChartData = useMemo(
    () => buildYearlyChartData(activeRevenueYear),
    [spend, leads, bookings, activeRevenueYear]
  )

  const cplChartData = useMemo(
    () => buildYearlyChartData(activeCplYear),
    [spend, leads, bookings, activeCplYear]
  )

  const roi = useRoi(filters)

  const bestRoi = roi.rows[0]
  const activePeriodLabel =
    filters.preset === "custom" && filters.from && filters.to
      ? `${fmtDate(filters.from)} - ${fmtDate(filters.to)}`
      : presetLabels[filters.preset] || "Active period"

  return (
    <div className="space-y-5">
      <PageHeader
        title="Marketing & ROI"
        description="Track ad spend across date ranges, tied directly to the leads, bookings, and revenue produced."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangeSelector
              value={filters}
              onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
            />
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="size-4" /> Add spend
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Spend"
          value={sar(roi.totals.spend, true)}
          sub={activePeriodLabel}
          icon={Wallet}
          tone="primary"
        />
        <KpiCard
          label="Leads Generated"
          value={num(roi.totals.leads)}
          sub={`${num(roi.totals.bookings)} booked`}
          icon={Target}
          tone="accent"
        />
        <KpiCard
          label="Cost per Lead"
          value={sar(roi.totals.cpl)}
          sub="spend ÷ leads"
          icon={Coins}
        />
        <KpiCard
          label="Return on Spend"
          value={`${roi.totals.roi.toFixed(2)}×`}
          sub={`${sar(roi.totals.revenue, true)} booked revenue`}
          icon={TrendingUp}
          tone="success"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          title="Spend vs. booked revenue"
          description="Monthly marketing investment against the revenue it produced"
          className="lg:col-span-2"
          action={
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground text-xs font-medium">Year:</span>
              <SelectField
                value={String(activeRevenueYear)}
                onValueChange={(v) => setRevenueYear(Number(v))}
                options={availableYears.map((y) => ({ value: String(y), label: String(y) }))}
                className="w-[96px] h-8 text-xs font-medium"
                aria-label="Select Year for Spend vs Revenue"
              />
            </div>
          }
        >
          <ResponsiveContainer width="100%" height={270}>
            <ComposedChart data={revenueChartData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="month" tickFormatter={formatMonthTick} {...AXIS} />
              <YAxis yAxisId="l" tickFormatter={(v) => sar(Number(v), true)} width={64} {...AXIS} />
              <YAxis yAxisId="r" orientation="right" width={40} {...AXIS} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                content={
                  <ChartTooltip
                    labelFormatter={formatMonthTooltip}
                    formatter={(v, name) => (name === "Leads" ? num(v) : sar(v))}
                  />
                }
              />
              <Bar
                isAnimationActive={false}
                yAxisId="l"
                dataKey="revenue"
                name="Booked revenue"
                fill="var(--chart-1)"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
              />
              <Bar
                isAnimationActive={false}
                yAxisId="l"
                dataKey="spend"
                name="Spend"
                fill="var(--chart-2)"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
              />
              <Line
                isAnimationActive={false}
                yAxisId="r"
                type="monotone"
                dataKey="leads"
                name="Leads"
                stroke="var(--chart-3)"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Cost per lead"
          description="Lower is better"
          action={
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground text-xs font-medium">Year:</span>
              <SelectField
                value={String(activeCplYear)}
                onValueChange={(v) => setCplYear(Number(v))}
                options={availableYears.map((y) => ({ value: String(y), label: String(y) }))}
                className="w-[96px] h-8 text-xs font-medium"
                aria-label="Select Year for Cost per Lead"
              />
            </div>
          }
        >
          <ResponsiveContainer width="100%" height={270}>
            <ComposedChart data={cplChartData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="month" tickFormatter={formatMonthTick} {...AXIS} />
              <YAxis tickFormatter={(v) => sar(Number(v), true)} width={56} {...AXIS} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                content={<ChartTooltip labelFormatter={formatMonthTooltip} formatter={(v) => sar(v)} />}
              />
              <Bar
                isAnimationActive={false}
                dataKey="cpl"
                name="Cost per lead"
                radius={[4, 4, 0, 0]}
                maxBarSize={38}
              >
                {cplChartData.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">Campaign performance</h2>
              {isSuperAdmin && (
                <Badge variant="outline" className="text-[10px] font-normal text-muted-foreground">
                  Super Admin: Click campaign to edit / delete
                </Badge>
              )}
            </div>
            <p className="text-muted-foreground text-xs">
              Attributed by the lead source and active dates of each campaign.
            </p>
          </div>
          {bestRoi && bestRoi.roi > 0 && (
            <Badge variant="secondary" className="hidden sm:inline-flex">
              Best ROI: {bestRoi.campaign} ({bestRoi.roi.toFixed(2)}×)
            </Badge>
          )}
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="min-w-[200px]">Campaign</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead className="text-right">Spend</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Bookings</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">Cost / lead</TableHead>
                <TableHead className="text-right">ROI</TableHead>
                {isSuperAdmin && <TableHead className="w-16 text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {roi.rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={isSuperAdmin ? 9 : 8}
                    className="text-muted-foreground py-8 text-center text-sm"
                  >
                    No marketing campaigns or spend entries recorded for this period. Click "Add spend" to create one.
                  </TableCell>
                </TableRow>
              ) : (
                roi.rows.map((r) => (
                  <TableRow key={r.key}>
                    <TableCell className="font-medium">
                      {isSuperAdmin ? (
                        <button
                          type="button"
                          onClick={() => setSelectedCampaign(r.campaign)}
                          className="font-semibold text-primary hover:underline hover:text-primary/80 inline-flex items-center gap-1.5 text-left transition-colors group cursor-pointer"
                          title="Click to view details, edit or delete campaign"
                        >
                          <span>{r.campaign}</span>
                          <Edit3 className="size-3 opacity-60 group-hover:opacity-100 transition-opacity text-primary shrink-0" />
                        </button>
                      ) : (
                        r.campaign
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">{r.channel}</TableCell>
                    <TableCell className="text-right tabular-nums">{sar(r.spend)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(r.leads)}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(r.bookings)}</TableCell>
                    <TableCell className="text-right tabular-nums">{sar(r.revenue)}</TableCell>
                    <TableCell className="text-right tabular-nums">{sar(r.cpl)}</TableCell>
                    <TableCell className="text-right">
                      <span
                        className={
                          r.roi >= 3
                            ? "text-success font-semibold tabular-nums"
                            : r.roi >= 1
                              ? "font-medium tabular-nums"
                              : "text-destructive font-medium tabular-nums"
                        }
                      >
                        {r.roi.toFixed(2)}×
                      </span>
                    </TableCell>
                    {isSuperAdmin && (
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                          onClick={() => setSelectedCampaign(r.campaign)}
                        >
                          <Edit3 className="size-3 mr-1" /> Edit
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <CampaignDetailDialog
        open={Boolean(selectedCampaign)}
        onOpenChange={(v) => !v && setSelectedCampaign(null)}
        campaignName={selectedCampaign}
        onCampaignUpdated={(newName) => setSelectedCampaign(newName)}
        onCampaignDeleted={() => setSelectedCampaign(null)}
      />

      <SpendDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        entry={null}
        allSpend={spend}
        onSave={(v) => {
          upsertSpend(v)
          toast.success("Spend entry added")
          const entryYear = parseInt((v.startDate || v.month || "").slice(0, 4), 10)
          if (!isNaN(entryYear) && entryYear >= 2000 && entryYear <= 2100) {
            setRevenueYear(entryYear)
            setCplYear(entryYear)
          }
        }}
      />
    </div>
  )
}

export function SpendDialog({
  open,
  onOpenChange,
  entry,
  allSpend,
  onSave,
  defaultCampaign,
  defaultChannel: initialDefaultChannel,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  entry: MarketingSpend | null
  allSpend: MarketingSpend[]
  onSave: (v: Omit<MarketingSpend, "id"> & { id?: string }) => void
  defaultCampaign?: string
  defaultChannel?: string
}) {
  const todayStr = formatDateYmd(new Date())
  const channelOptions = useChannelOptions()
  const defaultChannel = initialDefaultChannel ?? channelOptions[0]?.value ?? "Instagram Ads"

  const effectiveChannelOptions = useMemo(() => {
    if (entry?.channel && !channelOptions.some((o) => o.value === entry.channel)) {
      return [{ value: entry.channel, label: entry.channel }, ...channelOptions]
    }
    return channelOptions
  }, [channelOptions, entry])

  // Extract existing running campaigns from historical spend records
  const runningCampaigns = useMemo(() => {
    const map = new Map<string, { campaign: string; channel: string }>()
    for (const s of allSpend) {
      if (s.campaign && !map.has(s.campaign)) {
        map.set(s.campaign, {
          campaign: s.campaign,
          channel: s.channel,
        })
      }
    }
    return Array.from(map.values())
  }, [allSpend])

  const [isNewCampaign, setIsNewCampaign] = useState(false)
  const [form, setForm] = useState({
    campaign: "",
    channel: defaultChannel,
    startDate: todayStr,
    endDate: todayStr,
    amountSar: 1000,
    notes: "",
  })

  useEffect(() => {
    if (!open) return

    if (entry) {
      // Editing an existing entry
      const sDate = entry.startDate || (entry.month ? `${entry.month}-01` : todayStr)
      const eDate = entry.endDate || sDate
      setForm({
        campaign: entry.campaign,
        channel: entry.channel,
        startDate: sDate,
        endDate: eDate,
        amountSar: entry.amountSar,
        notes: entry.notes || "",
      })
      const isKnown = runningCampaigns.some((c) => c.campaign === entry.campaign)
      setIsNewCampaign(!isKnown)
    } else {
      // Creating a new spend record
      if (defaultCampaign) {
        setIsNewCampaign(false)
        setForm({
          campaign: defaultCampaign,
          channel: initialDefaultChannel || defaultChannel,
          startDate: todayStr,
          endDate: todayStr,
          amountSar: 1000,
          notes: "",
        })
      } else if (runningCampaigns.length > 0) {
        const defaultCamp = runningCampaigns[0]
        setIsNewCampaign(false)
        setForm({
          campaign: defaultCamp.campaign,
          channel: defaultCamp.channel,
          startDate: todayStr,
          endDate: todayStr,
          amountSar: 1000,
          notes: "",
        })
      } else {
        // No existing campaigns in system yet
        setIsNewCampaign(true)
        setForm({
          campaign: "",
          channel: defaultChannel,
          startDate: todayStr,
          endDate: todayStr,
          amountSar: 1000,
          notes: "",
        })
      }
    }
  }, [open, entry, runningCampaigns, todayStr, defaultChannel, defaultCampaign, initialDefaultChannel])

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  // When user selects an existing running campaign
  const handleSelectCampaign = (selectedCampaignName: string) => {
    if (selectedCampaignName === "__new__") {
      setIsNewCampaign(true)
      set("campaign", "")
      return
    }
    const found = runningCampaigns.find((c) => c.campaign === selectedCampaignName)
    if (found) {
      setIsNewCampaign(false)
      setForm((f) => ({
        ...f,
        campaign: found.campaign,
        channel: found.channel,
      }))
    }
  }

  // Handle start date change with auto-syncing end date
  const handleStartDateChange = (newStart: string) => {
    setForm((f) => ({
      ...f,
      startDate: newStart,
      // If end date is empty or prior to start date, update end date to match start date
      endDate: !f.endDate || f.endDate < newStart ? newStart : f.endDate,
    }))
  }

  const campaignSelectOptions = useMemo(() => {
    const list = runningCampaigns.map((c) => ({
      value: c.campaign,
      label: `${c.campaign} (${c.channel})`,
    }))
    list.push({ value: "__new__", label: "+ Add new campaign..." })
    return list
  }, [runningCampaigns])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{entry ? "Edit spend entry" : "Add marketing spend"}</DialogTitle>
          <DialogDescription>
            Record ad spend pulled from social media. Select a running campaign or enter a new one.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Campaign Selection: Running Campaign vs New Campaign */}
          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="campaign">Campaign</Label>
              {runningCampaigns.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (isNewCampaign) {
                      setIsNewCampaign(false)
                      const first = runningCampaigns[0]
                      setForm((f) => ({
                        ...f,
                        campaign: first.campaign,
                        channel: first.channel,
                      }))
                    } else {
                      setIsNewCampaign(true)
                      set("campaign", "")
                    }
                  }}
                  className="text-primary hover:underline text-xs font-medium cursor-pointer"
                >
                  {isNewCampaign ? "← Select running campaign" : "+ Enter new campaign"}
                </button>
              )}
            </div>

            {!isNewCampaign && runningCampaigns.length > 0 ? (
              <SelectField
                value={form.campaign}
                onValueChange={handleSelectCampaign}
                options={campaignSelectOptions}
                className="w-full"
                aria-label="Running campaigns"
              />
            ) : (
              <div className="space-y-1">
                <Input
                  id="campaign"
                  value={form.campaign}
                  onChange={(e) => set("campaign", e.target.value)}
                  placeholder="e.g. Maid Service Jeddah — Instagram Ads"
                  autoFocus={isNewCampaign}
                />
                {runningCampaigns.length > 0 && (
                  <p className="text-muted-foreground text-xs">
                    Creating a new campaign name will save it for future spend entries.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* From Date & To Date side-by-side using the same DatePickerInput */}
          <div className="space-y-1.5">
            <Label htmlFor="startDate">From Date</Label>
            <DatePickerInput
              id="startDate"
              value={form.startDate}
              onChange={handleStartDateChange}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="endDate">To Date</Label>
            <DatePickerInput
              id="endDate"
              value={form.endDate}
              onChange={(v) => set("endDate", v)}
            />
          </div>

          {/* Channel and Amount */}
          <div className="space-y-1.5">
            <Label>Ad Channel</Label>
            <SelectField
              value={form.channel}
              onValueChange={(v) => set("channel", v)}
              options={effectiveChannelOptions}
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="amount">Amount (SAR)</Label>
            <Input
              id="amount"
              type="number"
              min="0"
              step="any"
              value={form.amountSar}
              onChange={(e) => set("amountSar", Number(e.target.value))}
            />
          </div>

          {/* Notes / Reference (Optional) */}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="notes">Notes / Ad Account Reference (optional)</Label>
            <Input
              id="notes"
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="e.g. Meta Ads invoice #10482 or week 46 promo"
            />
          </div>
        </div>

        <DialogFooter className="mt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!form.campaign.trim() || !form.startDate || !form.endDate || form.amountSar <= 0}
            onClick={() => {
              const month = form.startDate.slice(0, 7)
              onSave({
                ...form,
                sourceId: "",
                brand: "MServe",
                month,
                id: entry?.id,
              })
              onOpenChange(false)
            }}
          >
            {entry ? "Save changes" : "Add spend"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
