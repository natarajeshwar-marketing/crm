import type { LucideIcon } from "lucide-react"
import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  trend,
  tone = "default",
  onClick,
}: {
  label: string
  value: string
  sub?: string
  icon: LucideIcon
  trend?: number
  tone?: "default" | "primary" | "accent" | "success" | "danger"
  onClick?: () => void
}) {
  const tones = {
    default: "bg-muted text-foreground",
    primary: "bg-primary/10 text-primary",
    accent: "bg-accent/15 text-accent",
    success: "bg-success/12 text-success",
    danger: "bg-destructive/12 text-destructive",
  }
  return (
    <Card
      onClick={onClick}
      className={cn(
        "gap-0 p-4 transition-shadow",
        onClick && "hover:border-primary/30 cursor-pointer hover:shadow-md",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {label}
        </span>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", tones[tone])}>
          <Icon className="size-4" />
        </span>
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
      <div className="mt-1 flex items-center gap-2">
        {trend !== undefined && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 text-xs font-medium",
              trend >= 0 ? "text-success" : "text-destructive",
            )}
          >
            {trend >= 0 ? (
              <ArrowUpRight className="size-3" />
            ) : (
              <ArrowDownRight className="size-3" />
            )}
            {Math.abs(trend).toFixed(1)}%
          </span>
        )}
        {sub && <span className="text-muted-foreground truncate text-xs">{sub}</span>}
      </div>
    </Card>
  )
}
