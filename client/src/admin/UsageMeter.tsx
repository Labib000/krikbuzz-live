import { usage } from '@/admin/usage'
import { cn } from '@/lib/utils'

interface Props {
  used: number
  limit: number
  /** Leave the name out where the number next to it already says everything. Then screen readers skip the bar. */
  label?: string
}

/** How much of a limit is gone. Green, then yellow, then red. */
export function UsageMeter({ used, limit, label }: Props) {
  const { share, isUsedUp, isNearly } = usage(used, limit)
  const colour = isUsedUp ? 'bg-wicket' : isNearly ? 'bg-six' : 'bg-primary'
  const track = isUsedUp ? 'bg-wicket/20' : isNearly ? 'bg-six/20' : 'bg-primary/15'
  const aria = label
    ? { role: 'meter', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': limit, 'aria-valuenow': used, 'aria-valuetext': `${used} of ${limit} calls` }
    : { 'aria-hidden': true }
  return (
    <div {...aria} className={cn('h-2 overflow-hidden rounded-full forced-colors:border', track)}>
      <div style={{ width: `${share * 100}%` }} className={cn('h-full rounded-full transition-[width] duration-700 ease-out starting:w-0! forced-colors:bg-[Highlight]', colour)} />
    </div>
  )
}
