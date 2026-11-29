import { useEffect, useMemo, useRef, useState } from "react"
import { CalendarDays, Check, RefreshCw, Search, X } from "lucide-react"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { DatePickerInput } from "@/components/common/date-picker-input"
import { SelectField } from "@/components/common/select-field"
import { StatusBadge } from "@/components/common/status-badge"
import { isAdminRole, useApp, useCurrentUser } from "@/data/store"
import { useVisibleLeads } from "@/data/selectors"
import { CITIES, PROPERTY_TYPES, ZONES, serviceName as fallbackServiceName } from "@/data/taxonomy"
import {
  BOOKING_STATUS_OPTIONS,
  DURATION_OPTIONS,
  PROPERTY_OPTIONS,
  SLOT_OPTIONS,
  WEEKDAYS,
  useAgentOptions,
  useServiceOptions,
  useSourceOptions,
  useZoneOptions,
} from "@/data/options"
import {
  calculateContractEndDate,
  generateRecurringVisits,
} from "@/lib/recurring"
import type { Booking, BookingStatus, BookingType, Lead } from "@/data/types"
import { fmtDate, fmtTimeSlot, toDateInput } from "@/lib/format"
import { cn } from "@/lib/utils"

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  /** Provide a lead to convert it into a new booking. */
  lead?: Lead | null
  /** Provide a booking to edit it. */
  booking?: Booking | null
}

const MAX_SUGGESTIONS = 50

const defaultThreeDaysIso = () => {
  const d = new Date()
  d.setDate(d.getDate() + 3)
  return toDateInput(d.toISOString())
}

