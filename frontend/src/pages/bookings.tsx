import { useMemo, useState } from "react"
import {
  CalendarCheck,
  CalendarDays,
  Download,
  ExternalLink,
  LayoutList,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/common/page-header"
import { KpiCard } from "@/components/common/kpi-card"
import { EmptyState } from "@/components/common/empty-state"
import { BookingStatusBadge } from "@/components/common/status-badge"
import { AgentCell } from "@/components/common/agent-avatar"
import { BookingFormDialog } from "@/components/bookings/booking-form-dialog"
import { LeadDetailSheet } from "@/components/leads/lead-detail-sheet"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SelectField } from "@/components/common/select-field"
import { useServiceOptions } from "@/data/options"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useApp, useCurrentUser } from "@/data/store"
import { useVisibleBookings } from "@/data/selectors"
import { serviceName as fallbackServiceName } from "@/data/taxonomy"
import { generateRecurringVisits } from "@/lib/recurring"
import { fmtDate, fmtTimeSlot, num, sar } from "@/lib/format"
import { exportCsv } from "@/lib/export"
import type { Booking } from "@/data/types"

const TABS: Array<{ key: string; label: string }> = [
  { key: "all", label: "All" },
  { key: "scheduled", label: "Scheduled" },
  { key: "rescheduled", label: "Rescheduled" },
  { key: "cancelled", label: "Cancelled" },
]

interface CalendarVisitItem {
  booking: Booking
  visitDate: string
  visitIndex: number
  totalVisits: number
  isRecurring: boolean
}

