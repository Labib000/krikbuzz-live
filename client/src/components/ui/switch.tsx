import * as SwitchPrimitive from "@radix-ui/react-switch"
import * as React from "react"

import { cn } from "@/lib/utils"

function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "data-[state=checked]:bg-primary data-[state=unchecked]:bg-input focus-visible:ring-ring inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2 focus-visible:ring-offset-card forced-colors:border",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="dark:data-[state=checked]:bg-primary-foreground size-5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-5 forced-colors:bg-[ButtonText]"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
