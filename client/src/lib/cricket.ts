import type { BallMessage, Score } from '@krikbuzz/shared'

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

/** "Need 45 runs from 30 balls", the result once it is decided, or null when nobody is chasing. */
export function chaseText(score: Score) {
  if (score.target === null) return null
  const runs = score.target - score.runs
  const balls = 120 - score.legalBalls
  if (runs <= 0) return 'Chase complete!'
  if (balls === 0 || score.wickets === 10) return runs === 1 ? 'Match tied' : `Fell short by ${runs - 1} ${runs === 2 ? 'run' : 'runs'}`
  return `Need ${runs} ${runs === 1 ? 'run' : 'runs'} from ${balls} ${balls === 1 ? 'ball' : 'balls'}`
}

/** The next over that hasn't started, which is the one fans predict. */
export function nextOver(lastBall: BallMessage | undefined): { innings: number; over: number } {
  if (!lastBall) return { innings: 1, over: 1 }
  const { score, innings, over } = lastBall
  const inningsOver =
    score.wickets === 10 || score.legalBalls === 120 || (score.target !== null && score.runs >= score.target)
  // During the 20th over, the next one is the first over of the next innings.
  return inningsOver || over === 20 ? { innings: innings + 1, over: 1 } : { innings, over: over + 1 }
}
