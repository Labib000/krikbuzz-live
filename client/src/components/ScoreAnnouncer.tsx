import type { BallMessage, MatchDetail } from '@krikbuzz/shared'
import { useEffect, useState } from 'react'
import { endsInnings, situation, teamBatting } from '@/lib/cricket'

/** Long enough for a screen reader to notice. After that the text would only be old news. */
const KEEP_MS = 5000

/** Tells screen readers about wickets and the end of each over. Every ball would be far too much. */
export function ScoreAnnouncer({ balls, match }: { balls: BallMessage[]; match: MatchDetail }) {
  const [seen, setSeen] = useState(balls)
  // Added one by one and not replaced, so a ball right after a wicket doesn't take the wicket away.
  const [news, setNews] = useState<{ seq: number; text: string }[]>([])
  if (balls !== seen) {
    setSeen(balls)
    const added = balls.map((ball) => ({ seq: ball.seq, text: announcement(ball, match) })).filter(({ text }) => text)
    if (added.length > 0) setNews([...news, ...added])
  }

  useEffect(() => {
    if (news.length === 0) return
    const timer = setTimeout(() => setNews([]), KEEP_MS)
    return () => clearTimeout(timer)
  }, [news])

  return (
    // Always on the page: screen readers only announce changes inside a region they already know.
    <div aria-live="polite" className="sr-only">
      {news.map(({ seq, text }) => (
        <p key={seq}>{text}</p>
      ))}
    </div>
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
