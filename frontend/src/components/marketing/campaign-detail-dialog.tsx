import { useEffect, useMemo, useState } from "react"
import {
  CalendarRange,
  Coins,
  Edit2,
  Plus,
  ShieldCheck,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { SelectField } from "@/components/common/select-field"
import { StatusBadge } from "@/components/common/status-badge"
import { useApp } from "@/data/store"
import { computeBookedRevenue } from "@/data/selectors"
import { useChannelOptions } from "@/data/options"
import { fmtDate, num, sar } from "@/lib/format"
import type { MarketingSpend } from "@/data/types"
import { SpendDialog } from "@/pages/marketing"

export interface CampaignDetailDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  campaignName: string | null
  onCampaignUpdated?: (newName: string) => void
  onCampaignDeleted?: () => void
}

export function CampaignDetailDialog({
  open,
  onOpenChange,
  campaignName,
  onCampaignUpdated,
  onCampaignDeleted,
}: CampaignDetailDialogProps) {
  const allSpend = useApp((s) => s.marketingSpend)
  const leads = useApp((s) => s.leads)
  const bookings = useApp((s) => s.bookings)
  const updateCampaign = useApp((s) => s.updateCampaign)
  const deleteCampaign = useApp((s) => s.deleteCampaign)
  const upsertSpend = useApp((s) => s.upsertSpend)
  const deleteSpend = useApp((s) => s.deleteSpend)

  const channelOptions = useChannelOptions()

  const campaignNameTrimmed = (campaignName || "").trim()

  // Campaign spend entries
  const campaignSpend = useMemo(() => {
    if (!campaignNameTrimmed) return []
    return allSpend
      .filter((s) => s.campaign.trim().toLowerCase() === campaignNameTrimmed.toLowerCase())
      .sort((a, b) => {
        const da = a.startDate || a.month
        const db = b.startDate || b.month
        return db.localeCompare(da)
      })
  }, [allSpend, campaignNameTrimmed])

  // Attributed leads
  const campaignLeads = useMemo(() => {
    if (!campaignNameTrimmed) return []
    return leads
      .filter((l) => l.campaign && l.campaign.trim().toLowerCase() === campaignNameTrimmed.toLowerCase())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [leads, campaignNameTrimmed])

  const leadIds = useMemo(() => new Set(campaignLeads.map((l) => l.id)), [campaignLeads])
  const campaignBookings = useMemo(
    () => bookings.filter((b) => leadIds.has(b.leadId) && b.status !== "cancelled"),
    [bookings, leadIds],
  )

  // Overall metrics
  const totalSpend = useMemo(
    () => campaignSpend.reduce((sum, s) => sum + s.amountSar, 0),
    [campaignSpend],
  )
  const totalLeads = campaignLeads.length
  const totalBookings = campaignBookings.length
  const totalRevenue = useMemo(
    () => computeBookedRevenue(campaignLeads, campaignBookings),
    [campaignLeads, campaignBookings],
  )
  const cpl = totalLeads ? totalSpend / totalLeads : 0
  const roi = totalSpend ? totalRevenue / totalSpend : 0

  // Editing form states
  const [name, setName] = useState("")
  const [channel, setChannel] = useState("")
  const [saving, setSaving] = useState(false)

  // Subdialogs
  const [spendDialogOpen, setSpendDialogOpen] = useState(false)
  const [editingSpend, setEditingSpend] = useState<MarketingSpend | null>(null)
  const [deletingSpend, setDeletingSpend] = useState<MarketingSpend | null>(null)
  const [confirmDeleteCampaign, setConfirmDeleteCampaign] = useState(false)
  const [deletingCampaignRunning, setDeletingCampaignRunning] = useState(false)

  // Reset form when dialog opens or campaignName changes
  useEffect(() => {
    if (!open || !campaignNameTrimmed) return
    setName(campaignNameTrimmed)
    const existingChannel = campaignSpend[0]?.channel || channelOptions[0]?.value || "Instagram Ads"
    setChannel(existingChannel)
  }, [open, campaignNameTrimmed, campaignSpend, channelOptions])

  const hasNameChanged = name.trim() !== campaignNameTrimmed
  const hasChannelChanged = campaignSpend[0]?.channel ? channel !== campaignSpend[0].channel : false
  const isDirty = (hasNameChanged || hasChannelChanged) && name.trim().length > 0

  const handleSaveCampaign = async () => {
    if (!name.trim()) {
      toast.error("Campaign name cannot be empty")
      return
    }
    setSaving(true)
    try {
      await updateCampaign(campaignNameTrimmed, name.trim(), channel)
      toast.success("Campaign updated successfully")
      onCampaignUpdated?.(name.trim())
    } catch {
      toast.error("Failed to update campaign")
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteCampaign = async () => {
    setDeletingCampaignRunning(true)
    try {
      await deleteCampaign(campaignNameTrimmed)
      toast.success(`Campaign "${campaignNameTrimmed}" deleted`)
      setConfirmDeleteCampaign(false)
      onCampaignDeleted?.()
      onOpenChange(false)
    } catch {
      toast.error("Failed to delete campaign")
    } finally {
      setDeletingCampaignRunning(false)
    }
  }

  if (!campaignNameTrimmed) return null

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="w-[95vw] sm:max-w-4xl lg:max-w-5xl max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0">
          {/* Header */}
          <DialogHeader className="px-6 py-5 border-b bg-muted/20 pb-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <DialogTitle className="text-xl font-bold tracking-tight">
                    {campaignNameTrimmed}
                  </DialogTitle>
                  <Badge variant="outline" className="text-xs font-semibold gap-1 px-2 py-0.5">
                    <ShieldCheck className="size-3 text-primary" /> Super Admin
                  </Badge>
                </div>
                <DialogDescription className="text-xs text-muted-foreground">
                  Review campaign metrics, edit campaign properties, manage spend records, or delete this campaign.
                </DialogDescription>
              </div>
              <Badge variant="secondary" className="text-xs font-medium px-2.5 py-1">
                {campaignSpend[0]?.channel || channel || "Ad Campaign"}
              </Badge>
            </div>

            {/* Quick Metrics Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 pt-4">
              <div className="rounded-xl border bg-card p-3.5 space-y-1 shadow-xs">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-medium">
                  <Wallet className="size-3.5 text-primary" />
                  <span>Total Spend</span>
                </div>
                <div className="text-lg font-bold tabular-nums">{sar(totalSpend)}</div>
              </div>

              <div className="rounded-xl border bg-card p-3.5 space-y-1 shadow-xs">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-medium">
                  <Target className="size-3.5 text-accent-foreground" />
                  <span>Leads (Booked)</span>
                </div>
                <div className="text-lg font-bold tabular-nums">
                  {num(totalLeads)}{" "}
                  <span className="text-xs text-muted-foreground font-normal">({num(totalBookings)} booked)</span>
                </div>
              </div>

              <div className="rounded-xl border bg-card p-3.5 space-y-1 shadow-xs">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-medium">
                  <Coins className="size-3.5" />
                  <span>Cost / Lead</span>
                </div>
                <div className="text-lg font-bold tabular-nums">{sar(cpl)}</div>
              </div>

              <div className="rounded-xl border bg-card p-3.5 space-y-1 shadow-xs">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-medium">
                  <TrendingUp className="size-3.5 text-success" />
                  <span>Revenue (ROI)</span>
                </div>
                <div className="text-lg font-bold tabular-nums">
                  {sar(totalRevenue, true)}{" "}
                  <span
                    className={`text-xs font-semibold ${
                      roi >= 3 ? "text-success" : roi >= 1 ? "text-foreground" : "text-destructive"
                    }`}
                  >
                    ({roi.toFixed(2)}×)
                  </span>
                </div>
              </div>
            </div>
          </DialogHeader>

          {/* Content Tabs */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <Tabs defaultValue="settings" className="space-y-5">
              <TabsList className="w-full sm:w-auto h-10 p-1 bg-muted/60 rounded-lg">
                <TabsTrigger value="settings" className="gap-1.5 px-4 py-1.5 text-xs font-semibold">
                  <Edit2 className="size-3.5" /> Edit Campaign
                </TabsTrigger>
                <TabsTrigger value="spend" className="gap-1.5 px-4 py-1.5 text-xs font-semibold">
                  <CalendarRange className="size-3.5" /> Spend Entries ({campaignSpend.length})
                </TabsTrigger>
                <TabsTrigger value="leads" className="gap-1.5 px-4 py-1.5 text-xs font-semibold">
                  <Target className="size-3.5" /> Leads ({campaignLeads.length})
                </TabsTrigger>
              </TabsList>

              {/* Settings / Edit Tab */}
              <TabsContent value="settings" className="space-y-6 pt-1">
                <div className="rounded-xl border p-5 space-y-5 bg-card shadow-xs">
                  <div>
                    <h3 className="text-sm font-semibold">Campaign Information</h3>
                    <p className="text-xs text-muted-foreground">
                      Edit the campaign title or primary acquisition channel.
                    </p>
                  </div>
                  <div className="grid gap-5 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="camp-name" className="text-xs font-medium">Campaign Name</Label>
                      <Input
                        id="camp-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Summer Promo 2026"
                        className="h-9"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Updating the name will synchronize across all associated spend records and leads.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="camp-channel" className="text-xs font-medium">Primary Channel</Label>
                      <SelectField
                        value={channel}
                        onValueChange={setChannel}
                        options={channelOptions}
                        placeholder="Select channel"
                        className="h-9"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        The advertising platform or acquisition channel for this campaign.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t">
                    <Button
                      size="sm"
                      onClick={handleSaveCampaign}
                      disabled={!isDirty || saving}
                      className="px-4"
                    >
                      {saving ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </div>

                {/* Danger Zone */}
                <div className="rounded-xl border border-destructive/25 bg-destructive/5 p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="space-y-1">
                      <h4 className="text-sm font-semibold text-destructive">Danger Zone</h4>
                      <p className="text-xs text-muted-foreground max-w-xl">
                        Permanently delete this campaign and all {campaignSpend.length} recorded spend entries.
                        Any attributed leads ({campaignLeads.length}) will have their campaign tag cleared.
                      </p>
                    </div>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setConfirmDeleteCampaign(true)}
                      className="shrink-0"
                    >
                      <Trash2 className="size-3.5 mr-1" /> Delete Campaign
                    </Button>
                  </div>
                </div>
              </TabsContent>

              {/* Spend Entries Tab */}
              <TabsContent value="spend" className="space-y-4 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">Marketing Spend Breakdown</h3>
                    <p className="text-xs text-muted-foreground">
                      Specific spend amounts recorded for date ranges under this campaign.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingSpend(null)
                      setSpendDialogOpen(true)
                    }}
                  >
                    <Plus className="size-3.5 mr-1" /> Add Spend
                  </Button>
                </div>

                <div className="rounded-xl border bg-card overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow>
                        <TableHead className="py-3 px-4">Date Range</TableHead>
                        <TableHead className="py-3 px-4">Notes</TableHead>
                        <TableHead className="py-3 px-4 text-right">Amount</TableHead>
                        <TableHead className="py-3 px-4 w-24 text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {campaignSpend.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center py-8 text-muted-foreground text-xs">
                            No spend entries logged for this campaign yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        campaignSpend.map((s) => {
                          const hasDates = Boolean(s.startDate)
                          const isSingleDay = s.startDate && s.endDate && s.startDate === s.endDate
                          const dateDisplay = hasDates
                            ? isSingleDay
                              ? fmtDate(s.startDate)
                              : `${fmtDate(s.startDate)} → ${fmtDate(s.endDate || s.startDate)}`
                            : s.month

                          return (
                            <TableRow key={s.id} className="hover:bg-muted/20">
                              <TableCell className="py-3 px-4 font-medium text-xs whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <CalendarRange className="size-3.5 text-muted-foreground shrink-0" />
                                  <span>{dateDisplay}</span>
                                </div>
                              </TableCell>
                              <TableCell className="py-3 px-4 text-xs text-muted-foreground max-w-[280px] truncate">
                                {s.notes || "—"}
                              </TableCell>
                              <TableCell className="py-3 px-4 text-right font-semibold tabular-nums text-xs">
                                {sar(s.amountSar)}
                              </TableCell>
                              <TableCell className="py-3 px-4 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7"
                                    onClick={() => {
                                      setEditingSpend(s)
                                      setSpendDialogOpen(true)
                                    }}
                                    title="Edit spend entry"
                                  >
                                    <Edit2 className="size-3.5" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="size-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                                    onClick={() => setDeletingSpend(s)}
                                    title="Delete spend entry"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              {/* Attributed Leads Tab */}
              <TabsContent value="leads" className="space-y-4 pt-1">
                <div>
                  <h3 className="text-sm font-semibold">Attributed Leads ({campaignLeads.length})</h3>
                  <p className="text-xs text-muted-foreground">
                    Leads created and tagged with this campaign.
                  </p>
                </div>

                <div className="rounded-xl border bg-card overflow-hidden max-h-[400px] overflow-y-auto">
                  <Table>
                    <TableHeader className="bg-muted/40 sticky top-0 z-10">
                      <TableRow>
                        <TableHead className="py-3 px-4">Lead Ref</TableHead>
                        <TableHead className="py-3 px-4">Customer</TableHead>
                        <TableHead className="py-3 px-4">Status</TableHead>
                        <TableHead className="py-3 px-4">Created</TableHead>
                        <TableHead className="py-3 px-4 text-right">Estimated Value</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {campaignLeads.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-muted-foreground text-xs">
                            No leads attributed to this campaign yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        campaignLeads.map((l) => (
                          <TableRow key={l.id} className="hover:bg-muted/20">
                            <TableCell className="py-3 px-4 font-semibold text-xs font-mono text-primary">
                              {l.ref}
                            </TableCell>
                            <TableCell className="py-3 px-4 text-xs">
                              <div className="font-medium text-foreground">{l.customerName}</div>
                              <div className="text-[11px] text-muted-foreground">{l.phone}</div>
                            </TableCell>
                            <TableCell className="py-3 px-4">
                              <StatusBadge status={l.status as any} />
                            </TableCell>
                            <TableCell className="py-3 px-4 text-xs text-muted-foreground">
                              {fmtDate(l.createdAt)}
                            </TableCell>
                            <TableCell className="py-3 px-4 text-right font-medium text-xs tabular-nums">
                              {sar(l.estimatedValue)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </DialogContent>
      </Dialog>

      {/* Spend Add / Edit Dialog */}
      <SpendDialog
        open={spendDialogOpen}
        onOpenChange={setSpendDialogOpen}
        entry={editingSpend}
        allSpend={allSpend}
        defaultCampaign={name || campaignNameTrimmed}
        defaultChannel={channel}
        onSave={(v) => {
          upsertSpend(v)
          toast.success(editingSpend ? "Spend entry updated" : "Spend entry added")
          setSpendDialogOpen(false)
        }}
      />

      {/* Spend Deletion Confirmation Dialog */}
      <AlertDialog
        open={!!deletingSpend}
        onOpenChange={(v) => !v && setDeletingSpend(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete spend entry?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this spend record of{" "}
              <strong className="text-foreground">{sar(deletingSpend?.amountSar ?? 0)}</strong> for{" "}
              <strong className="text-foreground">{campaignNameTrimmed}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deletingSpend) {
                  deleteSpend(deletingSpend.id)
                  toast.success("Spend entry removed")
                  setDeletingSpend(null)
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Campaign Deletion Confirmation Dialog */}
      <AlertDialog
        open={confirmDeleteCampaign}
        onOpenChange={setConfirmDeleteCampaign}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Campaign "{campaignNameTrimmed}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete this campaign?
              <ul className="list-disc pl-5 pt-2 space-y-1 text-xs text-muted-foreground">
                <li>All {campaignSpend.length} spend records for this campaign will be deleted.</li>
                <li>All {campaignLeads.length} leads tagged with this campaign will have their campaign tag cleared.</li>
              </ul>
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingCampaignRunning}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deletingCampaignRunning}
              onClick={handleDeleteCampaign}
            >
              {deletingCampaignRunning ? "Deleting..." : "Yes, Delete Campaign"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
