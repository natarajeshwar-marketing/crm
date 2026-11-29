import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export interface SelectOption {
  value: string
  label: string
}

/**
 * Select + trigger + options in one call. Passing `items` to the Base UI root is
 * what makes the trigger show the option's label rather than its raw value.
 */
export function SelectField({
  value,
  onValueChange,
  options,
  placeholder,
  className,
  size = "default",
  disabled,
  icon,
  "aria-label": ariaLabel,
}: {
  value?: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  className?: string
  size?: "sm" | "default"
  disabled?: boolean
  icon?: React.ReactNode
  "aria-label"?: string
}) {
  return (
    <Select
      // Always controlled: `null` keeps the placeholder showing without React
      // warning about an uncontrolled-to-controlled switch on first selection.
      value={value ?? null}
      onValueChange={onValueChange}
      items={options}
      disabled={disabled}
    >
      <SelectTrigger size={size} className={className} aria-label={ariaLabel}>
        {icon}
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
