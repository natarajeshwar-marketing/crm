import { useEffect, useState } from "react"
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
import { Textarea } from "@/components/ui/textarea"
import { DatePickerInput } from "@/components/common/date-picker-input"
import { SelectField } from "@/components/common/select-field"
import { METHOD_OPTIONS } from "@/data/options"
import { useApp, useCurrentUser } from "@/data/store"
import type { FollowUpMethod, Lead } from "@/data/types"
import { fmtDate, toDateInput } from "@/lib/format"

export function ScheduleFollowUpDialog({
  open,
  onOpenChange,
  lead,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  lead: Lead | null
}) {
  const me = useCurrentUser()
  const schedule = useApp((s) => s.scheduleFollowUp)
  const updateLead = useApp((s) => s.updateLead)
  const [date, setDate] = useState("")
  const [time, setTime] = useState("10:00")
  const [method, setMethod] = useState<FollowUpMethod>("whatsapp")
  const [note, setNote] = useState("")

  useEffect(() => {
    if (!open) return
    const d = new Date()
    d.setDate(d.getDate() + 2)
    setDate(toDateInput(d.toISOString()))
    setTime("10:00")
    setMethod("whatsapp")
    setNote("")
  }, [open])

  const submit = () => {
    if (!lead) return
    schedule({
      leadId: lead.id,
      agentId: lead.assignedAgentId ?? me.id,
      dueAt: new Date(`${date}T${time}:00`).toISOString(),
      method,
      note: note.trim() || "Follow-up",
    })
    if (lead.status === "new" || lead.status === "contacted") {
      updateLead(lead.id, { status: "followup" })
    }
    toast.success("Follow-up scheduled", {
      description: `${lead.customerName} — ${fmtDate(date)} at ${time}`,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Schedule follow-up</DialogTitle>
          <DialogDescription>
            {lead?.customerName} — a reminder is sent to the assigned agent when it becomes due.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="fdate">Date</Label>
            <DatePickerInput id="fdate" value={date} onChange={setDate} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ftime">Time</Label>
            <Input id="ftime" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Method</Label>
            <SelectField
              value={method}
              onValueChange={(v) => setMethod(v as FollowUpMethod)}
              options={METHOD_OPTIONS}
              className="w-full"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="fnote">What needs to happen?</Label>
            <Textarea
              id="fnote"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Share the maid profiles and confirm the start date"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit}>Schedule</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function CompleteFollowUpDialog({
  open,
  onOpenChange,
  followUpId,
  customerName,
  leadId,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  followUpId: string | null
  customerName: string
  leadId?: string | null
}) {
  const complete = useApp((s) => s.completeFollowUp)
  const followUps = useApp((s) => s.followUps)
  const [outcome, setOutcome] = useState("")
  const [isNoAnswer, setIsNoAnswer] = useState(false)

  // Count prior completed no-answer follow-ups
  const completedNoAnswers = leadId
    ? followUps.filter(
        (f) =>
          f.leadId === leadId &&
          f.status === "done" &&
          f.outcome?.toLowerCase().includes("no answer"),
      ).length
    : 0

  const attemptNumber = completedNoAnswers + 1

  useEffect(() => {
    if (open) {
      setOutcome("")
      setIsNoAnswer(false)
    }
  }, [open])

  const handleNoAnswerToggle = (checked: boolean) => {
    setIsNoAnswer(checked)
    if (checked && !outcome.trim()) {
      setOutcome(`No answer (Attempt ${attemptNumber} of 3)`)
    } else if (!checked && outcome.startsWith("No answer")) {
      setOutcome("")
    }
  }

  const submit = () => {
    if (!followUpId) return
    const text = outcome.trim() || (isNoAnswer ? `No answer (Attempt ${attemptNumber} of 3)` : "")
    if (!text) return

    const res = complete(followUpId, text, { noAnswer: isNoAnswer })
    if (res.leadLost) {
      toast.error(`${customerName} moved to Lost`, {
        description: "3 consecutive follow-ups were unanswered.",
      })
    } else if (res.nextFollowUpScheduled) {
      toast.warning(`Follow-up recorded (Attempt ${attemptNumber}/3)`, {
        description: "Customer did not answer. Next follow-up automatically scheduled in 2 days.",
      })
    } else {
      toast.success("Follow-up completed")
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark follow-up as done</DialogTitle>
          <DialogDescription>
            {customerName} — the outcome is added to the lead&apos;s remarks timeline.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
            <div>
              <p className="text-sm font-medium">Customer did not answer</p>
              <p className="text-muted-foreground text-xs">
                Attempt {attemptNumber} of 3. If unanswered 3 times, lead automatically moves to Lost.
              </p>
            </div>
            <Button
              type="button"
              variant={isNoAnswer ? "default" : "outline"}
              size="sm"
              onClick={() => handleNoAnswerToggle(!isNoAnswer)}
            >
              {isNoAnswer ? "Selected" : "No Answer"}
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="outcome">Outcome note</Label>
            <Textarea
              id="outcome"
              rows={3}
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="What was the result of this contact?"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!outcome.trim() && !isNoAnswer}
            onClick={submit}
          >
            Mark done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
