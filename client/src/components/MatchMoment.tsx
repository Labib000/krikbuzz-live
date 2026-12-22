import { Trophy } from 'lucide-react'
import type { Moment } from '@/lib/moments'
import { cn } from '@/lib/utils'

const STYLES: Record<Moment['kind'], string> = {
  wicket: 'bg-wicket text-wicket-foreground',
  six: 'bg-six text-six-foreground',
  innings: 'bg-primary text-primary-foreground',
}

/** A small card between the chat messages. */
export function MatchMoment({ moment: { kind, title, detail } }: { moment: Moment }) {
  return (
    <p className="mx-auto flex w-fit max-w-full items-center gap-2 rounded-2xl border bg-card py-1 pr-3 pl-1 text-xs shadow-xs">
      <span className={cn('flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-display font-semibold', STYLES[kind])}>
        {kind === 'innings' && <Trophy className="size-3" />}
        {title}
      </span>
      <span className="min-w-0 tabular-nums">{detail}</span>
    </p>
  )
}