export function BookingFormDialog({ open, onOpenChange, lead, booking }: Props) {
  const me = useCurrentUser()
  const isAdmin = isAdminRole(me.role)
  const visibleLeads = useVisibleLeads()
  const bookings = useApp((s) => s.bookings)
  const services = useApp((s) => s.services)
  const serviceOptions = useServiceOptions()
  const sourceOptions = useSourceOptions()
  const agentOptions = useAgentOptions()
  const zoneOptions = useZoneOptions()
  const defaultZone = zoneOptions[0]?.value ?? ZONES[0]

  const createLead = useApp((s) => s.createLead)
  const createBooking = useApp((s) => s.createBooking)
  const updateBooking = useApp((s) => s.updateBooking)

  const isStandalone = !lead && !booking
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const getServiceLabel = (id: string) =>
    services.find((s) => s.id === id)?.name ?? fallbackServiceName(id)

  const bookedLeadIds = useMemo(
    () => new Set(bookings.filter((b) => b.status !== "cancelled").map((b) => b.leadId)),
    [bookings],
  )

  const selectableLeads = useMemo(
    () => visibleLeads.filter((l) => l.status !== "invalid"),
    [visibleLeads],
  )

  const [customerMode, setCustomerMode] = useState<"existing" | "new">("existing")
  const [selectedLeadId, setSelectedLeadId] = useState<string>("")
  const [leadQuery, setLeadQuery] = useState<string>("")
  const [suggestionsOpen, setSuggestionsOpen] = useState<boolean>(false)
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0)

  const [newCustomer, setNewCustomer] = useState({
    customerName: "",
    phone: "",
    sourceId: "whatsapp",
    zone: ZONES[0],
  })

  const [form, setForm] = useState({
    serviceDate: defaultThreeDaysIso(),
    timeSlot: "10:00",
    propertyType: PROPERTY_TYPES[0],
    location: CITIES[0],
    amountSar: 2500,
    serviceId: "maid",
    status: "scheduled" as BookingStatus,
    agentId: "",
    bookingType: "one_off" as BookingType,
    durationMonths: "1",
    daysOfWeek: ["Mon", "Thu"] as string[],
    endDate: "",
  })
  const [error, setError] = useState<string | null>(null)

  const selectedLead = useMemo(
    () => selectableLeads.find((l) => l.id === selectedLeadId) ?? null,
    [selectableLeads, selectedLeadId],
  )

  const matchedLeads = useMemo(() => {
    const q = leadQuery.trim().toLowerCase()
    if (!q) return []
    const qDigits = q.replace(/\D/g, "")

    const matches = selectableLeads.filter((l) => {
      const nameMatch = l.customerName.toLowerCase().includes(q)
      const refMatch = l.ref.toLowerCase().includes(q)
      const phoneRawMatch = l.phone.toLowerCase().includes(q)
      const phoneDigitsMatch =
        qDigits.length > 0 && l.phone.replace(/\D/g, "").includes(qDigits)
      const secondaryRawMatch = Boolean(
        l.secondaryPhone && l.secondaryPhone.toLowerCase().includes(q),
      )
      const secondaryDigitsMatch = Boolean(
        qDigits.length > 0 &&
          l.secondaryPhone &&
          l.secondaryPhone.replace(/\D/g, "").includes(qDigits),
      )
      return (
        nameMatch ||
        refMatch ||
        phoneRawMatch ||
        phoneDigitsMatch ||
        secondaryRawMatch ||
        secondaryDigitsMatch
      )
    })

    return matches.sort((a, b) => {
      const aPrefix =
        a.ref.toLowerCase().startsWith(q) || a.customerName.toLowerCase().startsWith(q) ? 0 : 1
      const bPrefix =
        b.ref.toLowerCase().startsWith(q) || b.customerName.toLowerCase().startsWith(q) ? 0 : 1
      if (aPrefix !== bPrefix) return aPrefix - bPrefix

      const aBooked = bookedLeadIds.has(a.id) ? 1 : 0
      const bBooked = bookedLeadIds.has(b.id) ? 1 : 0
      if (aBooked !== bBooked) return aBooked - bBooked

      return b.createdAt.localeCompare(a.createdAt)
    })
  }, [selectableLeads, leadQuery, bookedLeadIds])

  const visibleSuggestions = useMemo(
    () => matchedLeads.slice(0, MAX_SUGGESTIONS),
    [matchedLeads],
  )

  const calculatedVisits = useMemo(() => {
    return generateRecurringVisits({
      startDate: form.serviceDate,
      bookingType: form.bookingType,
      daysOfWeek: form.daysOfWeek,
      durationMonths: Number(form.durationMonths) || 1,
      endDate: form.endDate || undefined,
    })
  }, [form.serviceDate, form.bookingType, form.daysOfWeek, form.durationMonths, form.endDate])

  const calculatedEndDate = useMemo(() => {
    if (form.bookingType === "one_off") return ""
    if (form.endDate) return form.endDate
    return calculateContractEndDate(form.serviceDate, Number(form.durationMonths) || 1)
  }, [form.bookingType, form.endDate, form.serviceDate, form.durationMonths])

  const applyLeadDefaults = (target: Lead) => {
    setForm((f) => ({
      ...f,
      serviceDate: defaultThreeDaysIso(),
      timeSlot: "10:00",
      propertyType: PROPERTY_TYPES[0],
      location: target.location || CITIES[0],
      amountSar: target.estimatedValue > 0 ? target.estimatedValue : 2500,
      serviceId: target.serviceId || "maid",
      status: "scheduled",
      agentId:
        target.assignedAgentId ||
        (me.role === "agent" ? me.id : (agentOptions[0]?.value ?? me.id)),
    }))
  }

  useEffect(() => {
    if (!open) return
    setError(null)
    setLeadQuery("")
    setSuggestionsOpen(false)
    setHighlightedIndex(0)

    if (booking) {
      setForm({
        serviceDate: toDateInput(booking.serviceDate),
        timeSlot: fmtTimeSlot(booking.timeSlot) || "10:00",
        propertyType: booking.propertyType,
        location: booking.location,
        amountSar: booking.amountSar > 0 ? booking.amountSar : 2500,
        serviceId: booking.serviceId,
        status: booking.status,
        agentId: booking.agentId,
        bookingType: booking.bookingType || "one_off",
        durationMonths: "1",
        daysOfWeek: booking.daysOfWeek?.length ? booking.daysOfWeek : ["Mon", "Thu"],
        endDate: booking.endDate ? toDateInput(booking.endDate) : "",
      })
    } else if (lead) {
      applyLeadDefaults(lead)
      setForm((f) => ({
        ...f,
        bookingType: "one_off",
        durationMonths: "1",
        daysOfWeek: ["Mon", "Thu"],
        endDate: "",
      }))
    } else {
      setNewCustomer({
        customerName: "",
        phone: "",
        sourceId: sourceOptions[0]?.value ?? "whatsapp",
        zone: defaultZone,
      })
      setSelectedLeadId("")
      setCustomerMode(selectableLeads.length > 0 ? "existing" : "new")
      setForm({
        serviceDate: defaultThreeDaysIso(),
        timeSlot: "10:00",
        propertyType: PROPERTY_TYPES[0],
        location: CITIES[0],
        amountSar: 2500,
        serviceId: serviceOptions[0]?.value ?? "maid",
        status: "scheduled",
        agentId: me.role === "agent" ? me.id : (agentOptions[0]?.value ?? me.id),
        bookingType: "one_off",
        durationMonths: "1",
        daysOfWeek: ["Mon", "Thu"],
        endDate: "",
      })
    }
  }, [open, lead, booking])

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  const toggleDay = (dayId: string) => {
    setForm((f) => {
      const exists = f.daysOfWeek.includes(dayId)
      const next = exists ? f.daysOfWeek.filter((d) => d !== dayId) : [...f.daysOfWeek, dayId]
      return { ...f, daysOfWeek: next }
    })
  }

  const handleSelectLead = (picked: Lead) => {
    setSelectedLeadId(picked.id)
    setLeadQuery("")
    setSuggestionsOpen(false)
    setError(null)
    applyLeadDefaults(picked)
  }

  const handleClearSelectedLead = () => {
    setSelectedLeadId("")
    setLeadQuery("")
    setSuggestionsOpen(false)
    setTimeout(() => searchInputRef.current?.focus(), 0)
  }

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!suggestionsOpen || visibleSuggestions.length === 0) return
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setHighlightedIndex((i) => (i + 1) % visibleSuggestions.length)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setHighlightedIndex((i) => (i - 1 + visibleSuggestions.length) % visibleSuggestions.length)
    } else if (e.key === "Enter") {
      e.preventDefault()
      const picked = visibleSuggestions[highlightedIndex] ?? visibleSuggestions[0]
      if (picked) handleSelectLead(picked)
    } else if (e.key === "Escape") {
      setSuggestionsOpen(false)
    }
  }

  const submit = () => {
    if (!form.location.trim()) return setError("Enter the service location.")
    if (!form.amountSar || form.amountSar <= 0) return setError("Enter the booking amount in SAR.")
    if (form.bookingType !== "one_off" && form.daysOfWeek.length === 0) {
      return setError("Please select at least 1 recurring day of the week.")
    }

    const serviceDate = new Date(`${form.serviceDate}T09:00:00`).toISOString()
    const computedEndDate =
      form.bookingType !== "one_off"
        ? new Date(`${calculatedEndDate}T18:00:00`).toISOString()
        : null
    const totalVisits = calculatedVisits.length
    const frequencyLabel =
      form.bookingType === "one_off"
        ? "One-time visit"
        : form.bookingType === "weekly"
          ? `Weekly (${form.daysOfWeek.length}x/wk: ${form.daysOfWeek.join(", ")}) · ${totalVisits} visits`
          : `Monthly contract (${form.daysOfWeek.length} days/wk) · ${totalVisits} visits`

    if (booking) {
      updateBooking(booking.id, {
        serviceDate,
        timeSlot: form.timeSlot,
        propertyType: form.propertyType,
        location: form.location.trim(),
        amountSar: Number(form.amountSar),
        serviceId: form.serviceId,
        status: form.status,
        bookingType: form.bookingType,
        frequency: frequencyLabel,
        daysOfWeek: form.daysOfWeek,
        endDate: computedEndDate,
        totalVisits,
        ...(form.agentId ? { agentId: form.agentId } : {}),
      })
      toast.success("Booking updated", { description: booking.ref })
      onOpenChange(false)
      return
    }

    let targetLead: Lead | undefined = lead ?? undefined

    if (isStandalone) {
      if (customerMode === "existing") {
        targetLead = selectableLeads.find((l) => l.id === selectedLeadId)
        if (!targetLead) {
          return setError("Search and select an existing lead, or switch to New customer.")
        }
      } else {
        if (!newCustomer.customerName.trim()) {
          return setError("Customer name is required.")
        }
        if (!newCustomer.phone.trim()) {
          return setError("Customer phone number is required.")
        }
        const assignedAgent =
          me.role === "agent" ? me.id : form.agentId || agentOptions[0]?.value || me.id
        targetLead = createLead({
          customerName: newCustomer.customerName.trim(),
          phone: newCustomer.phone.trim(),
          sourceId: newCustomer.sourceId || "whatsapp",
          serviceId: form.serviceId,
          status: "interested",
          assignedAgentId: assignedAgent || null,
          entryType: me.role === "agent" ? "self_entered" : "supervisor_assigned",
          createdBy: me.id,
          brand: me.brand || "MServe",
          location: form.location.trim(),
          zone: newCustomer.zone,
          estimatedValue: Number(form.amountSar),
        })
      }
    }

    if (!targetLead) return

    const createdBooking = createBooking({
      leadId: targetLead.id,
      customerName: targetLead.customerName,
      phone: targetLead.phone,
      serviceId: form.serviceId,
      serviceDate,
      timeSlot: form.timeSlot,
      propertyType: form.propertyType,
      location: form.location.trim(),
      amountSar: Number(form.amountSar),
      status: form.status,
      agentId: form.agentId || targetLead.assignedAgentId || me.id,
      brand: targetLead.brand || "MServe",
      bookingType: form.bookingType,
      frequency: frequencyLabel,
      daysOfWeek: form.daysOfWeek,
      endDate: computedEndDate,
      totalVisits,
    })
    toast.success("Booking created", {
      description: `${createdBooking.ref} · ${targetLead.customerName} is now booked (${frequencyLabel}).`,
    })
    onOpenChange(false)
  }

  const title = booking
    ? "Edit booking"
    : lead
      ? "Convert lead to booking"
      : "New booking"
  const customer = booking?.customerName ?? lead?.customerName ?? ""

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {booking ? `${customer} · ${booking.ref}` : customer}
          </DialogDescription>
        </DialogHeader>

        {isStandalone && (
          <div className="space-y-3 border-b pb-4">
            {selectableLeads.length > 0 && (
              <Tabs
                value={customerMode}
                onValueChange={(v) => {
                  setError(null)
                  setCustomerMode(v as "existing" | "new")
                }}
              >
                <TabsList className="w-full">
                  <TabsTrigger value="existing" className="flex-1">
                    Existing lead
                  </TabsTrigger>
                  <TabsTrigger value="new" className="flex-1">
                    New customer
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            )}

            {customerMode === "existing" && selectableLeads.length > 0 ? (
              <div className="space-y-1.5">
                <Label htmlFor="bk-lead-search">Search lead *</Label>
                {selectedLead ? (
                  <div className="bg-primary/5 border-primary/25 flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-medium">{selectedLead.ref}</span>
                        <span className="truncate text-sm font-semibold">
                          {selectedLead.customerName}
                        </span>
                        <StatusBadge status={selectedLead.status} />
                      </div>
                      <p className="text-muted-foreground mt-0.5 truncate text-xs">
                        {selectedLead.phone} · {getServiceLabel(selectedLead.serviceId)} ·{" "}
                        {selectedLead.location}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 shrink-0 px-2 text-xs"
                      onClick={handleClearSelectedLead}
                    >
                      Change
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="relative">
                      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
                      <Input
                        ref={searchInputRef}
                        id="bk-lead-search"
                        autoComplete="off"
                        value={leadQuery}
                        onChange={(e) => {
                          const val = e.target.value
                          setLeadQuery(val)
                          setHighlightedIndex(0)
                          setSuggestionsOpen(val.trim().length > 0)
                        }}
                        onFocus={() => {
                          if (leadQuery.trim().length > 0) setSuggestionsOpen(true)
                        }}
                        onBlur={() => {
                          setSuggestionsOpen(false)
                        }}
                        onKeyDown={handleSearchKeyDown}
                        placeholder="Type customer name, phone number, or LD-XXXX…"
                        className="pr-8 pl-8"
                      />
                      {leadQuery && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            setLeadQuery("")
                            setSuggestionsOpen(false)
                          }}
                          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2"
                          aria-label="Clear search"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}

                      {suggestionsOpen && leadQuery.trim().length > 0 && (
                        <div className="bg-popover text-popover-foreground absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border shadow-md">
                          {visibleSuggestions.length > 0 ? (
                            <>
                              <div className="divide-y">
                                {visibleSuggestions.map((l, idx) => {
                                  const alreadyBooked = bookedLeadIds.has(l.id)
                                  return (
                                    <button
                                      key={l.id}
                                      type="button"
                                      onMouseEnter={() => setHighlightedIndex(idx)}
                                      onMouseDown={(e) => {
                                        e.preventDefault()
                                        handleSelectLead(l)
                                      }}
                                      className={cn(
                                        "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors",
                                        idx === highlightedIndex
                                          ? "bg-accent/60 text-accent-foreground"
                                          : "hover:bg-muted/60",
                                      )}
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                          <span className="text-muted-foreground shrink-0 font-mono text-xs">
                                            {l.ref}
                                          </span>
                                          <span className="truncate font-medium">
                                            {l.customerName}
                                          </span>
                                        </div>
                                        <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                                          <span className="font-mono">{l.phone}</span>
                                          <span>·</span>
                                          <span className="truncate">
                                            {getServiceLabel(l.serviceId)}
                                          </span>
                                          {l.location && (
                                            <>
                                              <span>·</span>
                                              <span className="truncate">{l.location}</span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex shrink-0 items-center gap-1.5">
                                        {alreadyBooked ? (
                                          <Badge variant="secondary" className="gap-1 text-[10px]">
                                            <Check className="size-3" /> Booked
                                          </Badge>
                                        ) : (
                                          <StatusBadge status={l.status} />
                                        )}
                                      </div>
                                    </button>
                                  )
                                })}
                              </div>
                              {matchedLeads.length > MAX_SUGGESTIONS && (
                                <p className="text-muted-foreground border-t px-3 py-1.5 text-center text-[11px]">
                                  Showing first {MAX_SUGGESTIONS} of {matchedLeads.length} matches —
                                  keep typing to narrow results.
                                </p>
                              )}
                            </>
                          ) : (
                            <div className="px-3 py-4 text-center">
                              <p className="text-muted-foreground text-sm">
                                No leads match "{leadQuery.trim()}".
                              </p>
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault()
                                  setNewCustomer((c) => ({
                                    ...c,
                                    customerName: /^[+\d\s-]+$/.test(leadQuery.trim())
                                      ? c.customerName
                                      : leadQuery.trim(),
                                    phone: /^[+\d\s-]+$/.test(leadQuery.trim())
                                      ? leadQuery.trim()
                                      : c.phone,
                                  }))
                                  setCustomerMode("new")
                                  setSuggestionsOpen(false)
                                }}
                                className="text-primary mt-1 text-xs font-medium hover:underline"
                              >
                                Create as a new customer instead →
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="bk-cname">Customer name *</Label>
                  <Input
                    id="bk-cname"
                    value={newCustomer.customerName}
                    onChange={(e) =>
                      setNewCustomer((c) => ({ ...c, customerName: e.target.value }))
                    }
                    placeholder="e.g. Khalid Al-Otaibi"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bk-cphone">Phone number *</Label>
                  <Input
                    id="bk-cphone"
                    value={newCustomer.phone}
                    onChange={(e) => setNewCustomer((c) => ({ ...c, phone: e.target.value }))}
                    placeholder="+966 5X XXX XXXX"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Lead source</Label>
                  <SelectField
                    value={newCustomer.sourceId}
                    onValueChange={(v) => setNewCustomer((c) => ({ ...c, sourceId: v }))}
                    options={sourceOptions}
                    className="w-full"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Zone</Label>
                  <SelectField
                    value={newCustomer.zone}
                    onValueChange={(v) => setNewCustomer((c) => ({ ...c, zone: v }))}
                    options={zoneOptions}
                    className="w-full"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Booking Frequency / Package type selection */}
          <div className="space-y-2 sm:col-span-2">
            <Label className="flex items-center gap-1.5">
              <RefreshCw className="size-3.5" /> Booking frequency / Package
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: "one_off", label: "One-time visit" },
                { key: "weekly", label: "Weekly recurring" },
                { key: "monthly", label: "Monthly contract" },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    set("bookingType", t.key as BookingType)
                    if (t.key === "weekly" && form.daysOfWeek.length === 0) {
                      set("daysOfWeek", ["Mon", "Thu"])
                    } else if (t.key === "monthly" && form.daysOfWeek.length === 0) {
                      set("daysOfWeek", ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu"])
                    }
                  }}
                  className={cn(
                    "flex items-center justify-center rounded-lg border py-2 px-2 text-center transition-colors",
                    form.bookingType === t.key
                      ? "border-primary bg-primary/5 text-primary font-medium ring-1 ring-primary"
                      : "border-border hover:bg-muted/50 text-foreground",
                  )}
                >
                  <span className="text-xs font-medium">{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Recurring Schedule Configuration */}
          {form.bookingType !== "one_off" && (
            <div className="space-y-3 rounded-lg border bg-muted/20 p-3 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium">Recurring service days *</p>
                <div className="w-[140px]">
                  <SelectField
                    size="sm"
                    value={form.durationMonths}
                    onValueChange={(v) => set("durationMonths", v)}
                    options={DURATION_OPTIONS}
                    aria-label="Contract duration"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((w) => {
                  const active = form.daysOfWeek.includes(w.id)
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => toggleDay(w.id)}
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "bg-primary text-primary-foreground border-primary"
                          : "border-border bg-background hover:bg-muted text-muted-foreground",
                      )}
                    >
                      {w.label}
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center justify-between border-t pt-2 text-xs">
                <span className="text-muted-foreground flex items-center gap-1">
                  <CalendarDays className="size-3.5" /> Projected schedule:
                </span>
                <span className="font-medium text-foreground">
                  {fmtDate(form.serviceDate)} → {fmtDate(calculatedEndDate)} (
                  {calculatedVisits.length} visits total)
                </span>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="sdate">
              {form.bookingType === "one_off" ? "Service date" : "Start date"}
            </Label>
            <DatePickerInput
              id="sdate"
              value={form.serviceDate}
              onChange={(v) => set("serviceDate", v)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Preferred time slot</Label>
            <SelectField
              value={form.timeSlot}
              onValueChange={(v) => set("timeSlot", v)}
              options={SLOT_OPTIONS}
              className="w-full"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Service</Label>
            <SelectField
              value={form.serviceId}
              onValueChange={(v) => set("serviceId", v)}
              options={serviceOptions}
              className="w-full"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Property type</Label>
            <SelectField
              value={form.propertyType}
              onValueChange={(v) => set("propertyType", v)}
              options={PROPERTY_OPTIONS}
              className="w-full"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="bk-location">Location</Label>
            <Input
              id="bk-location"
              list="booking-city-suggestions"
              value={form.location}
              onChange={(e) => set("location", e.target.value)}
              placeholder="e.g. Riyadh - Al Olaya"
            />
            <datalist id="booking-city-suggestions">
              {CITIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="amount">
              {form.bookingType === "one_off" ? "Booking amount (SAR)" : "Total package amount (SAR)"}
            </Label>
            <Input
              id="amount"
              type="number"
              min={1}
              value={form.amountSar}
              onChange={(e) => set("amountSar", Number(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <SelectField
              value={form.status}
              onValueChange={(v) => set("status", v as BookingStatus)}
              options={BOOKING_STATUS_OPTIONS}
              className="w-full"
            />
          </div>
          {isAdmin && agentOptions.length > 0 && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Assigned agent</Label>
              <SelectField
                value={form.agentId || undefined}
                onValueChange={(v) => set("agentId", v)}
                options={agentOptions}
                placeholder="Select agent"
                className="w-full"
              />
            </div>
          )}
        </div>

        {error && <p className="text-destructive text-sm">{error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit}>{booking ? "Save booking" : "Confirm booking"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
