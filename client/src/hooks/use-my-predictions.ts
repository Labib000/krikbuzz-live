import type { BallMessage, Prediction, Votes } from '@krikbuzz/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/context'
import { getMyPredictions, getVotes, RequestError } from '@/lib/api'

/** One text for an over, e.g. "13.7", to compare overs with. */
export const overKey = ({ innings, over }: { innings: number; over: number }) => `${innings}.${over}`

/** This fan's predictions, newest first, loaded again after every over. */
export function useMyPredictions(matchId: string, lastBall: BallMessage) {
  const { logout } = useAuth()
  /** Null until it has loaded. */
  const [mine, setMine] = useState<Prediction[] | null>(null)
  /** The over that got its points a moment ago. */
  const [justScored, setJustScored] = useState<string | null>(null)
  // The overs we have seen without points. Only these get a pop-up, so old results after a reload don't.
  const waiting = useRef(new Set<string>())

  /** The last over that has ended. A change means there may be new points. */
  const endedOver = overKey({ innings: lastBall.innings, over: lastBall.endsOver ? lastBall.over : lastBall.over - 1 })

  const refresh = useCallback(
    (signal?: AbortSignal) =>
      getMyPredictions(matchId, signal).then(
        (predictions) => {
          // This list may have been read just before a pick was saved, so keep a pick it doesn't have yet.
          setMine((old) => {
            const missing = (old ?? []).filter((p) => p.status === 'pending' && !predictions.some((q) => overKey(q) === overKey(p)))
            return [...missing, ...predictions]
          })
          for (const prediction of predictions) {
            const key = overKey(prediction)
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

  const add = useCallback((saved: Prediction) => {
    waiting.current.add(overKey(saved))
    // A refresh may have brought it already, so remove it before adding it.
    setMine((old) => [saved, ...(old ?? []).filter((p) => overKey(p) !== overKey(saved))])
  }, [])

  return { mine, justScored, add, refresh }
}

function showPoints({ over, points }: Prediction) {
  const title = `Over ${over}: ${points} points`
  if (points === 10) toast.success(title, { description: 'You got it exactly right.' })
  else if (points === 3) toast(title, { description: 'So close: one group away.' })
  else toast(title, { description: 'Not this time. Try the next over.' })
}

/**
 * How all fans voted on an over this fan has predicted. Null before that, or while loading.
 * They are loaded once more when the over starts: then voting is closed and the numbers are final.
 */
export function useVotes(matchId: string, prediction: Prediction | undefined, hasStarted: boolean) {
  const [loaded, setLoaded] = useState<{ key: string; votes: Votes } | null>(null)
  const innings = prediction?.innings
  const over = prediction?.over

  useEffect(() => {
    if (innings === undefined || over === undefined) return
    const abort = new AbortController()
    getVotes(matchId, { innings, over }, abort.signal).then(
      (votes) => setLoaded({ key: overKey({ innings, over }), votes }),
      () => {}, // Only an extra: without it the panel simply shows no votes.
    )
    return () => abort.abort()
  }, [matchId, innings, over, hasStarted])

  return prediction && loaded?.key === overKey(prediction) ? loaded.votes : null
}
