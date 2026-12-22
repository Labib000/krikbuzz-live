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

interface Props {
  match: MatchDetail
  balls: BallMessage[]
  liveBall: BallMessage | null
  status: ConnectionStatus
  children: ReactNode
}

export function Scoreboard({ match, balls, liveBall, status, children }: Props) {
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
      <Stadium />
      {/* The minimum height keeps the batters below the floodlights in the photo. */}
      <div className="flex h-full flex-col gap-3 p-4 @3xl:min-h-90 @3xl:gap-4 @3xl:p-6">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-medium">{inningsLabel(innings)}</span>
          <StatusBadge status={status} />
        </div>

        <div className="grid flex-1 gap-x-10 gap-y-3 @3xl:grid-cols-2 @5xl:grid-cols-[minmax(0,1fr)_26rem] @3xl:items-end">
          <div className="grid min-w-0 gap-3">
            <div className="mb-4 flex items-center gap-3">
              <TeamCrest team={batting} className="@3xl:h-16" />
              <div className="min-w-0">
                <h2 className="font-display text-2xl leading-tight font-bold @3xl:text-4xl">{batting}</h2>
                <p className="flex items-center gap-1.5 text-sm">
                  <TeamCrest team={bowling} className="h-5" />
                  <span>
                    v {bowling}
                    {/* The target is always one more than the other team made. */}
                    {score.target !== null && <b className="font-semibold tabular-nums"> {score.target - 1}</b>}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
              <p className="font-display text-7xl leading-none font-bold tracking-tight @xl:text-8xl @3xl:text-9xl">
                <RollingNumber value={score.runs} />
                <span aria-hidden="true">/</span>
                <span className="sr-only"> for </span>
                <RollingNumber value={score.wickets} />
              </p>
              <Figures score={score} />
            </div>
            {headline && <p className="font-display text-xl leading-tight font-semibold text-six-text @xs:text-2xl">{headline}</p>}
          </div>

          <div className="grid min-w-0 gap-3 border-t border-foreground/20 pt-3 @3xl:border-0 @3xl:pt-0">
            {children}
            <ThisOver balls={balls} />
          </div>
        </div>
      </div>
      <Celebration ball={liveBall} />
      <ScoreAnnouncer ball={liveBall} match={match} />
    </section>
  )
}

function Figures({ score }: { score: Score }) {
  const runsNeeded = score.target === null ? 0 : score.target - score.runs
  const ballsLeft = 120 - score.legalBalls
  return (
    <dl className="flex gap-6">
      <Figure label="Overs" value={score.overs} />
      <Figure label="Run rate" value={score.runRate.toFixed(2)} />
      {score.target !== null && <Figure label="Target" value={score.target} />}
      {runsNeeded > 0 && ballsLeft > 0 && <Figure label="Required" value={((runsNeeded / ballsLeft) * 6).toFixed(2)} />}
    </dl>
  )
}

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-xs whitespace-nowrap text-foreground/80 @3xl:text-sm">{label}</dt>
      <dd className="font-display text-xl leading-tight font-semibold tabular-nums @3xl:text-3xl">{value}</dd>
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
          {status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
        </>
      )}
    </span>
  )
}

/**
 * The photo behind the score. It is decoration, so its alt text is empty.
 * Its size and position are fixed so that the row of floodlights falls where there is no text:
 * between the teams and the score on a phone, above the batters on a wide screen.
 */
function Stadium() {
  return (
    <div className="absolute inset-x-0 -top-58 -z-10 h-[45rem] @3xl:-top-68 @3xl:h-[50rem]">
      <img
        src="/images/stadium-960.webp"
        srcSet="/images/stadium-960.webp 960w, /images/stadium-1920.webp 1920w"
        sizes="82rem"
        alt=""
        fetchPriority="high"
        className="size-full object-cover object-[65%_50%] @3xl:object-left"
      />
      {/* Darkens the photo so that all text on it is easy to read, and hides its bottom edge. */}
      <div className="absolute inset-0 bg-linear-to-b from-background/30 from-45% to-background" />
    </div>
  )
}
