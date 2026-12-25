import type { BallMessage, MatchDetail, Score } from '@krikbuzz/shared'
import { WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { BallBadge } from '@/components/BallBadge'
import { Celebration } from '@/components/Celebration'
import { RollingNumber } from '@/components/RollingNumber'
import { ScoreAnnouncer } from '@/components/ScoreAnnouncer'
import { TeamCrest } from '@/components/TeamCrest'
import type { ConnectionStatus } from '@/hooks/use-match-socket'
import { endsInnings, inningsLabel, situation, teamBatting } from '@/lib/cricket'
import { teamInfo } from '@/lib/teams'

interface Props {
  match: MatchDetail
  balls: BallMessage[]
  liveBalls: BallMessage[]
  status: ConnectionStatus
  children: ReactNode
}

export function Scoreboard({ match, balls, liveBalls, status, children }: Props) {
  // Every ball carries the score after it, so the newest ball is always the current score.
  const lastBall = balls.at(-1)
  const score = lastBall?.score ?? match.score
  const innings = lastBall?.innings ?? match.innings
  const batting = teamBatting(match, innings)
  const bowling = teamBatting(match, innings + 1)
  const headline = situation(match, lastBall)

  return (
    // Always dark: it is a night scene in both themes. MiniScore finds it by its id.
    <section
      id="scoreboard"
      aria-label="Score"
      className="dark @container relative isolate min-w-0 overflow-hidden rounded-lg border bg-background text-foreground"
    >
      {/* The minimum height leaves room for the floodlights above the batters. */}
      <div className="stadium-text flex h-full flex-col gap-3 p-4 @3xl:min-h-90 @3xl:gap-4 @3xl:p-6">
        <div className="flex items-center justify-between gap-2 text-sm">
          <p className="flex flex-wrap gap-x-3">
            <span className="font-medium">{inningsLabel(innings)}</span>
            <span>Simulated match</span>
          </p>
          <StatusBadge status={status} />
        </div>

        <div className="grid flex-1 gap-x-10 gap-y-3 @3xl:grid-cols-2 @5xl:grid-cols-[minmax(0,1fr)_26rem] @3xl:items-end">
          <div className="grid min-w-0 gap-3">
            <div className="mb-6 flex items-center gap-3 @3xl:mb-4">
              <TeamCrest team={batting} className="h-10 @min-[22rem]:h-12 @3xl:h-16" />
              <div className="min-w-0">
                {/* The narrowest phones get two lines, to stay clear of the floodlight. */}
                <h2 className="font-display text-lg leading-tight font-semibold @max-[19rem]:max-w-36 @xs:text-xl @sm:text-2xl">{batting}</h2>
                <p className="flex items-center gap-1.5 text-sm">
                  <TeamCrest team={bowling} className="h-5" />
                  <span>
                    {/* Small phones get "KKR": the full name would run into the floodlight. */}
                    v <span className="@min-[22rem]:hidden">{teamInfo(bowling).short}</span>
                    <span className="@max-[22rem]:hidden">{bowling}</span>
                    {/* The target is always one more than the other team made. */}
                    {score.target !== null && <b className="font-semibold tabular-nums"> {score.target - 1}</b>}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
              <p className="font-display text-6xl leading-none font-bold tracking-[-0.01em] @xs:text-[4rem] @xl:text-8xl @5xl:text-[7rem]">
                <RollingNumber value={score.runs} />
                <span aria-hidden="true">/</span>
                <span className="sr-only"> for </span>
                <RollingNumber value={score.wickets} />
              </p>
              <Figures score={score} finished={lastBall !== undefined && endsInnings(lastBall)} />
            </div>
            {headline && <p className="font-display leading-tight font-medium text-balance text-six-text @xs:text-lg @3xl:text-xl">{headline}</p>}
          </div>

          {/* On phones the photo is placed from the top of this block, on wide boards from the whole board. */}
          <div className="relative grid min-w-0 gap-3 pt-4 @3xl:static @3xl:pt-0">
            <Stadium />
            {children}
            <ThisOver balls={balls} />
          </div>
        </div>
      </div>
      <Celebration balls={liveBalls} />
      <ScoreAnnouncer balls={liveBalls} match={match} />
    </section>
  )
}

function Figures({ score, finished }: { score: Score; finished: boolean }) {
  const runsNeeded = score.target === null ? 0 : score.target - score.runs
  const ballsLeft = 120 - score.legalBalls
  return (
    // Below the score, or beside it on a wide board. Never decided by how wide the score is, or 99 becoming 100 would move them.
    <dl className="flex w-full gap-5 @xs:gap-7 @5xl:w-auto">
      <Figure label="Overs" value={score.overs} />
      <Figure label="Run rate" value={score.runRate.toFixed(2)} />
      {score.target !== null && <Figure label="Target" value={score.target} />}
      {!finished && runsNeeded > 0 && ballsLeft > 0 && <Figure label="Required" value={((runsNeeded / ballsLeft) * 6).toFixed(2)} />}
    </dl>
  )
}

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-xs whitespace-nowrap text-foreground/90 @3xl:text-sm">{label}</dt>
      <dd className="text-lg leading-tight font-bold tabular-nums @3xl:text-2xl">{value}</dd>
    </div>
  )
}

