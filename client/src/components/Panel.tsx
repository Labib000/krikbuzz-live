import { type ReactNode, useId } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  title: string
  /** Shown at the right end of the title row. */
  aside?: ReactNode
  className?: string
  /** For the area below the title, e.g. to make it scroll. */
  bodyClassName?: string
  children: ReactNode
}

/** The frame around every section of the page, so they all share one title style and spacing. */
export function Panel({ title, aside, className, bodyClassName, children }: Props) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex min-w-0 flex-col rounded-lg border bg-card text-card-foreground', className)}
    >
      <div className="flex min-h-12 items-center justify-between gap-3 border-b px-4 py-2">
        <h2 id={titleId} className="font-display text-lg font-semibold tracking-wide">
          {title}
        </h2>
        {aside}
      </div>
      <div className={cn('min-h-0 flex-1 p-4', bodyClassName)}>{children}</div>
    </section>
  )
}
