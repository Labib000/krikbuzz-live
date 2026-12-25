import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"
import * as React from "react"

import { cn } from "@/lib/utils"

interface Props<Value extends string> {
  value: Value
  onChange: (value: Value) => void
  label: string
  options: { value: Value; label: React.ReactNode }[]
  className?: string
}

/** A row of buttons of which exactly one is on. The arrow keys move between them. */
function ToggleGroup<Value extends string>({ value, onChange, label, options, className }: Props<Value>) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      data-slot="toggle-group"
      aria-label={label}
      value={value}
      // Empty when the active one is clicked again. One must always be on, so ignore that.
      onValueChange={(next) => next && onChange(next as Value)}
      className={cn("bg-muted flex gap-1 rounded-lg p-1", className)}
    >
      {options.map((option) => (
        <ToggleGroupPrimitive.Item
          key={option.value}
          value={option.value}
          data-slot="toggle-group-item"
          className="text-muted-foreground hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground dark:data-[state=on]:bg-input/50 focus-visible:ring-ring flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md px-3 max-[24rem]:px-1.5 max-[24rem]:text-xs font-display text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] data-[state=on]:shadow-sm forced-colors:data-[state=on]:border"
        >
          {option.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  )
}

export { ToggleGroup }
