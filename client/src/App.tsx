import { BallFeed } from '@/components/BallFeed'
import { Scoreboard } from '@/components/Scoreboard'
import { Skeleton } from '@/components/ui/skeleton'
import { useLiveMatch } from '@/hooks/use-live-match'

export default function App() {
  const { match, balls, error } = useLiveMatch('demo')

  return (
    <main className="mx-auto grid max-w-2xl gap-4 p-4">
      <h1 className="text-xl font-bold">Krikbuzz Live</h1>
      {/* Always present, so screen readers announce the message when it appears. */}
      <div role="status">
        {error && <p className="rounded-md border bg-card px-4 py-3 text-sm text-destructive-foreground">{error}</p>}
      </div>
      {match ? (
        <>
          <Scoreboard match={match} balls={balls} />
          <BallFeed balls={balls} />
        </>
      ) : (
        !error && (
          <div role="status" className="grid gap-4">
            <span className="sr-only">Loading the match</span>
            <Skeleton className="h-56" />
            <Skeleton className="h-96" />
          </div>
        )
      )}
    </main>
  )
}