/** The balls of this over, and an empty circle for each legal ball still to come. */
function ThisOver({ balls }: { balls: BallMessage[] }) {
  const lastBall = balls.at(-1)
  const thisOver = balls.filter((ball) => ball.innings === lastBall?.innings && ball.over === lastBall.over)
  const runs = thisOver.reduce((sum, ball) => sum + ball.runs, 0)
  // An innings can end in the middle of an over. Then no more balls are coming.
  const ballsToCome = lastBall && endsInnings(lastBall) ? 0 : 6 - (lastBall?.legalBall ?? 0)
  const toCome = Array.from({ length: ballsToCome }, (_, i) => i)
  return (
    <div>
      <h3 className="mb-2 flex justify-between text-sm">
        <span>{lastBall ? `Over ${lastBall.over}` : 'This over'}</span>
        {lastBall && <span className="tabular-nums">{runs} {runs === 1 ? 'run' : 'runs'}</span>}
      </h3>
      <ul className="flex flex-wrap gap-1 @xs:gap-1.5">
        {thisOver.map((ball) => (
          <li key={ball.seq} className="flex animate-in duration-200 zoom-in-50">
            <BallBadge ball={ball} />
          </li>
        ))}
        {toCome.map((n) => (
          <li key={n} aria-hidden="true" className="size-9 rounded-full border border-dashed border-foreground/35" />
        ))}
      </ul>
    </div>
  )
}

const STATUS_LABEL = { connecting: 'Connecting…', reconnecting: 'Reconnecting…', offline: 'Offline' }

function StatusBadge({ status }: { status: ConnectionStatus }) {
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-foreground/25 bg-background/70 px-2.5 py-0.5 font-medium">
      {status === 'live' ? (
        <>
          <span className="size-2 animate-pulse rounded-full bg-primary" />
          Live
        </>
      ) : (
        <>
          <WifiOff aria-hidden="true" className="size-3.5" />
          {STATUS_LABEL[status]}
        </>
      )}
    </span>
  )
}

/**
 * The photo behind the score. It is decoration, so its alt text is empty.
 * Phones get a tall crop of it and wider screens a wide one; a browser downloads only the one it shows.
 * Phones: the edge of the stadium roof is 53.7% down the photo. Moving the photo up by that much puts the roof exactly
 * above the players, so it divides them from the score, however tall the text above it is.
 * Wide boards: the photo has a fixed size, so that the floodlight always shines in the gap next to the team name.
 */
function Stadium() {
  return (
    <div className="absolute -inset-x-4 top-0 -bottom-4 -z-10 @3xl:inset-0">
      <picture>
        {/* From this width on, the board is wide enough for two columns (@3xl). */}
        <source media="(min-width: 51rem)" srcSet="/images/stadium-wide.webp" />
        <img
          src="/images/stadium-phone.webp"
          alt=""
          fetchPriority="high"
          className="absolute top-0 right-0 w-[max(28.5rem,100%)] max-w-none -translate-y-[53.7%] @3xl:-top-22 @3xl:right-auto @3xl:left-0 @3xl:h-[max(33.25rem,100%+5.5rem)] @3xl:w-[max(92.5rem,100%)] @3xl:translate-y-0 @3xl:object-cover @3xl:object-left"
        />
      </picture>
      {/* Darkens the photo where there is text, and leaves the floodlights bright. See index.css. */}
      <div className="stadium-shade absolute inset-x-0 -top-96 bottom-0 @3xl:top-0" />
    </div>
  )
}
