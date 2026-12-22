import { type BallMessage, type ChatMessage, firstInningsOfMatch, type MatchSummary } from '@krikbuzz/shared'
import { endsInnings, situation } from '@/lib/cricket'

/** Something big that happened in the match, shown between the chat messages. */
export interface Moment {
  type: 'moment'
  id: string
  ts: string
  kind: 'wicket' | 'six' | 'innings'
  title: string
  detail: string
}

/** Finds the wickets, sixes and innings ends in the balls we already have. Oldest first. */
export function matchMoments(match: MatchSummary, balls: BallMessage[]): Moment[] {
  const last = balls.at(-1)
  if (!last) return []
  const matchStart = firstInningsOfMatch(last.innings)
  const moments: Moment[] = []
  /** Runs and balls of each batter so far. */
  const batters = new Map<string, { runs: number; balls: number }>()

  for (const ball of balls) {
    const { seq, ts, innings } = ball
    const key = (player: string) => `${innings}:${player}`
    const batter = batters.get(key(ball.batter)) ?? { runs: 0, balls: 0 }
    batter.runs += ball.batRuns
    if (ball.extraType !== 'wide') batter.balls += 1 // The same rule as on the scorecard.
    batters.set(key(ball.batter), batter)

    if (ball.batRuns === 6) moments.push({ type: 'moment', id: `six-${seq}`, ts, kind: 'six', title: 'SIX', detail: ball.batter })
    if (ball.wicket) {
      const { player } = ball.wicket
      const out = batters.get(key(player)) ?? { runs: 0, balls: 0 }
      // Of the match before this one we only have the last few balls, so its figures would be wrong.
      const detail = innings >= matchStart ? `${player} ${out.runs} (${out.balls})` : player
      moments.push({ type: 'moment', id: `wicket-${seq}`, ts, kind: 'wicket', title: 'WICKET', detail })
    }
    if (endsInnings(ball)) {
      const title = ball.score.target === null ? 'Innings break' : 'Full time'
      moments.push({ type: 'moment', id: `innings-${seq}`, ts, kind: 'innings', title, detail: situation(match, ball) ?? '' })
    }
  }
  return moments
}

export type TimelineItem = ChatMessage | Moment

/** More than this many moments in a row would push the conversation off the screen. */
const MAX_IN_A_ROW = 3

/** Puts messages and moments in one list, in the order they happened. */
export function buildTimeline(messages: ChatMessage[], moments: Moment[]): TimelineItem[] {
  const all = [...messages, ...moments].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))
  // Keep a moment only if one of the next three items is a message, or the list ends there.
  return all.filter((item, i) => {
    const next = all.slice(i + 1, i + 1 + MAX_IN_A_ROW)
    return item.type === 'chat' || next.length < MAX_IN_A_ROW || next.some((other) => other.type === 'chat')
  })
}
