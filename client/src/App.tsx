import { BallFeed } from '@/components/BallFeed'
import { Scoreboard } from '@/components/Scoreboard'
import { Skeleton } from '@/components/ui/skeleton'
import { useMatchSocket } from '@/hooks/use-match-socket'

export default function App() {
  const { match, balls, status } = useMatchSocket('demo')

  return (
    <main className="mx-auto grid max-w-2xl gap-4 p-4">
      <h1 className="text-xl font-bold">Krikbuzz Live</h1>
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
