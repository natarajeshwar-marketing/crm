import { useMemo, useState } from "react"
import { CalendarPlus, Check, MessageSquare, Pencil, Phone, Send, UserRoundCog } from "lucide-react"
import { toast } from "sonner"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SelectField } from "@/components/common/select-field"
import { useAgentOptions } from "@/data/options"
import { StatusBadge, EntryTypeBadge, BookingStatusBadge } from "@/components/common/status-badge"
import { AgentAvatar } from "@/components/common/agent-avatar"
import { LeadFormDialog } from "./lead-form-dialog"
import { BookingFormDialog } from "@/components/bookings/booking-form-dialog"
import { ScheduleFollowUpDialog } from "@/components/followups/followup-dialog"
import { isAdminRole, useApp, useCurrentUser } from "@/data/store"
import { leadTypeName, serviceName, sourceName, statusName } from "@/data/taxonomy"
import { fmtDate, fmtDateTime, fmtTimeSlot, relativeTime, sar, telLink, whatsappLink } from "@/lib/format"
import type { Lead, LeadStatusKey } from "@/data/types"

export function LeadDetailSheet({
  leadId,
  onOpenChange,
}: {
  leadId: string | null
  onOpenChange: (v: boolean) => void
}) {
  const me = useCurrentUser()
  const lead = useApp((s) => s.leads.find((l) => l.id === leadId)) as Lead | undefined
  const users = useApp((s) => s.users)
  const statuses = useApp((s) => s.statuses)
  const remarks = useApp((s) => s.remarks)
  const history = useApp((s) => s.statusHistory)
  const followUps = useApp((s) => s.followUps)
  const bookings = useApp((s) => s.bookings)
  const addRemark = useApp((s) => s.addRemark)
  const setLeadStatus = useApp((s) => s.setLeadStatus)
  const assignLeads = useApp((s) => s.assignLeads)

  const [note, setNote] = useState("")
  const [editOpen, setEditOpen] = useState(false)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [editBookingOpen, setEditBookingOpen] = useState(false)
  const [followOpen, setFollowOpen] = useState(false)

  const leadRemarks = useMemo(
    () =>
      remarks
        .filter((r) => r.leadId === leadId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [remarks, leadId],
  )
  const leadHistory = useMemo(
    () =>
      history
        .filter((h) => h.leadId === leadId)
        .sort((a, b) => b.changedAt.localeCompare(a.changedAt)),
    [history, leadId],
  )
  const leadFollowUps = useMemo(
    () =>
      followUps.filter((f) => f.leadId === leadId).sort((a, b) => b.dueAt.localeCompare(a.dueAt)),
    [followUps, leadId],
  )
  const leadBooking =
    bookings.find((b) => b.leadId === leadId && b.status !== "cancelled") ??
    bookings.find((b) => b.leadId === leadId)
  const agentOptions = useAgentOptions()
  const canAssign = isAdminRole(me.role)
  const readOnly = me.role === "marketing"

  if (!lead) return null

  const submitNote = () => {
    if (!note.trim()) return
    addRemark(lead.id, note.trim())
    setNote("")
    toast.success("Remark added")
  }

  return (
    <>
      <Sheet open={!!leadId} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          <SheetHeader className="gap-2 border-b pb-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <SheetTitle className="truncate text-lg">{lead.customerName}</SheetTitle>
                <SheetDescription className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs">{lead.ref}</span>
                  <span>·</span>
                  <span>{serviceName(lead.serviceId)}</span>
                  <span>·</span>
                  <span>{lead.brand}</span>
                </SheetDescription>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5 pr-7">
                <StatusBadge status={lead.status} />
                <EntryTypeBadge type={lead.entryType} />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={<a href={telLink(lead.phone)} />}
              >
                <Phone className="size-3.5" /> Call
              </Button>
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={<a href={whatsappLink(lead.phone)} target="_blank" rel="noreferrer" />}
              >
                <MessageSquare className="size-3.5" /> WhatsApp
              </Button>
              {!readOnly && (
                <>
                  <Button size="sm" variant="outline" onClick={() => setFollowOpen(true)}>
                    <CalendarPlus className="size-3.5" /> Follow-up
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                    <Pencil className="size-3.5" /> Edit
                  </Button>
                  {!leadBooking ? (
                    <Button size="sm" onClick={() => setBookingOpen(true)}>
                      <Check className="size-3.5" /> Convert to booking
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => setEditBookingOpen(true)}>
                      <Pencil className="size-3.5" /> Edit booking ({leadBooking.ref})
                    </Button>
                  )}
                </>
              )}
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto">
            <div className="grid gap-3 border-b px-4 py-4 sm:grid-cols-2">
              <Field label="Phone" value={lead.phone} mono />
              {lead.secondaryPhone && <Field label="Secondary" value={lead.secondaryPhone} mono />}
              <Field label="Lead type" value={leadTypeName(lead.leadType)} />
              {lead.campaign && <Field label="Campaign" value={lead.campaign} />}
              <Field label="Source" value={sourceName(lead.sourceId)} />
              <Field label="Location" value={lead.location} />
              <Field
                label="Received"
                value={`${fmtDate(lead.createdAt)} (${relativeTime(lead.createdAt)})`}
              />
              <Field
                label="Last contacted"
                value={lead.lastContactedAt ? relativeTime(lead.lastContactedAt) : "Never"}
              />
              <Field label="Estimated value" value={sar(lead.estimatedValue)} />
              <Field
                label="Logged by"
                value={users.find((u) => u.id === lead.createdBy)?.name ?? "—"}
              />
            </div>

            <div className="flex items-center gap-3 border-b px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <AgentAvatar agentId={lead.assignedAgentId} size="md" />
                <div className="min-w-0">
                  <p className="text-muted-foreground text-xs">Assigned agent</p>
                  <p className="truncate text-sm font-medium">
                    {users.find((u) => u.id === lead.assignedAgentId)?.name ?? "Unassigned"}
                  </p>
                </div>
              </div>
              {canAssign && (
                <SelectField
                  size="sm"
                  className="w-[180px]"
                  placeholder="Reassign"
                  icon={<UserRoundCog className="size-3.5" />}
                  value={lead.assignedAgentId ?? undefined}
                  options={agentOptions}
                  onValueChange={(v) => {
                    assignLeads([lead.id], v)
                    toast.success("Lead reassigned", {
                      description: users.find((u) => u.id === v)?.name,
                    })
                  }}
                />
              )}
            </div>

            {leadBooking && (
              <div className="bg-success/8 border-b px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">Booking {leadBooking.ref}</span>
                      <BookingStatusBadge status={leadBooking.status} />
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      {fmtDate(leadBooking.serviceDate)} · {fmtTimeSlot(leadBooking.timeSlot)} ·{" "}
                      {leadBooking.propertyType} · {sar(leadBooking.amountSar)}
                    </p>
                  </div>
                  {!readOnly && (
                    <Button size="sm" variant="outline" onClick={() => setEditBookingOpen(true)}>
                      Manage
                    </Button>
                  )}
                </div>
              </div>
            )}

            {!readOnly && (
              <div className="border-b px-4 py-3">
                <p className="text-muted-foreground mb-2 text-xs font-medium">Update status</p>
                <div className="flex flex-wrap gap-1.5">
                  {statuses
                    .filter((s) => s.active)
                    .map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          if (s.id === "booked" && !leadBooking) {
                            setBookingOpen(true)
                            return
                          }
                          setLeadStatus([lead.id], s.id as LeadStatusKey)
                          toast.success(`Status set to ${s.name}`)
                        }}
                        className="rounded-full border px-2.5 py-1 text-xs font-medium transition-colors"
                        style={
                          lead.status === s.id
                            ? { backgroundColor: s.color, borderColor: s.color, color: "white" }
                            : { color: s.color, borderColor: `${s.color}40` }
                        }
                      >
                        {s.name}
                      </button>
                    ))}
                </div>
              </div>
            )}

            <Tabs defaultValue="remarks" className="px-4 py-3">
              <TabsList className="w-full">
                <TabsTrigger value="remarks" className="flex-1">
                  Remarks ({leadRemarks.length})
                </TabsTrigger>
                <TabsTrigger value="followups" className="flex-1">
                  Follow-ups ({leadFollowUps.length})
                </TabsTrigger>
                <TabsTrigger value="history" className="flex-1">
                  History
                </TabsTrigger>
              </TabsList>

              <TabsContent value="remarks" className="space-y-3 pt-3">
                <div className="flex gap-2">
                  <Textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add a timestamped remark…"
                    className="resize-none"
                  />
                  <Button size="icon" onClick={submitNote} disabled={!note.trim()}>
                    <Send className="size-4" />
                  </Button>
                </div>
                <div className="space-y-3">
                  {leadRemarks.map((r) => (
                    <div key={r.id} className="flex gap-2.5">
                      <AgentAvatar agentId={r.authorId} size="xs" className="mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-medium">
                            {users.find((u) => u.id === r.authorId)?.name ?? "Unknown"}
                          </span>
                          <span className="text-muted-foreground text-[11px]">
                            {relativeTime(r.createdAt)}
                          </span>
                        </div>
                        <p className="text-muted-foreground text-sm">{r.text}</p>
                      </div>
                    </div>
                  ))}
                  {!leadRemarks.length && (
                    <p className="text-muted-foreground py-6 text-center text-sm">
                      No remarks yet.
                    </p>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="followups" className="space-y-2 pt-3">
                {leadFollowUps.map((f) => (
                  <div key={f.id} className="rounded-lg border px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium capitalize">{f.method}</span>
                      <span
                        className={
                          f.status === "done"
                            ? "text-success text-xs font-medium"
                            : "text-muted-foreground text-xs"
                        }
                      >
                        {f.status === "done" ? "Done" : fmtDateTime(f.dueAt)}
                      </span>
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-xs">{f.note}</p>
                    {f.outcome && <p className="mt-1 text-xs">↳ {f.outcome}</p>}
                  </div>
                ))}
                {!leadFollowUps.length && (
                  <p className="text-muted-foreground py-6 text-center text-sm">
                    No follow-ups scheduled.
                  </p>
                )}
                {leadBooking && (
                  <>
                    <Separator className="my-3" />
                    <div className="bg-success/8 border-success/25 rounded-lg border px-3 py-2">
                      <p className="text-sm font-medium">Booking {leadBooking.ref}</p>
                      <p className="text-muted-foreground text-xs">
                        {fmtDate(leadBooking.serviceDate)} · {fmtTimeSlot(leadBooking.timeSlot)} ·{" "}
                        {sar(leadBooking.amountSar)}
                      </p>
                    </div>
                  </>
                )}
              </TabsContent>

              <TabsContent value="history" className="pt-3">
                <ol className="space-y-3">
                  {leadHistory.map((h) => (
                    <li key={h.id} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <span className="bg-primary size-2 rounded-full" />
                        <span className="bg-border w-px flex-1" />
                      </div>
                      <div className="-mt-1 pb-1">
                        <p className="text-sm">
                          {h.from ? (
                            <>
                              <span className="text-muted-foreground">{statusName(h.from)}</span> →{" "}
                              <span className="font-medium">{statusName(h.to)}</span>
                            </>
                          ) : (
                            <span className="font-medium">Lead created</span>
                          )}
                        </p>
                        <p className="text-muted-foreground text-[11px]">
                          {users.find((u) => u.id === h.changedBy)?.name ?? "System"} ·{" "}
                          {fmtDateTime(h.changedAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </TabsContent>
            </Tabs>
          </div>
        </SheetContent>
      </Sheet>

      <LeadFormDialog open={editOpen} onOpenChange={setEditOpen} lead={lead} />
      <BookingFormDialog open={bookingOpen} onOpenChange={setBookingOpen} lead={lead} />
      <BookingFormDialog
        open={editBookingOpen}
        onOpenChange={setEditBookingOpen}
        booking={leadBooking ?? null}
      />
      <ScheduleFollowUpDialog open={followOpen} onOpenChange={setFollowOpen} lead={lead} />
    </>
  )
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="space-y-0.5">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className={mono ? "font-mono text-sm" : "text-sm"}>{value}</p>
    </div>
  )
}
