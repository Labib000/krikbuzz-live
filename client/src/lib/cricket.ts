import { type BallMessage, type BattingRow, type BowlingRow, buildInningsCard } from '@krikbuzz/shared'
import { teamInfo } from '@/lib/teams'

/** Innings never reset: 1 and 2 are match 1, 3 and 4 are match 2. */
export function inningsLabel(innings: number) {
  return `Match ${Math.ceil(innings / 2)}, ${innings % 2 === 1 ? '1st' : '2nd'} innings`
}

/** The short form in the ball circle, and the same thing in words for screen readers. */
export function ballLabel(ball: BallMessage): { short: string; spoken: string } {
  if (ball.wicket) return { short: 'W', spoken: 'Wicket' }
  if (ball.extraType === 'wide') return { short: 'Wd', spoken: 'Wide' }
  if (ball.extraType === 'no-ball') {
    return { short: ball.batRuns ? `Nb+${ball.batRuns}` : 'Nb', spoken: `No-ball, ${ball.runs} in total` }
  }
  if (ball.runs === 0) return { short: '•', spoken: 'No run' }
  return { short: String(ball.runs), spoken: ball.runs === 1 ? '1 run' : `${ball.runs} runs` }
}

/**
 * What the match needs now: "Need 45 runs from 30 balls", or the result once an innings has ended. Null in a first innings.
 * `short` is for the score bar on phones: "Need 45 off 30", "Target 203", "KKR won".
 */
export function situation(match: Teams, lastBall: BallMessage | undefined, short = false) {
  if (!lastBall) return null
  if (endsInnings(lastBall)) return inningsResult(match, lastBall, short)
  const { target, runs, legalBalls } = lastBall.score
  if (target === null) return null
  const needed = target - runs
  const balls = 120 - legalBalls
  if (short) return `Need ${needed} off ${balls}`
  return `Need ${needed} ${needed === 1 ? 'run' : 'runs'} from ${balls} ${balls === 1 ? 'ball' : 'balls'}`
}

/** The last word on an innings, shown until the next one starts. */
function inningsResult(match: Teams, { innings, score }: BallMessage, short: boolean) {
  const batting = teamBatting(match, innings)
  const bowling = teamBatting(match, innings + 1)
  if (score.target === null) return short ? `Target ${score.runs + 1}` : `${bowling} need ${score.runs + 1} to win`
  const shortBy = score.target - 1 - score.runs
  if (shortBy === 0) return 'Match tied'
  const winner = shortBy < 0 ? batting : bowling
  if (short) return `${teamInfo(winner).short} won`
  const wicketsLeft = 10 - score.wickets
  if (winner === batting) return `${batting} won by ${wicketsLeft} ${wicketsLeft === 1 ? 'wicket' : 'wickets'}`
  return `${bowling} won by ${shortBy} ${shortBy === 1 ? 'run' : 'runs'}`
}

/** The next over that hasn't started, which is the one fans predict. */
export function nextOver(lastBall: BallMessage | undefined): { innings: number; over: number } {
  if (!lastBall) return { innings: 1, over: 1 }
  const { innings, over } = lastBall
  // During the 20th over, the next one is the first over of the next innings.
  return endsInnings(lastBall) || over === 20 ? { innings: innings + 1, over: 1 } : { innings, over: over + 1 }
}

/** Has the innings of this ball ended with it? */
export function endsInnings(ball: BallMessage) {
  const { score } = ball
  return score.wickets === 10 || score.legalBalls === 120 || (score.target !== null && score.runs >= score.target)
}

interface Teams {
  teamA: string
  teamB: string
}

export function teamBatting(match: Teams, innings: number) {
  return innings % 2 === 1 ? match.teamA : match.teamB
}

export interface Crease {
  /** Null when a wicket has just fallen: the next batter's name comes with the next ball. */
  striker: BattingRow | null
  nonStriker: BattingRow | null
  bowler: BowlingRow
}

/** Who is batting and bowling after the newest ball, with their figures. Null between innings. */
export function atTheCrease(balls: BallMessage[]): Crease | null {
  const last = balls.at(-1)
  if (!last || endsInnings(last)) return null
  const card = buildInningsCard(
    balls.filter((ball) => ball.innings === last.innings),
    '',
  )
  const bowler = card?.bowling.find((row) => row.player === last.bowler)
  if (!card || !bowler) return null

  const batter = (name: string) => card.batting.find((row) => row.player === name && row.out === null) ?? null
  // Batters swap ends after an odd number of runs, and again at the end of the over.
  const swapped = (last.batRuns % 2 === 1) !== last.endsOver
  const [striker, nonStriker] = swapped ? [last.nonStriker, last.batter] : [last.batter, last.nonStriker]
  return { striker: batter(striker), nonStriker: batter(nonStriker), bowler }
}
