import type { BallMessage, MatchDetail } from '@krikbuzz/shared'
import { ArrowUp } from 'lucide-react'
import { type UIEvent, useRef, useState } from 'react'
import { BallBadge } from '@/components/BallBadge'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { inningsLabel } from '@/lib/cricket'
import { cn } from '@/lib/utils'

/** About 30 balls. Whole overs, so that no over is cut in half. */
const OVERS_PER_PAGE = 5

interface Over {
  innings: number
  over: number
  /** Newest first. */
  balls: BallMessage[]
}

export function BallFeed({ match, balls }: { match: MatchDetail | null; balls: BallMessage[] }) {
  const [oversShown, setOversShown] = useState(OVERS_PER_PAGE)
  // While someone reads further down the list, it stops at this ball, so new ones don't push the text away.
  const [pausedAt, setPausedAt] = useState<number | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const shownBalls = pausedAt === null ? balls : balls.filter((ball) => ball.seq <= pausedAt)
  const waiting = balls.length - shownBalls.length
  const overs = groupByOver(shownBalls)
  // The list may start in the middle of an over. Then we can't know how many runs that over had.
  const firstBall = balls[0]
  const startsMidway = firstBall !== undefined && !isFirstOfInnings(firstBall)

  // Only fires where the list has its own scrollbar: from tablet size up.
  function onScroll(event: UIEvent<HTMLDivElement>) {
    if (event.currentTarget.scrollTop < 8) setPausedAt(null)
    else if (pausedAt === null) setPausedAt(balls.at(-1)?.seq ?? null)
  }

  if (balls.length === 0) {
    const loading = !match || match.lastSeq > 0
    return (
      <Panel title="Ball-by-ball commentary">
        {loading ? <LoadingRows /> : <p className="text-muted-foreground">No balls yet. The first one is on its way.</p>}
      </Panel>
    )
  }

  return (
    <Panel title="Ball-by-ball commentary" className="relative" bodyClassName="p-0">
      {waiting > 0 && (
        <Button
          className="absolute top-25 left-1/2 z-20 -translate-x-1/2 rounded-full"
          onClick={() => {
            setPausedAt(null)
            listRef.current?.scrollTo({ top: 0 })
            // This button disappears now, so give its keyboard focus to the list.
            listRef.current?.focus({ preventScroll: true })
          }}
        >
          <ArrowUp /> {waiting} new {waiting === 1 ? 'ball' : 'balls'}
        </Button>
      )}
      {/* tabIndex lets keyboard users focus the list and scroll it with the arrow keys. */}
      <div
        ref={listRef}
        role="region"
        aria-label="Ball by ball list"
        tabIndex={0}
        onScroll={onScroll}
        // relative: otherwise the hidden screen reader texts inside stretch the whole page.
        className="relative rounded-b-lg outline-offset-0 md:max-h-[36rem] md:overflow-y-auto"
      >
        {overs.slice(0, oversShown).map((over, index) => {
          const newInnings = over.innings !== (overs[index - 1] ?? over).innings
          const cutOff = startsMidway && over.balls.at(-1) === firstBall
          return (
            <section key={`${over.innings}-${over.over}`}>
              {newInnings && (
                <h3 className="border-b px-4 pt-6 pb-2 font-display text-base font-semibold">{inningsLabel(over.innings)}</h3>
              )}
              <OverHeader over={over} cutOff={cutOff} />
              <ol>
                {over.balls.map((ball) => (
                  <BallRow key={ball.seq} ball={ball} />
                ))}
              </ol>
            </section>
          )
        })}
        {overs.length > oversShown && (
          <div className="p-4">
            <Button variant="outline" className="w-full" onClick={() => setOversShown(oversShown + OVERS_PER_PAGE)}>
              Show more balls
            </Button>
          </div>
        )}
      </div>
    </Panel>
  )
}

/** Only then do the ball's own figures make up the whole score. */
function isFirstOfInnings({ score, runs, isLegal }: BallMessage) {
  return score.runs === runs && score.legalBalls === (isLegal ? 1 : 0)
}

/** Splits the balls into overs, newest over first. */
function groupByOver(balls: BallMessage[]) {
  const overs: Over[] = []
  for (const ball of balls.toReversed()) {
    const current = overs.at(-1)
    if (current?.innings === ball.innings && current.over === ball.over) current.balls.push(ball)
    else overs.push({ innings: ball.innings, over: ball.over, balls: [ball] })
  }
  return overs
}

function OverHeader({ over, cutOff }: { over: Over; cutOff: boolean }) {
  const runs = over.balls.reduce((sum, ball) => sum + ball.runs, 0)
  const wickets = over.balls.filter((ball) => ball.wicket).length
  const { score } = over.balls[0]!
  return (
    <div className="flex items-baseline justify-between gap-3 border-b bg-muted px-4 py-2 text-sm tabular-nums md:sticky md:top-0 md:z-10">
      <h3 className="font-semibold">Over {over.over}</h3>
      <p className="flex items-baseline gap-3">
        {!cutOff && (
          <span className="text-muted-foreground">
            {runs} {runs === 1 ? 'run' : 'runs'}
            {wickets > 0 && `, ${wickets} ${wickets === 1 ? 'wicket' : 'wickets'}`}
          </span>
        )}
        <span className="text-base leading-none font-bold">
          <span className="sr-only">Score </span>
          {score.runs}/{score.wickets}
        </span>
      </p>
    </div>
  )
}

function BallRow({ ball }: { ball: BallMessage }) {
  const isBig = ball.wicket !== null || ball.batRuns >= 4
  // Cricket counts completed overs, so the 3rd ball of over 16 is "15.3". An extra has the number of the ball that replaces it.
  const position = `${ball.over - 1}.${ball.isLegal ? ball.legalBall : ball.legalBall + 1}`
  return (
    <li
      className={cn(
        'flex animate-in items-center gap-2 border-b px-4 py-2.5 duration-200 slide-in-from-top-2',
        ball.wicket && 'bg-wicket/10',
        ball.batRuns === 6 && 'bg-six/10',
        ball.batRuns === 4 && 'bg-four/10',
      )}
    >
      <span className="w-6 shrink-0 text-xs text-muted-foreground tabular-nums">{position}</span>
      <BallBadge ball={ball} />
      <p className={cn('min-w-0 flex-1 text-sm text-balance', isBig && 'text-base leading-snug font-semibold')}>{ball.commentary}</p>
      {ball.commentarySource === 'ai' && (
        <span className="shrink-0 text-xs text-muted-foreground">
          <span aria-hidden="true">AI</span>
          <span className="sr-only">Written by AI</span>
        </span>
      )}
    </li>
  )
}

function LoadingRows() {
  return (
    <div className="grid gap-4">
      <p className="sr-only">Loading the latest balls</p>
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <Skeleton key={n} className="h-9" />
      ))}
    </div>
  )
}
