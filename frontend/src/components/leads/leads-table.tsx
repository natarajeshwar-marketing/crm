import { useEffect, useMemo, useState } from "react"
import {
  ArrowUpDown,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Inbox,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Phone,
  Search,
  Trash2,
  UserRoundCog,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Card } from "@/components/ui/card"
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
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SelectField } from "@/components/common/select-field"
import { useAgentOptions, useServiceOptions, useStatusOptions } from "@/data/options"
import { StatusBadge } from "@/components/common/status-badge"
import { AgentCell } from "@/components/common/agent-avatar"
import { EmptyState } from "@/components/common/empty-state"
import { BookingFormDialog } from "@/components/bookings/booking-form-dialog"
import { LeadFormDialog } from "./lead-form-dialog"
import { isAdminRole, useApp, useCurrentUser } from "@/data/store"
import { leadTypeName, serviceName, sourceName, statusName } from "@/data/taxonomy"
import { fmtDate, sar, telLink, whatsappLink } from "@/lib/format"
import { exportXls } from "@/lib/export"
import { cn } from "@/lib/utils"
import type { Lead, LeadStatusKey } from "@/data/types"

type SortKey = "createdAt" | "customerName" | "estimatedValue" | "status"

const PAGE_SIZE = 12

const ENTRY_OPTIONS = [
  { value: "all", label: "Any entry type" },
  { value: "self_entered", label: "Self-entered" },
  { value: "supervisor_assigned", label: "Assigned" },
]

