import { cn } from "@/lib/utils"
import { useApp } from "@/data/store"
import type { BookingStatus, EntryType, LeadStatusKey } from "@/data/types"

export function StatusBadge({ status, className }: { status: LeadStatusKey; className?: string }) {
  const def = useApp((s) => s.statuses.find((x) => x.id === status))
  if (!def) return null
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
      style={{
        color: def.color,
        borderColor: `${def.color}40`,
        backgroundColor: `${def.color}14`,
      }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: def.color }} />
      {def.name}
    </span>
  )
}

const BOOKING_STYLES: Record<string, { label: string; color: string }> = {
  scheduled: { label: "Scheduled", color: "#2563EB" },
  rescheduled: { label: "Rescheduled", color: "#D97706" },
  cancelled: { label: "Cancelled", color: "#DC2626" },
  in_progress: { label: "In Progress", color: "#EF8421" },
  completed: { label: "Completed", color: "#16A34A" },
}

export function BookingStatusBadge({ status }: { status: BookingStatus | string }) {
  const s = BOOKING_STYLES[status] ?? { label: status, color: "#64748B" }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{ color: s.color, borderColor: `${s.color}40`, backgroundColor: `${s.color}14` }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: s.color }} />
      {s.label}
    </span>
  )
}

export function EntryTypeBadge({ type }: { type: EntryType }) {
  const self = type === "self_entered"
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        self
          ? "border-primary/20 bg-primary/8 text-primary"
          : "border-accent/30 bg-accent/10 text-accent-foreground/80",
      )}
    >
      {self ? "Self-entered" : "Assigned"}
    </span>
  )
}
