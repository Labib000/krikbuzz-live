import type { BallMessage } from '@krikbuzz/shared'
import { ballLabel } from '@/lib/cricket'
import { cn } from '@/lib/utils'

/** What happened on one ball: "W", "6", "4", "Wd"... The colour only repeats what the text says. */
export function BallBadge({ ball, size = 'default' }: { ball: BallMessage; size?: 'default' | 'sm' }) {
  const { short, spoken } = ballLabel(ball)
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-transparent font-display font-bold whitespace-nowrap',
        size === 'sm' ? 'h-7 min-w-7 px-1.5 text-sm' : 'h-9 min-w-9 px-1.5 text-lg',
        outcomeColours(ball),
      )}
    >
      <span aria-hidden="true">{short}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  )
}

function outcomeColours(ball: BallMessage) {
  if (ball.wicket) return 'bg-wicket text-wicket-foreground'
  if (ball.batRuns === 6) return 'bg-six text-six-foreground'
  if (ball.batRuns === 4) return 'bg-four text-four-foreground'
  if (ball.extraType) return 'border-input text-foreground'
  if (ball.runs === 0) return 'bg-muted/50 text-muted-foreground'
  return 'bg-muted text-foreground'
}
