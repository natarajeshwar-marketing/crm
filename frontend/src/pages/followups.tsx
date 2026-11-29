import { useMemo, useState } from "react"
import {
  AlarmClock,
  BellRing,
  CalendarClock,
  Check,
  CheckCheck,
  MessageSquare,
  Phone,
  Timer,
  MapPin,
} from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/common/page-header"
import { KpiCard } from "@/components/common/kpi-card"
import { EmptyState } from "@/components/common/empty-state"
import { StatusBadge } from "@/components/common/status-badge"
import { AgentCell } from "@/components/common/agent-avatar"
import { LeadDetailSheet } from "@/components/leads/lead-detail-sheet"
import { CompleteFollowUpDialog } from "@/components/followups/followup-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SelectField } from "@/components/common/select-field"
import { useAgentOptions } from "@/data/options"
import { useApp, useCurrentUser } from "@/data/store"
import { useFollowUpQueue, type Bucket, type FollowUpRow } from "@/data/selectors"
import { fmtDateTime, num, relativeTime } from "@/lib/format"
import { cn } from "@/lib/utils"

const METHOD_ICON = { call: Phone, whatsapp: MessageSquare, visit: MapPin }

const SNOOZE_OPTIONS = [
  { value: "1", label: "Tomorrow" },
  { value: "2", label: "In 2 days" },
  { value: "7", label: "Next week" },
]

