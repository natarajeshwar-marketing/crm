import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { AlertTriangle, CalendarCheck, Plus, Sparkles, Users } from "lucide-react"
import { PageHeader } from "@/components/common/page-header"
import { LeadsTable } from "@/components/leads/leads-table"
import { LeadDetailSheet } from "@/components/leads/lead-detail-sheet"
import { LeadFormDialog } from "@/components/leads/lead-form-dialog"
import { KpiCard } from "@/components/common/kpi-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { StatusBadge } from "@/components/common/status-badge"
import { Badge } from "@/components/ui/badge"
import {
  OPEN_STATUSES,
  useFollowUpQueue,
  useVisibleBookings,
  useVisibleLeads,
} from "@/data/selectors"
import { num, pct, relativeTime, sar } from "@/lib/format"

export default function MyLeadsPage() {
  const leads = useVisibleLeads()
  const bookings = useVisibleBookings()
  const queue = useFollowUpQueue()
  const [params, setParams] = useSearchParams()
  const [openLead, setOpenLead] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)

  useEffect(() => {
    const id = params.get("lead")
    if (id) {
      setOpenLead(id)
      params.delete("lead")
      setParams(params, { replace: true })
    }
  }, [params, setParams])

  const stats = useMemo(() => {
    const booked = leads.filter((l) => l.status === "booked").length
    const valid = leads.length - leads.filter((l) => l.status === "invalid").length
    return {
      open: leads.filter((l) => OPEN_STATUSES.includes(l.status)).length,
      booked,
      conversion: valid ? (booked / valid) * 100 : 0,
      revenue: bookings
        .filter((b) => b.status !== "cancelled")
        .reduce((s, b) => s + b.amountSar, 0),
    }
  }, [leads, bookings])

  const priority = queue.filter((f) => f.bucket === "overdue" || f.bucket === "today")

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Leads"
        description="Everything assigned to you — leads you logged yourself and leads a supervisor handed to you."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" /> Log new lead
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Open Leads"
          value={num(stats.open)}
          sub={`${num(leads.length)} total`}
          icon={Users}
          tone="primary"
        />
        <KpiCard
          label="Booked"
          value={num(stats.booked)}
          sub="converted to bookings"
          icon={CalendarCheck}
          tone="success"
        />
        <KpiCard
          label="Conversion"
          value={pct(stats.conversion)}
          sub="your personal rate"
          icon={Sparkles}
          tone="accent"
        />
        <KpiCard
          label="Booked Amount"
          value={sar(stats.revenue, true)}
          sub="your booked revenue"
          icon={CalendarCheck}
        />
      </div>

      {priority.length > 0 && (
        <Card className="border-accent/40 bg-accent/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <AlertTriangle className="text-accent size-4" />
              Needs attention today
              <Badge variant="secondary" className="ml-1">
                {priority.length}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {priority.slice(0, 6).map((f) => (
              <button
                key={f.id}
                onClick={() => setOpenLead(f.leadId)}
                className="bg-background hover:border-accent/50 flex items-center gap-3 rounded-lg border px-3 py-2 text-left"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{f.lead.customerName}</p>
                  <p className="text-muted-foreground truncate text-xs">{f.note}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <StatusBadge status={f.lead.status} />
                  <span
                    className={
                      f.bucket === "overdue"
                        ? "text-destructive text-[11px] font-medium"
                        : "text-muted-foreground text-[11px]"
                    }
                  >
                    {relativeTime(f.dueAt)}
                  </span>
                </div>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      <LeadsTable leads={leads} onOpenLead={setOpenLead} showAgent={false} />

      <LeadDetailSheet leadId={openLead} onOpenChange={(v) => !v && setOpenLead(null)} />
      <LeadFormDialog open={createOpen} onOpenChange={setCreateOpen} selfEntry />
    </div>
  )
}