export default function BookingsPage() {
  const me = useCurrentUser()
  const readOnly = me.role === "marketing"
  const bookings = useVisibleBookings()
  const services = useApp((s) => s.services)
  const serviceOptions = useServiceOptions("All services")
  const users = useApp((s) => s.users)
  const setBookingStatus = useApp((s) => s.setBookingStatus)
  const deleteBooking = useApp((s) => s.deleteBooking)

  const [tab, setTab] = useState("all")
  const [q, setQ] = useState("")
  const [service, setService] = useState("all")
  const [view, setView] = useState<"list" | "calendar">("list")
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<Booking | null>(null)
  const [deleting, setDeleting] = useState<Booking | null>(null)
  const [openLeadId, setOpenLeadId] = useState<string | null>(null)

  const getServiceName = (id: string) =>
    services.find((s) => s.id === id)?.name ?? fallbackServiceName(id)

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return bookings
      .filter((b) => (tab === "all" ? true : b.status === tab))
      .filter((b) => (service === "all" ? true : b.serviceId === service))
      .filter(
        (b) =>
          !needle ||
          b.customerName.toLowerCase().includes(needle) ||
          b.phone.toLowerCase().includes(needle) ||
          b.ref.toLowerCase().includes(needle) ||
          b.location.toLowerCase().includes(needle) ||
          (b.frequency && b.frequency.toLowerCase().includes(needle)),
      )
      .sort((a, b) => b.serviceDate.localeCompare(a.serviceDate))
  }, [bookings, tab, q, service])

  const stats = useMemo(() => {
    const live = bookings.filter((b) => b.status !== "cancelled")
    const recurringCount = live.filter(
      (b) => b.bookingType === "weekly" || b.bookingType === "monthly",
    ).length
    return {
      total: bookings.length,
      revenue: live.reduce((s, b) => s + b.amountSar, 0),
      scheduled: bookings.filter((b) => b.status === "scheduled").length,
      rescheduled: bookings.filter((b) => b.status === "rescheduled").length,
      cancelled: bookings.filter((b) => b.status === "cancelled").length,
      recurring: recurringCount,
    }
  }, [bookings])

  const grouped = useMemo(() => {
    const calendarItems = [...filtered].filter((b) =>
      tab === "all" ? b.status !== "cancelled" : true,
    )

    const map = new Map<string, CalendarVisitItem[]>()

    calendarItems.forEach((b) => {
      if (
        (b.bookingType === "weekly" || b.bookingType === "monthly") &&
        b.daysOfWeek &&
        b.daysOfWeek.length > 0
      ) {
        const visits = generateRecurringVisits({
          startDate: b.serviceDate,
          bookingType: b.bookingType,
          daysOfWeek: b.daysOfWeek,
          endDate: b.endDate,
        })
        visits.forEach((v) => {
          const list = map.get(v.date) ?? []
          list.push({
            booking: b,
            visitDate: v.date,
            visitIndex: v.visitIndex,
            totalVisits: v.totalVisits,
            isRecurring: true,
          })
          map.set(v.date, list)
        })
      } else {
        const k = b.serviceDate.slice(0, 10)
        const list = map.get(k) ?? []
        list.push({
          booking: b,
          visitDate: k,
          visitIndex: 1,
          totalVisits: 1,
          isRecurring: false,
        })
        map.set(k, list)
      }
    })

    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [filtered, tab])

  const doExport = () =>
    exportCsv(
      `mserve-bookings-${new Date().toISOString().slice(0, 10)}.csv`,
      filtered.map((b) => ({
        "Booking ID": b.ref,
        Customer: b.customerName,
        Phone: b.phone,
        Service: getServiceName(b.serviceId),
        Type: b.bookingType || "one_off",
        Frequency: b.frequency || "One-time visit",
        "Total Visits": b.totalVisits || 1,
        "Start Date": fmtDate(b.serviceDate),
        "End Date": b.endDate ? fmtDate(b.endDate) : "—",
        "Time Slot": fmtTimeSlot(b.timeSlot),
        "Property Type": b.propertyType,
        Location: b.location,
        "Amount (SAR)": b.amountSar,
        Status: b.status,
        Agent: users.find((u) => u.id === b.agentId)?.name ?? "—",
      })),
    )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings"
        description="Confirmed bookings and recurring service packages tracked through to completion."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={doExport}>
              <Download className="size-4" /> Export
            </Button>
            <Button
              variant={view === "calendar" ? "secondary" : "outline"}
              onClick={() => setView(view === "list" ? "calendar" : "list")}
            >
              {view === "list" ? (
                <>
                  <CalendarDays className="size-4" /> Calendar view
                </>
              ) : (
                <>
                  <LayoutList className="size-4" /> List view
                </>
              )}
            </Button>
            {!readOnly && (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" /> New booking
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Bookings"
          value={num(stats.total)}
          sub={stats.recurring > 0 ? `${stats.recurring} recurring packages` : "All time"}
          icon={CalendarCheck}
          tone="primary"
        />
        <KpiCard
          label="Booked Amount"
          value={sar(stats.revenue, true)}
          sub="excludes cancelled"
          icon={Wallet}
          tone="accent"
        />
        <KpiCard
          label="Scheduled"
          value={num(stats.scheduled)}
          sub="confirmed appointments"
          icon={CalendarDays}
          tone="primary"
        />
        <KpiCard
          label="Rescheduled"
          value={num(stats.rescheduled)}
          sub="updated schedule"
          icon={RotateCcw}
          tone="accent"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            {TABS.map((t) => (
              <TabsTrigger key={t.key} value={t.key}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative min-w-[200px] flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search customer, phone, package, booking ID or location…"
            className="pl-8"
          />
        </div>
        <SelectField
          value={service}
          onValueChange={setService}
          options={serviceOptions}
          className="w-[160px]"
          aria-label="Service"
        />
      </div>

      {view === "calendar" ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {grouped.map(([date, items]) => (
            <Card key={date} className="gap-2">
              <CardHeader className="pb-0">
                <CardTitle className="text-sm font-semibold">{fmtDate(date)}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {items.map((item) => {
                  const b = item.booking
                  return (
                    <button
                      key={`${b.id}-${item.visitDate}-${item.visitIndex}`}
                      onClick={() => (readOnly ? setOpenLeadId(b.leadId) : setEditing(b))}
                      className="hover:border-primary/40 w-full rounded-lg border px-3 py-2 text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{b.customerName}</span>
                        <span className="text-muted-foreground shrink-0 text-xs">{fmtTimeSlot(b.timeSlot)}</span>
                      </div>
                      <div className="text-muted-foreground mt-1 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate">
                          {getServiceName(b.serviceId)} · {b.propertyType}
                        </span>
                        <span className="shrink-0 font-medium tabular-nums">{sar(b.amountSar)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-muted-foreground font-mono text-[11px]">{b.ref}</span>
                          {item.isRecurring && (
                            <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px] font-normal">
                              <RefreshCw className="size-2.5" /> Visit {item.visitIndex}/{item.totalVisits}
                            </Badge>
                          )}
                        </div>
                        <BookingStatusBadge status={b.status} />
                      </div>
                    </button>
                  )
                })}
              </CardContent>
            </Card>
          ))}
          {grouped.length === 0 && (
            <Card className="md:col-span-2 xl:col-span-3">
              <EmptyState
                icon={CalendarDays}
                title="No bookings match this view"
                description="Scheduled visits and recurring appointments will appear here grouped by service date."
              />
            </Card>
          )}
        </div>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Booking</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead>Schedule / Contract</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead className="min-w-[140px]">Agent</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((b) => (
                  <TableRow
                    key={b.id}
                    className="cursor-pointer"
                    onClick={() => (readOnly ? setOpenLeadId(b.leadId) : setEditing(b))}
                  >
                    <TableCell className="font-mono text-xs">
                      <div>{b.ref}</div>
                      {b.bookingType && b.bookingType !== "one_off" && (
                        <Badge variant="outline" className="mt-1 text-[10px] font-normal capitalize">
                          {b.bookingType}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{b.customerName}</div>
                      <div className="text-muted-foreground text-xs">
                        {b.phone} · {b.location}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{getServiceName(b.serviceId)}</TableCell>
                    <TableCell className="text-sm">
                      <div className="font-medium">{fmtDate(b.serviceDate)}</div>
                      <div className="text-muted-foreground text-xs">
                        {b.bookingType && b.bookingType !== "one_off"
                          ? b.frequency || `${b.daysOfWeek?.join(", ")} · ${b.totalVisits ?? 1} visits`
                          : fmtTimeSlot(b.timeSlot)}
                      </div>
                      {b.endDate && b.bookingType !== "one_off" && (
                        <div className="text-muted-foreground text-[11px]">
                          Ends {fmtDate(b.endDate)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {b.propertyType}
                    </TableCell>
                    <TableCell>
                      <AgentCell agentId={b.agentId} />
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      <div>{sar(b.amountSar)}</div>
                      {b.bookingType && b.bookingType !== "one_off" && (b.totalVisits ?? 1) > 1 && (
                        <div className="text-muted-foreground text-[10px]">
                          ≈ {sar(Math.round(b.amountSar / (b.totalVisits ?? 1)))}/visit
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <BookingStatusBadge status={b.status} />
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="icon" className="size-7" />}
                        >
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem onClick={() => setOpenLeadId(b.leadId)}>
                            <ExternalLink className="size-3.5" /> View lead details
                          </DropdownMenuItem>
                          {!readOnly && (
                            <>
                              <DropdownMenuItem onClick={() => setEditing(b)}>
                                <Pencil className="size-3.5" /> Edit details
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setEditing({ ...b, status: "rescheduled" })}
                              >
                                <RotateCcw className="size-3.5" /> Reschedule…
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              {b.status !== "scheduled" && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    setBookingStatus(b.id, "scheduled")
                                    toast.success(`${b.ref} marked scheduled`)
                                  }}
                                >
                                  Mark scheduled
                                </DropdownMenuItem>
                              )}
                              {b.status !== "rescheduled" && (
                                <DropdownMenuItem
                                  onClick={() => setEditing({ ...b, status: "rescheduled" })}
                                >
                                  Mark rescheduled…
                                </DropdownMenuItem>
                              )}
                              {b.status !== "cancelled" && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    setBookingStatus(b.id, "cancelled")
                                    toast.success(`${b.ref} marked cancelled`)
                                  }}
                                >
                                  Mark cancelled
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => setDeleting(b)}
                              >
                                <Trash2 className="size-3.5" /> Delete booking
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {filtered.length === 0 && (
            <EmptyState
              icon={CalendarCheck}
              title="No bookings found"
              description={
                readOnly
                  ? "No bookings match the current filters."
                  : "Click New booking or convert a lead from All Leads or My Leads to create one."
              }
            />
          )}
        </Card>
      )}

      <BookingFormDialog open={createOpen} onOpenChange={setCreateOpen} />

      <BookingFormDialog
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        booking={editing}
      />

      <LeadDetailSheet
        leadId={openLeadId}
        onOpenChange={(v) => !v && setOpenLeadId(null)}
      />

      <AlertDialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete booking {deleting?.ref}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the booking for {deleting?.customerName}. If the lead has no other
              bookings, its status will move back to Interested so it can be worked or re-booked.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!deleting) return
                deleteBooking(deleting.id)
                toast.success(`Booking ${deleting.ref} deleted`)
                setDeleting(null)
              }}
            >
              Delete booking
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
