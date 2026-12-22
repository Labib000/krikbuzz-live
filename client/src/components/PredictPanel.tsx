import type { BallMessage, Bucket, LeaderboardRow } from '@krikbuzz/shared'
import { CircleAlert, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/context'
import { BucketChoices } from '@/components/BucketChoices'
import { Panel } from '@/components/Panel'
import { RecentResults } from '@/components/RecentResults'
import { Ticket } from '@/components/Ticket'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { overKey, useMyPredictions, useVotes } from '@/hooks/use-my-predictions'
import { predict } from '@/lib/api'
import { nextOver } from '@/lib/cricket'
import { countVotes, ordinal } from '@/lib/predictions'
import { cn } from '@/lib/utils'

interface Props {
  matchId: string
  balls: BallMessage[]
  leaderboard: LeaderboardRow[] | null
}

export function PredictPanel({ matchId, balls, leaderboard }: Props) {
  const { user, loading } = useAuth()
  const lastBall = balls.at(-1)
  const over = lastBall ? nextOver(lastBall).over : null
  const myRow = leaderboard?.find((row) => row.userId === user?.id)
  return (
    <Panel
      title={over ? `Predict over ${over}` : 'Predict the next over'}
      aside={
        myRow && (
          <p className="flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap tabular-nums">
            <Trophy className="size-4 text-six-text" aria-hidden="true" />
            <span className="sr-only">You have </span>
            {myRow.points} pts, {ordinal(myRow.rank)}
          </p>
        )
      }
      bodyClassName="grid gap-3"
    >
      <Countdown lastBall={lastBall} />
      {user && lastBall ? (
        // The key starts fresh when a different fan logs in.
        <PredictForm key={user.id} matchId={matchId} balls={balls} lastBall={lastBall} />
      ) : (
        <>
          <BucketChoices over={over} />
          {user || loading ? (
            <Skeleton className="h-11" />
          ) : (
            <Button asChild>
              <Link to="/login">Log in to predict</Link>
            </Button>
          )}
        </>
      )}
      <p className="text-xs text-muted-foreground">Extras count. 10 points if you’re right, 3 if you’re one group away.</p>
    </Panel>
  )
}

/** How long the next over is still open: it locks when its first ball is bowled. */
function Countdown({ lastBall }: { lastBall: BallMessage | undefined }) {
  // Wides and no-balls don't count, so this only goes down on legal balls.
  const ballsLeft = !lastBall || lastBall.endsOver ? 0 : 6 - lastBall.legalBall
  const isLastChance = lastBall !== undefined && ballsLeft === 0
  let text = 'Waiting for the first ball'
  if (lastBall) text = isLastChance ? 'Locks next ball' : `${ballsLeft} ${ballsLeft === 1 ? 'ball' : 'balls'} left to pick`
  return (
    <div className="grid gap-2">
      <div className="flex justify-between gap-3 text-sm whitespace-nowrap">
        <p>{lastBall && nextOver(lastBall).innings !== lastBall.innings ? 'Next innings' : 'How many runs?'}</p>
        <p className={cn('font-semibold tabular-nums', isLastChance ? 'text-six-text' : 'text-primary')}>{text}</p>
      </div>
      <div aria-hidden="true" className="grid grid-cols-6 gap-1">
        {[1, 2, 3, 4, 5, 6].map((ball) => (
          <span
            key={ball}
            className={cn('h-1.5 rounded-full transition-colors', ball <= ballsLeft ? 'bg-primary' : isLastChance ? 'bg-six' : 'bg-input/40')}
          />
        ))}
      </div>
    </div>
  )
}

function PredictForm({ matchId, balls, lastBall }: { matchId: string; balls: BallMessage[]; lastBall: BallMessage }) {
  const { mine, justScored, add, refresh } = useMyPredictions(matchId, lastBall)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState<Bucket | null>(null)

  const target = nextOver(lastBall)
  const chosen = mine?.find((p) => overKey(p) === overKey(target))
  const votes = useVotes(matchId, chosen, false)
  // The ticket follows the over being bowled. Between two overs, that is already the next one.
  const current = lastBall.endsOver ? target : lastBall

  // An error is about one over, and the next one is open within seconds.
  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(null), 6000)
    return () => clearTimeout(timer)
  }, [error])

  async function choose(bucket: Bucket) {
    setSending(bucket)
    setError(null)
    try {
      add(await predict(matchId, { ...target, bucket }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      void refresh() // Perhaps it was already predicted in another tab.
    }
    setSending(null)
  }

  let message = 'Pick one. You can’t change it afterwards.'
  if (sending) message = `Locking in ${sending}…`
  if (chosen) message = `${chosen.bucket} is locked in for over ${target.over}.`

  return (
    <>
      <BucketChoices
        // Starts fresh once the picks have loaded, so the ball doesn't travel again for an old one.
        key={mine === null ? 'loading' : 'ready'}
        over={target.over}
        chosen={chosen?.bucket}
        sending={sending}
        votes={votes}
        onChoose={choose}
      />
      {/* As tall as two lines of text, so the panel keeps its height whatever it says. */}
      <div className="flex min-h-10 items-center text-sm">
        <div role="alert">
          {error && (
            <p className="flex gap-2 text-destructive-foreground">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
        </div>
        <div role="status">
          {!error && (
            <p className={chosen ? 'font-medium text-primary' : 'text-muted-foreground'}>
              {message}
              {votes && <span className="font-normal text-muted-foreground"> {voteCount(countVotes(votes))}</span>}
            </p>
          )}
        </div>
      </div>
      {mine === null ? (
        <Skeleton className="h-54" />
      ) : (
        <>
          <Ticket
            matchId={matchId}
            over={current.over}
            hasStarted={!lastBall.endsOver}
            balls={lastBall.endsOver ? [] : balls.filter((ball) => overKey(ball) === overKey(current))}
            prediction={mine.find((p) => overKey(p) === overKey(current) && p.status === 'pending')}
          />
          <RecentResults mine={mine} justScored={justScored} />
        </>
      )}
    </>
  )
}

const voteCount = (count: number) => (count === 1 ? 'You’re the first to vote.' : `${count} fans have voted.`)
