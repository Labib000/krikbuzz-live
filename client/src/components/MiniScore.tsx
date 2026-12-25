import type { BallMessage, MatchDetail } from '@krikbuzz/shared'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { useEffect, useState } from 'react'
import { BallBadge } from '@/components/BallBadge'
import { TeamCrest } from '@/components/TeamCrest'
import type { ConnectionStatus } from '@/hooks/use-match-socket'
import { useMediaQuery } from '@/hooks/use-media-query'
import { situation, teamBatting } from '@/lib/cricket'
import { formatUpdated } from '@/lib/saved-match'
import { teamInfo } from '@/lib/teams'

const LAST_BALLS = 6

/**
 * A slim copy of the score under the header, shown once the scoreboard has scrolled away.
 * It only repeats what the scoreboard says, so it is hidden from screen readers.
 */
export function MiniScore({ match, balls, status }: { match: MatchDetail; balls: BallMessage[]; status: ConnectionStatus }) {
  const [visible, setVisible] = useState(false)
  const isTablet = useMediaQuery('(min-width: 48rem)')

  useEffect(() => {
    const scoreboard = document.getElementById('scoreboard')
    if (!scoreboard) return
    const observer = new IntersectionObserver(
      (entries) => setVisible(!entries.at(-1)?.isIntersecting),
      { rootMargin: '-120px 0px 0px 0px' }, // Out of view: only a strip is left, which the header and this bar cover.
    )
    observer.observe(scoreboard)
    return () => observer.disconnect()
  }, [])

  const lastBall = balls.at(-1)
  const score = lastBall?.score ?? match.score
  const team = teamBatting(match, lastBall?.innings ?? match.innings)
  const thisOver = balls.filter((ball) => ball.innings === lastBall?.innings && ball.over === lastBall.over)

  return (
    <AnimatePresence>
      {visible && (
        <m.div
          aria-hidden="true"
          className="dark fixed inset-x-0 top-(--header-height) z-30 border-b bg-background text-foreground"
          initial={{ y: '-100%' }}
          animate={{ y: 0 }}
          exit={{ y: '-100%' }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          <div className="mx-auto flex h-12 max-w-[90rem] items-center gap-3 px-4 whitespace-nowrap">
            <TeamCrest team={team} className="h-8" />
            <span className="font-display font-semibold max-md:hidden">{teamInfo(team).short}</span>
            <span className="font-display text-2xl leading-none font-bold">
              {score.runs}/{score.wickets}
            </span>
            <span className="text-sm text-muted-foreground tabular-nums">{score.overs} ov</span>
            <span className="ml-auto flex gap-1 max-md:hidden">
              {thisOver.slice(-LAST_BALLS).map((ball) => (
                <BallBadge key={ball.seq} ball={ball} size="sm" />
              ))}
            </span>
            <span className="min-w-0 truncate text-sm font-medium tabular-nums max-md:ml-auto">
              {status === 'reconnecting' && 'Reconnecting…'}
              {status === 'offline' && (lastBall ? `Offline, ${formatUpdated(lastBall.ts)}` : 'Offline')}
              {(status === 'live' || status === 'connecting') &&
                (situation(match, lastBall, !isTablet) ?? `Run rate ${score.runRate.toFixed(2)}`)}
            </span>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  )
}
