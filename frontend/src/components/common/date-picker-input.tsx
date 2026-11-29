import * as React from "react"
import { CalendarIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatDateDmy, formatDateYmd, parseDateFlexible } from "@/lib/format"
import { cn } from "@/lib/utils"

interface DatePickerInputProps {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

export function DatePickerInput({
  id,
  value,
  onChange,
  placeholder = "DD-MM-YYYY",
  className,
}: DatePickerInputProps) {
  const [open, setOpen] = React.useState(false)

  const selectedDate = React.useMemo(() => parseDateFlexible(value) ?? undefined, [value])
  const formattedFromValue = selectedDate ? formatDateDmy(selectedDate) : value

  const [draftText, setDraftText] = React.useState<string | null>(null)
  const displayValue = draftText ?? formattedFromValue

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    setDraftText(raw)
    if (/^\d{2}-\d{2}-\d{4}$/.test(raw.trim())) {
      const parsed = parseDateFlexible(raw.trim())
      if (parsed) {
        onChange(formatDateYmd(parsed))
      }
    }
  }

  const handleBlur = () => {
    if (draftText !== null) {
      const parsed = parseDateFlexible(draftText)
      if (parsed) {
        onChange(formatDateYmd(parsed))
      }
      setDraftText(null)
    }
  }

  return (
    <div className={cn("relative flex items-center", className)}>
      <Input
        id={id}
        type="text"
        value={displayValue}
        onChange={handleInputChange}
        onBlur={handleBlur}
        placeholder={placeholder}
        className="pr-9 font-mono text-xs sm:text-sm"
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-foreground absolute right-1 size-6"
              aria-label="Open calendar"
            />
          }
        >
          <CalendarIcon className="size-3.5" />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-auto p-1">
          <Calendar
            mode="single"
            numberOfMonths={1}
            selectedDate={selectedDate}
            onSelectDate={(date) => {
              setDraftText(null)
              onChange(formatDateYmd(date))
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