export function LeadsTable({
  leads,
  onOpenLead,
  showAgent = true,
  compact = false,
  showServiceFilter = true,
  showEntryFilter = true,
  onFilteredCountChange,
}: {
  leads: Lead[]
  onOpenLead: (id: string) => void
  showAgent?: boolean
  compact?: boolean
  /** Off when the page already exposes a service filter in its own filter bar. */
  showServiceFilter?: boolean
  showEntryFilter?: boolean
  onFilteredCountChange?: (count: number) => void
}) {
  const me = useCurrentUser()
  const users = useApp((s) => s.users)
  const statusOptions = useStatusOptions("All statuses")
  const serviceOptions = useServiceOptions("All services")
  const agentOptions = useAgentOptions()
  const bulkStatusOptions = useStatusOptions()
  const setLeadStatus = useApp((s) => s.setLeadStatus)
  const assignLeads = useApp((s) => s.assignLeads)

  const [q, setQ] = useState("")
  const [status, setStatus] = useState("all")
  const [service, setService] = useState("all")
  const [entry, setEntry] = useState("all")
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "createdAt",
    dir: "desc",
  })
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(0)
  const [editingLead, setEditingLead] = useState<Lead | null>(null)
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null)

  const isAdmin = isAdminRole(me.role)

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const rows = leads.filter((l) => {
      if (status !== "all" && l.status !== status) return false
      if (service !== "all" && l.serviceId !== service) return false
      if (entry !== "all" && l.entryType !== entry) return false
      if (!needle) return true
      return (
        l.customerName.toLowerCase().includes(needle) ||
        l.phone.includes(needle) ||
        l.ref.toLowerCase().includes(needle) ||
        l.location.toLowerCase().includes(needle) ||
        (l.zone && l.zone.toLowerCase().includes(needle))
      )
    })
    const dir = sort.dir === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
      if (sort.key === "estimatedValue") return (a.estimatedValue - b.estimatedValue) * dir
      return String(a[sort.key]).localeCompare(String(b[sort.key])) * dir
    })
  }, [leads, q, status, service, entry, sort])

  useEffect(() => {
    onFilteredCountChange?.(filtered.length)
  }, [filtered.length, onFilteredCountChange])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pageCount - 1)
  const rows = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)

  const toggleSort = (key: SortKey) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === "desc" ? "asc" : "desc" }))

  const allOnPageSelected = rows.length > 0 && rows.every((r) => selected.includes(r.id))

  const doExport = () =>
    exportXls(
      `mserve-leads-${new Date().toISOString().slice(0, 10)}.xls`,
      filtered.map((l) => ({
        "Lead ID": l.ref,
        Customer: l.customerName,
        Phone: l.phone,
        "Lead type": leadTypeName(l.leadType),
        Source: sourceName(l.sourceId),
        Service: serviceName(l.serviceId),
        Status: statusName(l.status),
        Agent: users.find((u) => u.id === l.assignedAgentId)?.name ?? "Unassigned",
        Zone: l.zone ?? "—",
        Location: l.location,
        "Estimated value (SAR)": l.estimatedValue,
        Received: fmtDate(l.createdAt),
      })),
    )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(0)
            }}
            placeholder="Search name, phone, lead ID or location…"
            className="pl-8"
          />
        </div>

        <SelectField
          value={status}
          onValueChange={(v) => {
            setStatus(v)
            setPage(0)
          }}
          options={statusOptions}
          className="w-[150px]"
          aria-label="Status"
        />

        {showServiceFilter && (
          <SelectField
            value={service}
            onValueChange={(v) => {
              setService(v)
              setPage(0)
            }}
            options={serviceOptions}
            className="w-[150px]"
            aria-label="Service"
          />
        )}

        {showEntryFilter && (
          <SelectField
            value={entry}
            onValueChange={(v) => {
              setEntry(v)
              setPage(0)
            }}
            options={ENTRY_OPTIONS}
            className="w-[150px]"
            aria-label="Entry type"
          />
        )}

        <Button variant="outline" onClick={doExport}>
          <Download className="size-4" /> Export
        </Button>
      </div>

      {selected.length > 0 && (
        <div className="bg-primary/5 border-primary/20 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2">
          <span className="text-sm font-medium">{selected.length} selected</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <SelectField
              size="sm"
              className="bg-background w-[150px]"
              placeholder="Set status"
              options={bulkStatusOptions}
              onValueChange={(v) => {
                setLeadStatus(selected, v as LeadStatusKey)
                toast.success(`${selected.length} leads set to ${statusName(v)}`)
                setSelected([])
              }}
            />
            {isAdmin && (
              <SelectField
                size="sm"
                className="bg-background w-[180px]"
                placeholder="Assign to"
                icon={<UserRoundCog className="size-3.5" />}
                options={agentOptions}
                onValueChange={(v) => {
                  assignLeads(selected, v)
                  toast.success(`${selected.length} leads assigned`, {
                    description: users.find((u) => u.id === v)?.name,
                  })
                  setSelected([])
                }}
              />
            )}
            <Button variant="ghost" size="sm" onClick={() => setSelected([])}>
              Clear
            </Button>
          </div>
        </div>
      )}

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10">
                  <Checkbox
                    checked={allOnPageSelected}
                    onCheckedChange={(v) =>
                      setSelected((s) =>
                        v
                          ? [...new Set([...s, ...rows.map((r) => r.id)])]
                          : s.filter((id) => !rows.some((r) => r.id === id)),
                      )
                    }
                    aria-label="Select all on page"
                  />
                </TableHead>
                <TableHead className="min-w-[180px]">
                  <SortBtn
                    label="Customer"
                    active={sort.key === "customerName"}
                    onClick={() => toggleSort("customerName")}
                  />
                </TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>
                  <SortBtn
                    label="Status"
                    active={sort.key === "status"}
                    onClick={() => toggleSort("status")}
                  />
                </TableHead>
                {showAgent && <TableHead className="min-w-[140px]">Agent</TableHead>}
                {!compact && <TableHead>Zone</TableHead>}
                {!compact && <TableHead>Location</TableHead>}
                <TableHead className="text-right">
                  <SortBtn
                    label="Value"
                    active={sort.key === "estimatedValue"}
                    onClick={() => toggleSort("estimatedValue")}
                  />
                </TableHead>
                <TableHead>
                  <SortBtn
                    label="Received"
                    active={sort.key === "createdAt"}
                    onClick={() => toggleSort("createdAt")}
                  />
                </TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((l) => (
                <TableRow key={l.id} className="cursor-pointer" onClick={() => onOpenLead(l.id)}>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selected.includes(l.id)}
                      onCheckedChange={(v) =>
                        setSelected((s) => (v ? [...s, l.id] : s.filter((id) => id !== l.id)))
                      }
                      aria-label={`Select ${l.customerName}`}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{l.customerName}</div>
                    <div className="text-muted-foreground font-mono text-xs">{l.phone}</div>
                  </TableCell>
                  <TableCell className="text-sm">{serviceName(l.serviceId)}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {sourceName(l.sourceId)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={l.status} />
                  </TableCell>
                  {showAgent && (
                    <TableCell>
                      <AgentCell agentId={l.assignedAgentId} />
                    </TableCell>
                  )}
                  {!compact && (
                    <TableCell className="text-sm">
                      {l.zone || "—"}
                    </TableCell>
                  )}
                  {!compact && (
                    <TableCell className="text-muted-foreground text-sm">
                      {l.location || "—"}
                    </TableCell>
                  )}
                  <TableCell className="text-right text-sm font-medium tabular-nums">
                    {sar(l.estimatedValue)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                    {fmtDate(l.createdAt)}
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <RowMenu
                      lead={l}
                      onOpenLead={onOpenLead}
                      onEditLead={() => setEditingLead(l)}
                      onConvertLead={() => setConvertingLead(l)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {rows.length === 0 && (
          <EmptyState
            icon={Inbox}
            title="No leads match these filters"
            description="Try clearing the search box or widening the status and service filters."
          />
        )}

        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t px-4 py-2.5">
            <p className="text-muted-foreground text-xs">
              Showing {current * PAGE_SIZE + 1}–
              {Math.min((current + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
            </p>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                disabled={current === 0}
                onClick={() => setPage(current - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="px-2 text-xs tabular-nums">
                {current + 1} / {pageCount}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                disabled={current >= pageCount - 1}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <LeadFormDialog
        open={!!editingLead}
        onOpenChange={(v) => !v && setEditingLead(null)}
        lead={editingLead}
      />
      <BookingFormDialog
        open={!!convertingLead}
        onOpenChange={(v) => !v && setConvertingLead(null)}
        lead={convertingLead}
      />
    </div>
  )
}

function SortBtn({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "hover:text-foreground inline-flex items-center gap-1",
        active && "text-foreground font-medium",
      )}
    >
      {label}
      <ArrowUpDown className="size-3" />
    </button>
  )
}

function RowMenu({
  lead,
  onOpenLead,
  onEditLead,
  onConvertLead,
}: {
  lead: Lead
  onOpenLead: (id: string) => void
  onEditLead: () => void
  onConvertLead: () => void
}) {
  const me = useCurrentUser()
  const statuses = useApp((s) => s.statuses)
  const hasBooking = useApp((s) =>
    s.bookings.some((b) => b.leadId === lead.id && b.status !== "cancelled"),
  )
  const setLeadStatus = useApp((s) => s.setLeadStatus)
  const deleteLeads = useApp((s) => s.deleteLeads)
  const isAdmin = isAdminRole(me.role)
  const readOnly = me.role === "marketing"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-7" />}>
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={() => onOpenLead(lead.id)}>Open details</DropdownMenuItem>
        <DropdownMenuItem render={<a href={telLink(lead.phone)} />}>
          <Phone className="size-3.5" /> Call customer
        </DropdownMenuItem>
        <DropdownMenuItem
          render={<a href={whatsappLink(lead.phone)} target="_blank" rel="noreferrer" />}
        >
          <MessageSquare className="size-3.5" /> WhatsApp
        </DropdownMenuItem>
        {!readOnly && (
          <>
            <DropdownMenuSeparator />
            {!hasBooking && (
              <DropdownMenuItem onClick={onConvertLead}>
                <CalendarCheck className="size-3.5" /> Convert to booking
              </DropdownMenuItem>
            )}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Set status</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs">Move lead to</DropdownMenuLabel>
                  {statuses
                    .filter((s) => s.active)
                    .map((s) => (
                      <DropdownMenuItem
                        key={s.id}
                        onClick={() => {
                          if (s.id === "booked" && !hasBooking) {
                            onConvertLead()
                            return
                          }
                          setLeadStatus([lead.id], s.id as LeadStatusKey)
                          toast.success(`${lead.customerName} → ${s.name}`)
                        }}
                      >
                        <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
                        {s.name}
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </>
        )}
        {isAdmin && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onEditLead}>
              <Pencil className="size-3.5" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                deleteLeads([lead.id])
                toast.success(`Lead "${lead.customerName}" deleted`)
              }}
            >
              <Trash2 className="size-3.5" /> Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
