import type { BallMessage } from '@krikbuzz/shared'
import { ballLabel } from '@/lib/cricket'
import { cn } from '@/lib/utils'

export function BallBadge({ ball }: { ball: BallMessage }) {
  const { short, spoken } = ballLabel(ball)
  const isBoundary = ball.batRuns >= 4
  return (
    <span
      className={cn(
        'inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full px-2 text-sm font-semibold',
        ball.wicket && 'bg-destructive text-white',
        isBoundary && 'bg-primary text-primary-foreground',
        !ball.wicket && !isBoundary && 'bg-muted text-foreground',
      )}
    >
      <span aria-hidden="true">{short}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  )
}
