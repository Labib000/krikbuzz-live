import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import * as React from "react"

import { cn } from "@/lib/utils"

const TooltipProvider = TooltipPrimitive.Provider

interface Props extends Omit<React.ComponentProps<typeof TooltipPrimitive.Content>, "content"> {
  content: React.ReactNode
  /** The button or link it belongs to. It still needs an aria-label if it has no text. */
  children: React.ReactElement
}

/** A small label next to a button, for the mouse and the keyboard. */
function Tooltip({ content, children, className, ...props }: Props) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          data-slot="tooltip-content"
          sideOffset={6}
          className={cn(
            "bg-foreground text-background animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 z-50 rounded-md px-2.5 py-1.5 text-xs font-medium duration-150",
            className
          )}
          {...props}
        >
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

export { Tooltip, TooltipProvider }
