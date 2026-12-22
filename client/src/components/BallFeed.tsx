import type { BallMessage } from '@krikbuzz/shared'
import { BallBadge } from '@/components/BallBadge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function BallFeed({ balls }: { balls: BallMessage[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Ball by ball</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {balls.length === 0 ? (
          <p className="text-muted-foreground">No balls yet. The first one is on its way.</p>
        ) : (
          <ol className="divide-y">
            {balls.toReversed().map((ball) => (
              <li key={ball.seq} className="flex items-center gap-3 py-3">
                <BallBadge ball={ball} />
                <p className="min-w-0 flex-1 text-sm">{ball.commentary}</p>
                <span className="text-xs text-muted-foreground tabular-nums">
                  <span className="sr-only">Score </span>
                  {ball.score.runs}/{ball.score.wickets} ({ball.score.overs})
                </span>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
