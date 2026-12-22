import type { BallMessage, MatchDetail } from '@krikbuzz/shared'
import { BallBadge } from '@/components/BallBadge'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { chaseText, inningsLabel } from '@/lib/cricket'

interface Props {
  match: MatchDetail
  balls: BallMessage[]
  isLive: boolean
}

export function Scoreboard({ match, balls, isLive }: Props) {
  // Every ball carries the score after it, so the newest ball is always the current score.
  const lastBall = balls.at(-1)
  const score = lastBall?.score ?? match.score
  const innings = lastBall?.innings ?? match.innings
  const battingTeam = innings % 2 === 1 ? match.teamA : match.teamB
  const thisOver = balls.filter((b) => b.innings === lastBall?.innings && b.over === lastBall.over)
  const chase = chaseText(score)

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>{inningsLabel(innings)}</span>
          <Badge variant={isLive ? 'default' : 'outline'}>{isLive ? 'Live' : 'Offline'}</Badge>
        </div>

        <div>
          <h2 className="text-lg font-semibold">{battingTeam}</h2>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-5xl font-bold tabular-nums">
              {score.runs}/{score.wickets}
            </span>
            <span className="text-lg text-muted-foreground tabular-nums">{score.overs} overs</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            Run rate {score.runRate.toFixed(2)}
            {score.target !== null && ` · Target ${score.target}`}
          </p>
          {chase && <p className="mt-1 font-medium text-primary">{chase}</p>}
        </div>

        {thisOver.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm text-muted-foreground">Over {lastBall?.over}</h3>
            <ul className="flex flex-wrap gap-2">
              {thisOver.map((ball) => (
                <li key={ball.seq}>
                  <BallBadge ball={ball} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
