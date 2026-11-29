import { RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DateRangeSelector } from "@/components/common/date-range-selector"
import { SelectField } from "@/components/common/select-field"
import { useCurrentUser } from "@/data/store"
import {
  useAgentOptions,
  useServiceOptions,
  useSourceOptions,
  useStatusOptions,
} from "@/data/options"
import { defaultFilters, type Filters } from "@/data/selectors"
import { cn } from "@/lib/utils"

interface Props {
  value: Filters
  onChange: (f: Filters) => void
  show?: Array<"date" | "agent" | "service" | "source" | "brand" | "status">
  prefix?: React.ReactNode
  children?: React.ReactNode
  className?: string
}

export function FilterBar({
  value,
  onChange,
  show = ["date", "agent", "service", "source"],
  prefix,
  children,
  className,
}: Props) {
  const me = useCurrentUser()
  const agentOptions = useAgentOptions("All agents")
  const serviceOptions = useServiceOptions("All services")
  const sourceOptions = useSourceOptions("All sources")
  const statusOptions = useStatusOptions("All statuses")
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch })
  const dirty =
    value.preset !== defaultFilters.preset ||
    Boolean(value.from) ||
    Boolean(value.to) ||
    value.agentId !== defaultFilters.agentId ||
    value.serviceId !== defaultFilters.serviceId ||
    value.sourceId !== defaultFilters.sourceId ||
    value.brand !== defaultFilters.brand ||
    value.status !== defaultFilters.status

  return (
    <div className={cn("flex w-full flex-wrap items-center justify-between gap-2", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {prefix}

        {show.includes("agent") && me.role !== "agent" && (
          <SelectField
            value={value.agentId}
            onValueChange={(v) => set({ agentId: v })}
            options={agentOptions}
            className="w-[160px]"
            aria-label="Agent"
          />
        )}

        {show.includes("service") && (
          <SelectField
            value={value.serviceId}
            onValueChange={(v) => set({ serviceId: v })}
            options={serviceOptions}
            className="w-[150px]"
            aria-label="Service"
          />
        )}

        {show.includes("source") && (
          <SelectField
            value={value.sourceId}
            onValueChange={(v) => set({ sourceId: v })}
            options={sourceOptions}
            className="w-[150px]"
            aria-label="Lead source"
          />
        )}

        {show.includes("status") && (
          <SelectField
            value={value.status}
            onValueChange={(v) => set({ status: v })}
            options={statusOptions}
            className="w-[150px]"
            aria-label="Status"
          />
        )}

        {children}

        {dirty && (
          <Button variant="ghost" onClick={() => onChange(defaultFilters)}>
            <RotateCcw className="size-3.5" /> Reset
          </Button>
        )}
      </div>

      {show.includes("date") && (
        <DateRangeSelector value={value} onChange={set} className="sm:ml-auto" />
      )}
    </div>
  )
}
