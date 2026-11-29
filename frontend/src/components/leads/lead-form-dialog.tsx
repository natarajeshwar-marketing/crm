import { useEffect, useMemo, useState } from "react"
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
import { SelectField } from "@/components/common/select-field"
import { useApp, useCurrentUser } from "@/data/store"
import { ZONES } from "@/data/taxonomy"
import {
  LEAD_TYPE_OPTIONS,
  useAgentOptions,
  useServiceOptions,
  useSourceOptions,
  useStatusOptions,
  useZoneOptions,
} from "@/data/options"
import type { Brand, Lead, LeadStatusKey, LeadType } from "@/data/types"

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  lead?: Lead | null
  /** Agent self-entry mode: the lead is auto-assigned to the logged-in agent. */
  selfEntry?: boolean
}

const empty = {
  customerName: "",
  phone: "",
  secondaryPhone: "",
  leadType: "marketing" as LeadType,
  campaign: "",
  sourceId: "whatsapp",
  serviceId: "maid",
  status: "new" as LeadStatusKey,
  assignedAgentId: "",
  brand: "MServe" as Brand,
  location: "",
  zone: ZONES[0],
  estimatedValue: 2500,
  note: "",
}

export function LeadFormDialog({ open, onOpenChange, lead, selfEntry }: Props) {
  const me = useCurrentUser()
  const remarks = useApp((s) => s.remarks)
  const createLead = useApp((s) => s.createLead)
  const updateLead = useApp((s) => s.updateLead)
  const addRemark = useApp((s) => s.addRemark)
  const marketingSpend = useApp((s) => s.marketingSpend)

  const runningCampaignOptions: Array<{ value: string; label: string }> = useMemo(
    () =>
      Array.from(new Set(marketingSpend.map((s) => s.campaign).filter(Boolean))).map((c) => ({
        value: c,
        label: c,
      })),
    [marketingSpend],
  )

  const agentOptions = useAgentOptions()
  const serviceOptions = useServiceOptions()
  const sourceOptions = useSourceOptions()
  const statusOptions = useStatusOptions()
  const zoneOptions = useZoneOptions()
  const defaultZone = zoneOptions[0]?.value ?? ZONES[0]
  const [form, setForm] = useState(empty)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (lead) {
      const latestRemark = useApp
        .getState()
        .remarks.filter((r) => r.leadId === lead.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      setForm({
        customerName: lead.customerName,
        phone: lead.phone,
        secondaryPhone: lead.secondaryPhone ?? "",
        leadType: lead.leadType ?? "marketing",
        campaign: lead.campaign ?? "",
        sourceId: lead.sourceId,
        serviceId: lead.serviceId,
        status: lead.status,
        assignedAgentId: lead.assignedAgentId ?? "",
        brand: lead.brand,
        location: lead.location,
        zone: lead.zone ?? defaultZone,
        estimatedValue: lead.estimatedValue,
        note: latestRemark?.text ?? "",
      })
    } else {
      setForm({
        ...empty,
        zone: defaultZone,
        assignedAgentId: selfEntry ? me.id : "",
        brand: me.role === "agent" ? me.brand : "MServe",
      })
    }
  }, [open, lead, selfEntry, me, defaultZone])

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  const submit = () => {
    if (!form.customerName.trim()) return setError("Customer name is required.")
    if (!form.phone.trim()) return setError("Phone number is required.")
    if (!form.leadType) return setError("Lead type is required.")
    if (form.leadType === "marketing" && !form.campaign.trim())
      return setError("Ad Campaign is required when Lead type is Marketing.")
    if (!form.sourceId) return setError("Lead source is required.")
    if (!form.serviceId) return setError("Service requested is required.")
    if (!form.status) return setError("Status is required.")
    if (!selfEntry && !form.assignedAgentId)
      return setError("Choose an agent to assign this lead to.")
    if (!form.location.trim()) return setError("Location is required.")
    if (!form.zone) return setError("Zone is required.")
    if (!form.note.trim()) return setError("Remarks are required.")

    if (lead) {
      updateLead(lead.id, {
        customerName: form.customerName.trim(),
        phone: form.phone.trim(),
        secondaryPhone: form.secondaryPhone.trim() || undefined,
        leadType: form.leadType,
        campaign: form.leadType === "marketing" ? form.campaign.trim() || null : null,
        sourceId: form.sourceId,
        serviceId: form.serviceId,
        status: form.status,
        assignedAgentId: form.assignedAgentId || null,
        brand: form.brand,
        location: form.location.trim(),
        zone: form.zone,
        estimatedValue: form.status === "booked" ? Number(form.estimatedValue) || 0 : 0,
      })
      const latestRemark = remarks
        .filter((r) => r.leadId === lead.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      if (form.note.trim() && form.note.trim() !== (latestRemark?.text ?? "")) {
        addRemark(lead.id, form.note.trim())
      }
      toast.success("Lead updated", { description: form.customerName })
    } else {
      const created = createLead({
        customerName: form.customerName.trim(),
        phone: form.phone.trim(),
        secondaryPhone: form.secondaryPhone.trim() || undefined,
        leadType: form.leadType,
        campaign: form.leadType === "marketing" ? form.campaign.trim() || null : null,
        sourceId: form.sourceId,
        serviceId: form.serviceId,
        status: form.status,
        assignedAgentId: selfEntry ? me.id : form.assignedAgentId,
        entryType: selfEntry ? "self_entered" : "supervisor_assigned",
        createdBy: me.id,
        brand: form.brand,
        location: form.location.trim(),
        zone: form.zone,
        estimatedValue: form.status === "booked" ? Number(form.estimatedValue) || 0 : 0,
      })
      if (form.note.trim()) addRemark(created.id, form.note.trim())
      toast.success(selfEntry ? "Lead logged" : "Lead created and assigned", {
        description: `${created.ref} · ${form.customerName}`,
      })
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] gap-4 overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {lead ? "Edit lead" : selfEntry ? "Log a new lead" : "Add lead"}
          </DialogTitle>
          <DialogDescription>
            {lead
              ? "Update the lead details. Status changes are recorded in the lead history."
              : selfEntry
                ? "Log a lead you just received on WhatsApp, a call or a referral. It is auto-assigned to you."
                : "Create a lead centrally and assign it directly to an agent."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="name">Customer name *</Label>
            <Input
              id="name"
              value={form.customerName}
              onChange={(e) => set("customerName", e.target.value)}
              placeholder="e.g. Khalid Al-Otaibi"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone number *</Label>
            <Input
              id="phone"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
              placeholder="+966 5X XXX XXXX"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Lead type *</Label>
            <SelectField
              value={form.leadType}
              onValueChange={(v) => set("leadType", v as LeadType)}
              options={LEAD_TYPE_OPTIONS}
              className="w-full"
            />
          </div>
          {form.leadType === "marketing" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="campaign">Ad Campaign *</Label>
                <span className="text-muted-foreground text-xs">For Marketing ROI tracking</span>
              </div>
              <SelectField
                value={form.campaign || undefined}
                onValueChange={(v) => set("campaign", v)}
                options={
                  form.campaign && !runningCampaignOptions.some((c) => c.value === form.campaign)
                    ? [{ value: form.campaign, label: form.campaign }, ...runningCampaignOptions]
                    : runningCampaignOptions
                }
                placeholder={
                  runningCampaignOptions.length > 0
                    ? "Select campaign"
                    : "No campaigns in Marketing module yet"
                }
                className="w-full"
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Lead source *</Label>
            <SelectField
              value={form.sourceId}
              onValueChange={(v) => set("sourceId", v)}
              options={sourceOptions}
              className="w-full"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Service requested *</Label>
            <SelectField
              value={form.serviceId}
              onValueChange={(v) => set("serviceId", v)}
              options={serviceOptions}
              className="w-full"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Status *</Label>
            <SelectField
              value={form.status}
              onValueChange={(v) => set("status", v as LeadStatusKey)}
              options={statusOptions}
              className="w-full"
            />
          </div>

          {!selfEntry && (
            <div className="space-y-1.5">
              <Label>Assign to agent *</Label>
              <SelectField
                value={form.assignedAgentId || undefined}
                onValueChange={(v) => set("assignedAgentId", v)}
                options={agentOptions}
                placeholder="Select an agent"
                className="w-full"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="location">Location *</Label>
            <Input
              id="location"
              value={form.location}
              onChange={(e) => set("location", e.target.value)}
              placeholder="e.g. Al Olaya, Al Malqa"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Zone *</Label>
            <SelectField
              value={form.zone}
              onValueChange={(v) => set("zone", v)}
              options={
                form.zone && !zoneOptions.some((o) => o.value === form.zone)
                  ? [{ value: form.zone, label: form.zone }, ...zoneOptions]
                  : zoneOptions
              }
              className="w-full"
            />
          </div>

          {form.status === "booked" && (
            <div className="space-y-1.5">
              <Label htmlFor="value">Booking amount (SAR)</Label>
              <Input
                id="value"
                type="number"
                value={form.estimatedValue}
                onChange={(e) => set("estimatedValue", Number(e.target.value))}
              />
            </div>
          )}

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="note">Remarks *</Label>
            <Textarea
              id="note"
              rows={3}
              value={form.note}
              onChange={(e) => set("note", e.target.value)}
              placeholder="What did the customer ask for?"
            />
          </div>
        </div>

        {error && <p className="text-destructive text-sm">{error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit}>{lead ? "Save changes" : "Create lead"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
