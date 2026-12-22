import type { BallMessage, MatchDetail } from '@krikbuzz/shared'
import { endsInnings, situation, teamBatting } from '@/lib/cricket'

/** Tells screen readers about wickets and the end of each over. Every ball would be far too much. */
export function ScoreAnnouncer({ ball, match }: { ball: BallMessage | null; match: MatchDetail }) {
  return (
    // Always on the page: screen readers only announce changes inside a region they already know.
    <p aria-live="polite" className="sr-only">
      {ball && announcement(ball, match)}
    </p>
  )
}

function announcement(ball: BallMessage, match: MatchDetail) {
  if (!ball.wicket && !ball.endsOver) return ''
  const { score } = ball
  const parts: string[] = []
  if (ball.wicket) parts.push(`Wicket. ${ball.wicket.player} is out, ${ball.wicket.kind}.`)
  if (endsInnings(ball)) parts.push('End of the innings.')
  else if (ball.endsOver) parts.push(`End of over ${ball.over}.`)
  parts.push(`${teamBatting(match, ball.innings)} ${score.runs} for ${score.wickets}.`)
  const needed = situation(match, ball)
  if (needed) parts.push(`${needed}.`)
  return parts.join(' ')
}
