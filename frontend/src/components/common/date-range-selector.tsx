import * as React from "react"
import { CalendarIcon, ChevronDownIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar, type DateRange } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import {
  presetDateInputValues,
  presetLabels,
  type DatePreset,
  type Filters,
} from "@/data/selectors"
import { fmtDate, formatDateYmd } from "@/lib/format"
import { cn } from "@/lib/utils"

const QUICK_PRESETS: Array<Exclude<DatePreset, "custom">> = [
  "today",
  "7d",
  "30d",
  "90d",
  "6m",
  "ytd",
  "all",
]

function parseYmd(ymd?: string): Date | undefined {
  if (!ymd) return undefined
  const d = new Date(`${ymd}T00:00:00`)
  return Number.isNaN(d.getTime()) ? undefined : d
}

interface DateRangeSelectorProps {
  value: Filters
  onChange: (patch: Partial<Filters>) => void
  className?: string
}

export function DateRangeSelector({ value, onChange, className }: DateRangeSelectorProps) {
  const [open, setOpen] = React.useState(false)

  const presetDates = presetDateInputValues(value.preset)
  const effectiveFrom = value.preset === "custom" ? (value.from ?? "") : presetDates.from
  const effectiveTo = value.preset === "custom" ? (value.to ?? "") : presetDates.to

  const selectedRange: DateRange = React.useMemo(
    () => ({
      from: parseYmd(effectiveFrom),
      to: parseYmd(effectiveTo),
    }),
    [effectiveFrom, effectiveTo],
  )

  const handlePresetChange = (preset: DatePreset) => {
    if (preset === "custom") {
      onChange({
        preset: "custom",
        from: effectiveFrom,
        to: effectiveTo,
      })
    } else {
      onChange({
        preset,
        from: "",
        to: "",
      })
    }
  }

  const handleCalendarSelect = (range: DateRange | undefined) => {
    const fromStr = range?.from ? formatDateYmd(range.from) : ""
    const toStr = range?.to ? formatDateYmd(range.to) : ""
    onChange({
      preset: "custom",
      from: fromStr,
      to: toStr,
    })
  }

  const rangeLabel = React.useMemo(() => {
    if (value.preset === "all") return "All time"
    if (effectiveFrom && effectiveTo) {
      if (effectiveFrom === effectiveTo) return fmtDate(effectiveFrom)
      return `${fmtDate(effectiveFrom)} – ${fmtDate(effectiveTo)}`
    }
    if (effectiveFrom) {
      return `From ${fmtDate(effectiveFrom)}`
    }
    if (effectiveTo) {
      return `Until ${fmtDate(effectiveTo)}`
    }
    return "Select date range"
  }, [value.preset, effectiveFrom, effectiveTo])

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              className="border-input dark:bg-input/30 dark:hover:bg-input/50 h-8 justify-between gap-2 px-2.5 text-sm font-normal"
              aria-label="Choose date range"
            />
          }
        >
          <CalendarIcon className="text-muted-foreground size-4 shrink-0" />
          <span className="truncate text-sm tabular-nums">{rangeLabel}</span>
          <ChevronDownIcon className="text-muted-foreground size-4 shrink-0" />
        </PopoverTrigger>

        <PopoverContent align="end" className="w-auto p-0">
          <div className="flex flex-col sm:flex-row">
            <div className="flex flex-row flex-wrap gap-1 border-b p-2 sm:w-36 sm:flex-col sm:border-r sm:border-b-0">
              <div className="text-muted-foreground hidden px-2 py-1 text-[11px] font-medium sm:block">
                Presets
              </div>
              {QUICK_PRESETS.map((p) => (
                <Button
                  key={p}
                  type="button"
                  variant={value.preset === p ? "secondary" : "ghost"}
                  size="sm"
                  className="justify-start text-xs font-normal"
                  onClick={() => {
                    handlePresetChange(p)
                    setOpen(false)
                  }}
                >
                  {presetLabels[p]}
                </Button>
              ))}
            </div>

            <div className="flex flex-col">
              <Calendar
                mode="range"
                selected={selectedRange}
                onSelect={handleCalendarSelect}
                numberOfMonths={2}
              />
              <Separator />
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="text-muted-foreground text-xs tabular-nums">{rangeLabel}</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      onChange({ preset: "today", from: "", to: "" })
                      setOpen(false)
                    }}
                  >
                    Reset
                  </Button>
                  <Button type="button" size="xs" onClick={() => setOpen(false)}>
                    Apply
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
