import * as AccordionPrimitive from "@radix-ui/react-accordion"
import * as React from "react"

import { cn } from "@/lib/utils"

const Accordion = AccordionPrimitive.Root
const AccordionItem = AccordionPrimitive.Item

/** The row to click. `group` lets an arrow inside it turn when it opens. */
function AccordionTrigger({ className, ...props }: React.ComponentProps<typeof AccordionPrimitive.Trigger>) {
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn("group flex flex-1 cursor-pointer items-center text-left outline-none", className)}
        {...props}
      />
    </AccordionPrimitive.Header>
  )
}

/** Radix measures the height, and the animation goes from 0 to exactly that. */
function AccordionContent({ className, ...props }: React.ComponentProps<typeof AccordionPrimitive.Content>) {
  return (
    <AccordionPrimitive.Content
      data-slot="accordion-content"
      className={cn("data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down overflow-hidden", className)}
      {...props}
    />
  )
}

export { Accordion, AccordionContent, AccordionItem, AccordionTrigger }
