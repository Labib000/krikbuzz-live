import type { PickPoint } from '@krikbuzz/shared'
import { plural } from '@/admin/plural'

const percent = (part: number, all: number) => (all === 0 ? 0 : Math.round((part / all) * 100))

/** Which run buckets fans choose. Three plain bars with their numbers, so nothing is hidden behind a hover. */
export function PicksChart({ picks }: { picks: PickPoint[] }) {
  const all = picks.reduce((sum, { picks }) => sum + picks, 0)
  if (all === 0) return <p className="py-10 text-center text-sm text-muted-foreground">No predictions in the last 7 days.</p>
  return (
    <ul className="grid gap-x-8 gap-y-5 md:grid-cols-3">
      {picks.map(({ bucket, picks, exact }) => (
        <li key={bucket} className="grid gap-2">
          <p className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{bucket.replace('-', '–')} runs</span>
            <span className="font-semibold tabular-nums">{percent(picks, all)}%</span>
          </p>
          <div aria-hidden="true" className="h-3 overflow-hidden rounded-r-sm bg-primary/12 forced-colors:border">
            <div
              style={{ width: `${(picks / all) * 100}%` }}
              className="h-full rounded-r-sm bg-primary transition-[width] duration-700 ease-out starting:w-0! forced-colors:bg-[Highlight]"
            />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {plural(picks, 'prediction')}, {exact.toLocaleString()} exactly right
          </p>
        </li>
      ))}
    </ul>
  )
}
