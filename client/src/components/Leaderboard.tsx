import type { LeaderboardRow } from '@krikbuzz/shared'
import { useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/auth/context'
import { FanAvatar } from '@/components/FanAvatar'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/** The server sends up to 50 fans. Show this many until "Show all" is pressed. */
const SHORT_LIST = 10
const COUNT_MS = 600

/** Gold, silver and bronze. The rank is always written inside, so the colour is only an extra. */
const MEDALS: Record<number, string> = {
  1: 'bg-six text-six-foreground',
  2: 'bg-[color-mix(in_srgb,var(--muted-foreground)_35%,var(--card))] text-foreground',
  3: 'bg-[color-mix(in_srgb,var(--six)_55%,var(--wicket))] text-six-foreground',
}

export function Leaderboard({ rows, failed }: { rows: LeaderboardRow[] | null; failed: boolean }) {
  const { user } = useAuth()
  const [showAll, setShowAll] = useState(false)
  const isMe = (row: LeaderboardRow) => row.userId === user?.id
  // A fan further down still sees their own row, below the short list.
  const visible = rows?.filter((row, i) => showAll || i < SHORT_LIST || isMe(row))

  return (
    <Panel title="Leaderboard" bodyClassName="@container p-2">
      {rows === null && failed && <p className="p-2 text-sm text-muted-foreground">Couldn’t load the leaderboard. Trying again…</p>}
      {rows === null && !failed && (
        <div className="grid gap-2 p-2">
          <p className="sr-only">Loading the leaderboard</p>
          {[1, 2, 3, 4, 5].map((row) => (
            <Skeleton key={row} className="h-10" />
          ))}
        </div>
      )}
      {rows?.length === 0 && (
        <p className="p-2 text-sm text-muted-foreground">No points yet. Predict the next over to get on the board.</p>
      )}
      {rows && rows.length > 0 && (
        <table className="w-full table-fixed text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="w-10 pb-1 font-normal">
                <span className="sr-only">Rank</span>
              </th>
              <th scope="col" className="pb-1 text-left font-normal">
                Fan
              </th>
              <th scope="col" className="w-12 pb-1 text-right font-normal">
                Exact
              </th>
              <th scope="col" className="w-14 pr-2 pb-1 text-right font-normal">
                Points
              </th>
            </tr>
          </thead>
          <tbody>
            {visible?.map((row) => (
              // Rows slide to their new place. layoutDependency: only when the board changes, not on every ball.
              <m.tr
                key={row.userId}
                layout="position"
                layoutDependency={rows}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className={cn('h-12', isMe(row) && 'bg-primary/10')}
              >
                <td className="rounded-l-md text-center">
                  <span
                    className={cn(
                      'inline-flex size-7 items-center justify-center rounded-full text-sm font-bold tabular-nums',
                      // Nobody has earned a medal before the first points.
                      row.points > 0 ? (MEDALS[row.rank] ?? 'text-muted-foreground') : 'text-muted-foreground',
                    )}
                  >
                    {row.rank}
                  </span>
                </td>
                <td>
                  <span className="flex items-center gap-2">
                    {/* No room for it next to the name on the narrowest phones. */}
                    <FanAvatar userId={row.userId} name={row.name} avatar={row.avatar} className="size-7 text-xs @max-[19rem]:hidden" />
                    <span className="truncate" title={row.name}>
                      {row.name}
                    </span>
                    {isMe(row) && (
                      <span className="shrink-0 rounded-sm bg-primary px-1.5 text-xs font-semibold text-primary-foreground">You</span>
                    )}
                  </span>
                </td>
                <td className="text-right text-muted-foreground tabular-nums">{row.exact}</td>
                <td className="rounded-r-md pr-2 text-right text-base font-bold tabular-nums">
                  <CountUp value={row.points} />
                </td>
              </m.tr>
            ))}
          </tbody>
        </table>
      )}
      {rows && rows.length > SHORT_LIST && (
        <Button variant="ghost" className="mt-1 w-full" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? `Show the top ${SHORT_LIST}` : `Show all ${rows.length}`}
        </Button>
      )}
      {user && rows && rows.length > 0 && !rows.some(isMe) && (
        <p className="p-2 text-xs text-muted-foreground">You’re not on this list yet. Good predictions will get you here.</p>
      )}
    </Panel>
  )
}

/** Counts from the old number to the new one, so a change catches the eye. */
function CountUp({ value }: { value: number }) {
  const reduceMotion = useReducedMotion()
  const [shown, setShown] = useState(value)
  const previous = useRef(value)

  useEffect(() => {
    const from = previous.current
    previous.current = value
    if (reduceMotion || from === value) {
      setShown(value)
      return
    }
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, Math.max(0, now - start) / COUNT_MS)
      setShown(Math.round(from + (value - from) * progress))
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value, reduceMotion])

  return shown
}
