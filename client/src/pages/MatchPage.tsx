import { BallFeed } from '@/components/BallFeed'
import { Leaderboard } from '@/components/Leaderboard'
import { PredictPanel } from '@/components/PredictPanel'
import { Scoreboard } from '@/components/Scoreboard'
import { Skeleton } from '@/components/ui/skeleton'
import { useMatchSocket } from '@/hooks/use-match-socket'

export function MatchPage() {
  const { match, balls, leaderboard, status } = useMatchSocket('demo')

  return (
    <main className="grid gap-4">
      <h1 className="sr-only">Live match</h1>
      {/* Always present, so screen readers announce the message when it appears. */}
      <div role="status">
        {status === 'reconnecting' && (
          <p className="rounded-md border bg-card px-4 py-3 text-sm text-destructive-foreground">
            Connection lost. Reconnecting… You won’t miss a ball.
          </p>
        )}
      </div>
      {match ? (
        <>
          <Scoreboard match={match} balls={balls} isLive={status === 'live'} />
          <PredictPanel matchId={match.id} lastBall={balls.at(-1)} />
          <Leaderboard rows={leaderboard} />
          <BallFeed balls={balls} />
        </>
      ) : (
        <div role="status" className="grid gap-4">
          <span className="sr-only">Loading the match</span>
          <Skeleton className="h-56" />
          <Skeleton className="h-96" />
        </div>
      )}
    </main>
  )
}
