import { type BallMessage, type Bucket, BUCKETS, type Prediction } from '@krikbuzz/shared'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/context'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { getMyPredictions, predict } from '@/lib/api'
import { nextOver } from '@/lib/cricket'

export function PredictPanel({ matchId, lastBall }: { matchId: string; lastBall: BallMessage | undefined }) {
  const { user } = useAuth()
  const target = nextOver(lastBall)
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Predict over {target.over}</h2>
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          How many runs, extras included? 10 points if you’re right, 3 if you’re one group away.
        </p>
      </CardHeader>
      <CardContent>
        {user ? (
          // The key starts fresh when a different fan logs in.
          <PredictForm key={user.id} matchId={matchId} target={target} endedOver={lastBall?.endsOver ? lastBall.seq : 0} />
        ) : (
          <p className="text-sm">
            <Link to="/login" className="text-primary underline">
              Log in
            </Link>{' '}
            to predict.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

interface FormProps {
  matchId: string
  target: { innings: number; over: number }
  /** The seq of the last ball if it ended an over, otherwise 0. A change means there may be new points. */
  endedOver: number
}

function PredictForm({ matchId, target, endedOver }: FormProps) {
  const [mine, setMine] = useState<Prediction[]>([])
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const refresh = useCallback(
    // If this fails, the points show up after the next over instead.
    (signal?: AbortSignal) => getMyPredictions(matchId, signal).then(setMine, () => {}),
    [matchId],
  )
  useEffect(() => {
    const abort = new AbortController()
    void refresh(abort.signal)
    return () => abort.abort()
  }, [refresh, endedOver])

  const chosen = mine.find((p) => p.innings === target.innings && p.over === target.over)?.bucket
  const latest = mine.find((p) => p.status === 'scored')

  async function choose(bucket: Bucket) {
    setSending(true)
    setError(null)
    try {
      const saved = await predict(matchId, { ...target, bucket })
      setMine((old) => [saved, ...old])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      void refresh() // Perhaps it was already predicted in another tab.
    }
    setSending(false)
  }

  return (
    <div className="grid gap-3">
      <div role="group" aria-label={`Runs in over ${target.over}`} className="grid grid-cols-3 gap-2">
        {BUCKETS.map((bucket) => (
          <Button
            key={bucket}
            variant={bucket === chosen ? 'default' : 'outline'}
            aria-pressed={bucket === chosen}
            disabled={sending || chosen !== undefined}
            onClick={() => choose(bucket)}
            className="h-11"
          >
            {bucket}
          </Button>
        ))}
      </div>
      <div role="status" className="grid gap-1 text-sm text-muted-foreground">
        {chosen && <p>You chose {chosen}. It’s locked in.</p>}
        {latest && (
          <p>
            Over {latest.over}: you chose {latest.bucket} and got {latest.points} points.
          </p>
        )}
        {error && <p className="text-destructive-foreground">{error}</p>}
      </div>
    </div>
  )
}
