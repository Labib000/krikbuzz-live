import type { BallMessage, Bucket, Prediction } from '@krikbuzz/shared'
import { CircleAlert, Lock } from 'lucide-react'
import * as m from 'motion/react-m'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useAuth } from '@/auth/context'
import { BucketChoices } from '@/components/BucketChoices'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getMyPredictions, predict, RequestError } from '@/lib/api'
import { nextOver } from '@/lib/cricket'
import { cn } from '@/lib/utils'

export function PredictPanel({ matchId, lastBall }: { matchId: string; lastBall: BallMessage | undefined }) {
  const { user, loading } = useAuth()
  const over = lastBall ? nextOver(lastBall).over : null
  return (
    <Panel
      title={over ? `Predict over ${over}` : 'Predict the next over'}
      aside={over === 1 && <span className="text-sm text-muted-foreground">Next innings</span>}
      bodyClassName="grid gap-3"
    >
      <p className="text-sm text-muted-foreground">How many runs, extras included?</p>
      <Countdown lastBall={lastBall} />
      {user && lastBall ? (
        // The key starts fresh when a different fan logs in.
        <PredictForm key={user.id} matchId={matchId} lastBall={lastBall} />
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
      <p className="text-xs text-muted-foreground">10 points if you’re right, 3 if you’re one group away.</p>
    </Panel>
  )
}

/** How long the next over is still open: it locks when its first ball is bowled. */
function Countdown({ lastBall }: { lastBall: BallMessage | undefined }) {
  // Wides and no-balls don't count, so this only goes down on legal balls.
  const ballsLeft = !lastBall || lastBall.endsOver ? 0 : 6 - lastBall.legalBall
  let text = 'Waiting for the first ball'
  if (lastBall) {
    text = ballsLeft === 0 ? 'Locks on the next ball' : `${ballsLeft} ${ballsLeft === 1 ? 'ball' : 'balls'} left in over ${lastBall.over}`
  }
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <p className="tabular-nums">{text}</p>
      <div aria-hidden="true" className="flex gap-1">
        {[1, 2, 3, 4, 5, 6].map((ball) => (
          <span
            key={ball}
            className={cn('size-2 rounded-full transition-colors', ball > 6 - ballsLeft ? 'bg-primary' : 'border border-input')}
          />
        ))}
      </div>
    </div>
  )
}

const keyOf = (p: { innings: number; over: number }) => `${p.innings}.${p.over}`

function PredictForm({ matchId, lastBall }: { matchId: string; lastBall: BallMessage }) {
  const { logout } = useAuth()
  /** Newest first. Null until it has loaded. */
  const [mine, setMine] = useState<Prediction[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState<Bucket | null>(null)
  /** The over that got its points a moment ago. */
  const [justScored, setJustScored] = useState<string | null>(null)
  // The overs we have seen without points. Only these get a pop-up, so old results after a reload don't.
  const waiting = useRef(new Set<string>())

  const target = nextOver(lastBall)
  /** The last over that has ended, e.g. "13.7". A change means there may be new points. */
  const endedOver = `${lastBall.innings}.${lastBall.endsOver ? lastBall.over : lastBall.over - 1}`

  const refresh = useCallback(
    (signal?: AbortSignal) =>
      getMyPredictions(matchId, signal).then(
        (predictions) => {
          setMine(predictions)
          for (const prediction of predictions) {
            const key = keyOf(prediction)
            if (prediction.status === 'pending') waiting.current.add(key)
            else if (waiting.current.delete(key) && prediction.status === 'scored') {
              showPoints(prediction)
              setJustScored(key)
            }
          }
        },
        (err: unknown) => {
          // The login has expired. For any other error, the points show up after the next over instead.
          if (err instanceof RequestError && err.status === 401) logout()
        },
      ),
    [matchId, logout],
  )
  useEffect(() => {
    // The server scores an over together with its last ball, so the points are ready when that ball arrives.
    const abort = new AbortController()
    void refresh(abort.signal)
    return () => abort.abort()
  }, [refresh, endedOver])

  // An error is about one over, and the next one is open within seconds.
  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(null), 6000)
    return () => clearTimeout(timer)
  }, [error])

  const chosen = mine?.find((p) => keyOf(p) === keyOf(target))?.bucket

  async function choose(bucket: Bucket) {
    setSending(bucket)
    setError(null)
    try {
      const saved = await predict(matchId, { ...target, bucket })
      waiting.current.add(keyOf(saved))
      // A refresh may have brought it already, so remove it before adding it.
      setMine((old) => [saved, ...(old ?? []).filter((p) => keyOf(p) !== keyOf(saved))])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      void refresh() // Perhaps it was already predicted in another tab.
    }
    setSending(null)
  }

  return (
    <>
      <BucketChoices over={target.over} chosen={chosen} sending={sending !== null} onChoose={choose} />
      {/* As tall as two lines of text, so the panel keeps its height whatever it says. */}
      <div className="flex min-h-11 items-center text-sm">
        <div role="alert">
          {error && (
            <p className="flex gap-2 text-destructive-foreground">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
        </div>
        <div role="status">
          {!error && chosen && (
            <p className="flex gap-2 font-medium text-primary">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {chosen} is locked in for over {target.over}.
            </p>
          )}
          {!error && !chosen && (
            <p className="text-muted-foreground">
              {sending ? `Locking in ${sending}…` : 'Choose one. You can’t change it afterwards.'}
            </p>
          )}
        </div>
      </div>
      <MyPredictions mine={mine} lastBall={lastBall} justScored={justScored} />
    </>
  )
}

function showPoints({ over, points }: Prediction) {
  const title = `Over ${over}: ${points} points`
  if (points === 10) toast.success(title, { description: 'You got it exactly right.' })
  else if (points === 3) toast(title, { description: 'So close: one group away.' })
  else toast(title, { description: 'Not this time. Try the next over.' })
}

interface MyPredictionsProps {
  mine: Prediction[] | null
  lastBall: BallMessage
  justScored: string | null
}

/** The prediction for the over being bowled now (or up next, between overs), and the latest results. */
function MyPredictions({ mine, lastBall, justScored }: MyPredictionsProps) {
  const current = lastBall.endsOver ? nextOver(lastBall) : lastBall
  const pending = mine?.find((p) => keyOf(p) === keyOf(current) && p.status === 'pending')
  const results = mine?.filter((p) => p.status !== 'pending').slice(0, 3)
  return (
    <div className="border-t pt-3 text-sm">
      <h3 className="text-muted-foreground">Your predictions</h3>
      {/* Always room for four rows, so nothing moves when results come in. */}
      <div className="min-h-36">
        {mine === null && <Skeleton className="mt-2 h-32" />}
        {mine && (
          <p className="flex h-9 items-center gap-3">
            <span className="w-16 tabular-nums">Over {current.over}</span>
            {pending && <span className="font-display text-base font-semibold">{pending.bucket}</span>}
            <span className="ml-auto text-muted-foreground">
              {!pending && 'No prediction'}
              {pending && (lastBall.endsOver ? 'Up next' : 'Being bowled now')}
            </span>
          </p>
        )}
        {results?.length === 0 && <p className="border-t py-2 text-muted-foreground">Your results will show here.</p>}
        <ul>
          {results?.map((p) => (
            <li key={keyOf(p)} className="relative flex h-9 items-center gap-3 border-t">
              {keyOf(p) === justScored && (
                <m.span
                  initial={{ opacity: 0.25 }}
                  animate={{ opacity: 0 }}
                  transition={{ duration: 2, ease: 'easeOut' }}
                  className="pointer-events-none absolute inset-x-[-0.5rem] inset-y-0 rounded-sm bg-six"
                />
              )}
              <span className="w-16 tabular-nums">Over {p.over}</span>
              <span className="font-display text-base font-semibold">{p.bucket}</span>
              {p.innings !== current.innings && (
                <span className="text-xs text-muted-foreground">{p.innings === current.innings - 1 ? 'Last innings' : 'Earlier'}</span>
              )}
              <Result prediction={p} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Result({ prediction: { status, points } }: { prediction: Prediction }) {
  if (status === 'void') return <span className="ml-auto text-muted-foreground">Not bowled</span>
  return (
    <span className={cn('ml-auto tabular-nums', points === 10 && 'font-semibold text-six-text', !points && 'text-muted-foreground')}>
      {points} points
    </span>
  )
}
