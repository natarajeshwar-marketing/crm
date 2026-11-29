import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { isSameDay, startOfDay } from "@/lib/format"

export interface DateRange {
  from?: Date
  to?: Date
}

export interface CalendarProps {
  mode?: "range" | "single"
  selected?: DateRange
  onSelect?: (range: DateRange | undefined) => void
  selectedDate?: Date
  onSelectDate?: (date: Date) => void
  numberOfMonths?: number
  defaultMonth?: Date
  className?: string
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]

function addMonths(date: Date, count: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + count, 1)
}

function getMonthGrid(year: number, month: number): Array<{ date: Date; outside: boolean }> {
  const firstOfMonth = new Date(year, month, 1)
  const startOffset = firstOfMonth.getDay()
  const startDate = new Date(year, month, 1 - startOffset)

  const cells: Array<{ date: Date; outside: boolean }> = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i)
    cells.push({
      date: d,
      outside: d.getMonth() !== month,
    })
  }
  return cells
}

function Calendar({
  mode = "range",
  selected,
  onSelect,
  selectedDate,
  onSelectDate,
  numberOfMonths = 2,
  defaultMonth,
  className,
}: CalendarProps) {
  const [baseMonth, setBaseMonth] = React.useState<Date>(() => {
    const anchor =
      mode === "single"
        ? (selectedDate ?? defaultMonth ?? new Date())
        : (selected?.to ?? selected?.from ?? defaultMonth ?? new Date())
    return new Date(anchor.getFullYear(), anchor.getMonth() - (numberOfMonths > 1 ? 1 : 0), 1)
  })
  const [hoverDate, setHoverDate] = React.useState<Date | null>(null)

  const today = React.useMemo(() => startOfDay(new Date()), [])

  const handleDayClick = (day: Date) => {
    const clicked = startOfDay(day)
    if (mode === "single") {
      onSelectDate?.(clicked)
      return
    }
    if (!selected?.from || (selected.from && selected.to)) {
      onSelect?.({ from: clicked, to: undefined })
      return
    }
    const fromTime = startOfDay(selected.from).getTime()
    if (clicked.getTime() < fromTime) {
      onSelect?.({ from: clicked, to: startOfDay(selected.from) })
    } else {
      onSelect?.({ from: startOfDay(selected.from), to: clicked })
    }
    setHoverDate(null)
  }

  const effectiveRange = React.useMemo(() => {
    if (mode === "single") {
      const single = selectedDate ? startOfDay(selectedDate) : undefined
      return { start: single, end: single }
    }
    const from = selected?.from ? startOfDay(selected.from) : undefined
    const to = selected?.to ? startOfDay(selected.to) : undefined
    if (from && !to && hoverDate) {
      const hovered = startOfDay(hoverDate)
      return hovered.getTime() < from.getTime()
        ? { start: hovered, end: from }
        : { start: from, end: hovered }
    }
    return { start: from, end: to }
  }, [mode, selectedDate, selected, hoverDate])

  const months = React.useMemo(
    () => Array.from({ length: numberOfMonths }, (_, i) => addMonths(baseMonth, i)),
    [baseMonth, numberOfMonths],
  )

  return (
    <div
      data-slot="calendar"
      className={cn("p-2 select-none", className)}
      onMouseLeave={() => setHoverDate(null)}
    >
      <div className="flex flex-col gap-4 sm:flex-row">
        {months.map((monthDate, idx) => {
          const year = monthDate.getFullYear()
          const month = monthDate.getMonth()
          const cells = getMonthGrid(year, month)
          const monthLabel = monthDate.toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
          })

          return (
            <div key={`${year}-${month}`} className="w-[244px] space-y-2.5">
              <div className="relative flex h-7 items-center justify-center">
                {idx === 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    className="absolute left-0 size-7"
                    onClick={() => setBaseMonth((m) => addMonths(m, -1))}
                    aria-label="Previous month"
                  >
                    <ChevronLeftIcon className="size-3.5" />
                  </Button>
                )}
                <div className="text-xs font-medium">{monthLabel}</div>
                {idx === months.length - 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    className="absolute right-0 size-7"
                    onClick={() => setBaseMonth((m) => addMonths(m, 1))}
                    aria-label="Next month"
                  >
                    <ChevronRightIcon className="size-3.5" />
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-7 text-center">
                {WEEKDAYS.map((wd) => (
                  <div
                    key={wd}
                    className="text-muted-foreground flex h-7 items-center justify-center text-[0.7rem] font-normal"
                  >
                    {wd}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-0.5">
                {cells.map(({ date, outside }) => {
                  if (outside) {
                    return <div key={date.toISOString()} className="h-8" aria-hidden="true" />
                  }

                  const t = startOfDay(date).getTime()
                  const start = effectiveRange.start?.getTime()
                  const end = effectiveRange.end?.getTime()

                  const isStart = start !== undefined && t === start
                  const isEnd = end !== undefined && t === end
                  const isMiddle =
                    start !== undefined && end !== undefined && t > start && t < end
                  const isToday = isSameDay(date, today)

                  return (
                    <div
                      key={date.toISOString()}
                      className={cn(
                        "relative flex h-8 items-center justify-center p-0 text-center text-xs",
                        isMiddle && "bg-accent/15 text-foreground",
                        isStart && end !== undefined && start !== end && "bg-accent/15 rounded-l-md",
                        isEnd && start !== undefined && start !== end && "bg-accent/15 rounded-r-md",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleDayClick(date)}
                        onMouseEnter={() => setHoverDate(date)}
                        className={cn(
                          "hover:bg-accent/20 hover:text-foreground focus-visible:ring-ring/50 inline-flex size-8 items-center justify-center rounded-md text-xs font-normal tabular-nums transition-colors outline-none focus-visible:ring-2",
                          isToday && !isStart && !isEnd && "bg-muted text-foreground font-semibold",
                          isMiddle && "rounded-none",
                          (isStart || isEnd) &&
                            "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground font-medium shadow-xs",
                        )}
                      >
                        {date.getDate()}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export { Calendar }