export default function FollowUpsPage() {
  const me = useCurrentUser()
  const agentOptions = useAgentOptions("All agents", false)
  const snooze = useApp((s) => s.snoozeFollowUp)
  const queue = useFollowUpQueue()
  const [tab, setTab] = useState<Bucket>("overdue")
  const [userPickedTab, setUserPickedTab] = useState(false)
  const [agent, setAgent] = useState("all")
  const [openLead, setOpenLead] = useState<string | null>(null)
  const [completing, setCompleting] = useState<FollowUpRow | null>(null)

  const scoped = useMemo(
    () => queue.filter((f) => (agent === "all" ? true : f.agentId === agent)),
    [queue, agent],
  )

  const buckets = useMemo(
    () => ({
      overdue: scoped.filter((f) => f.bucket === "overdue"),
      today: scoped.filter((f) => f.bucket === "today"),
      upcoming: scoped.filter((f) => f.bucket === "upcoming"),
      done: scoped.filter((f) => f.bucket === "done").slice(0, 40),
    }),
    [scoped],
  )

  const activeTab: Bucket = useMemo(() => {
    if (userPickedTab || buckets[tab].length > 0) return tab
    const firstNonEmpty = (["overdue", "today", "upcoming", "done"] as Bucket[]).find(
      (b) => buckets[b].length > 0,
    )
    return firstNonEmpty ?? tab
  }, [userPickedTab, tab, buckets])

  const selectTab = (next: Bucket) => {
    setUserPickedTab(true)
    setTab(next)
  }

  const snoozeBy = (id: string, days: number) => {
    const d = new Date()
    d.setDate(d.getDate() + days)
    d.setHours(10, 0, 0, 0)
    snooze(id, d.toISOString())
    toast.success(days === 1 ? "Snoozed to tomorrow" : `Snoozed ${days} days`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Follow-ups"
        description={
          me.role === "agent"
            ? "Your follow-up queue, organised by urgency rather than status — clear the overdue column first."
            : "Company-wide follow-up discipline. Filter by agent to spot anyone falling behind."
        }
        actions={
          me.role !== "agent" && (
            <SelectField
              value={agent}
              onValueChange={setAgent}
              options={agentOptions}
              className="w-[180px]"
              aria-label="Agent"
            />
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Overdue"
          value={num(buckets.overdue.length)}
          sub="past their due date"
          icon={AlarmClock}
          tone={buckets.overdue.length ? "danger" : "default"}
          onClick={() => selectTab("overdue")}
        />
        <KpiCard
          label="Due Today"
          value={num(buckets.today.length)}
          icon={BellRing}
          tone="accent"
          onClick={() => selectTab("today")}
        />
        <KpiCard
          label="Upcoming"
          value={num(buckets.upcoming.length)}
          sub="scheduled ahead"
          icon={CalendarClock}
          tone="primary"
          onClick={() => selectTab("upcoming")}
        />
        <KpiCard
          label="Completed"
          value={num(scoped.filter((f) => f.bucket === "done").length)}
          sub="all time"
          icon={CheckCheck}
          tone="success"
          onClick={() => selectTab("done")}
        />
      </div>

      <Tabs value={activeTab} onValueChange={(v) => selectTab(v as Bucket)}>
        <TabsList>
          <TabsTrigger value="overdue" className="gap-1.5">
            Overdue
            {buckets.overdue.length > 0 && (
              <Badge variant="destructive" className="h-4 px-1 text-[10px]">
                {buckets.overdue.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="today" className="gap-1.5">
            Due Today
            {buckets.today.length > 0 && (
              <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                {buckets.today.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="upcoming" className="gap-1.5">
            Upcoming
            {buckets.upcoming.length > 0 && (
              <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                {buckets.upcoming.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="done" className="gap-1.5">
            Completed
            {buckets.done.length > 0 && (
              <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                {buckets.done.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {(["overdue", "today", "upcoming", "done"] as Bucket[]).map((b) => (
          <TabsContent key={b} value={b} className="mt-4 space-y-2">
            {buckets[b].map((f) => (
              <FollowUpRowCard
                key={f.id}
                row={f}
                showAgent={me.role !== "agent"}
                onOpen={() => setOpenLead(f.leadId)}
                onComplete={() => setCompleting(f)}
                onSnooze={snoozeBy}
              />
            ))}
            {buckets[b].length === 0 && (
              <Card>
                <EmptyState
                  icon={b === "overdue" ? CheckCheck : Timer}
                  title={
                    b === "overdue"
                      ? "Nothing overdue — the queue is clean"
                      : b === "today"
                        ? "Nothing due today"
                        : b === "upcoming"
                          ? "No upcoming follow-ups scheduled"
                          : "No completed follow-ups yet"
                  }
                  description={
                    b === "upcoming"
                      ? "Schedule one from any lead's detail panel to keep it warm."
                      : undefined
                  }
                />
              </Card>
            )}
          </TabsContent>
        ))}
      </Tabs>

      <LeadDetailSheet leadId={openLead} onOpenChange={(v) => !v && setOpenLead(null)} />
      <CompleteFollowUpDialog
        open={!!completing}
        onOpenChange={(v) => !v && setCompleting(null)}
        followUpId={completing?.id ?? null}
        customerName={completing?.lead.customerName ?? ""}
        leadId={completing?.leadId ?? null}
      />
    </div>
  )
}

function FollowUpRowCard({
  row,
  showAgent,
  onOpen,
  onComplete,
  onSnooze,
}: {
  row: FollowUpRow
  showAgent: boolean
  onOpen: () => void
  onComplete: () => void
  onSnooze: (id: string, days: number) => void
}) {
  const Icon = METHOD_ICON[row.method]
  const isOverdue = row.bucket === "overdue"
  const isDone = row.bucket === "done"

  return (
    <Card
      className={cn(
        "flex flex-row flex-wrap items-center gap-3 px-4 py-3",
        isOverdue && "border-destructive/30 bg-destructive/[0.03]",
      )}
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-lg",
          isOverdue ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground",
          isDone && "bg-success/10 text-success",
        )}
      >
        <Icon className="size-4" />
      </span>

      <button onClick={onOpen} className="min-w-[160px] flex-1 text-left">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{row.lead.customerName}</span>
          <StatusBadge status={row.lead.status} />
        </div>
        <p className="text-muted-foreground truncate text-xs">
          {row.note}
          {row.outcome && ` — ${row.outcome}`}
        </p>
      </button>

      {showAgent && (
        <div className="hidden shrink-0 items-center sm:flex">
          <AgentCell agentId={row.agentId} />
        </div>
      )}

      <div className="shrink-0 text-right">
        <p
          className={cn(
            "text-xs font-medium",
            isOverdue ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {isDone ? "Completed" : relativeTime(row.dueAt)}
        </p>
        <p className="text-muted-foreground text-[11px]">{fmtDateTime(row.dueAt)}</p>
      </div>

      {!isDone && (
        <div className="flex shrink-0 items-center gap-1.5">
          <SelectField
            size="sm"
            className="w-[108px]"
            placeholder="Snooze"
            options={SNOOZE_OPTIONS}
            onValueChange={(v) => onSnooze(row.id, Number(v))}
          />
          <Button size="sm" onClick={onComplete}>
            <Check className="size-3.5" /> Done
          </Button>
        </div>
      )}
    </Card>
  )
}
