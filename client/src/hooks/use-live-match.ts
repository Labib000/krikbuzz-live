import type { BallMessage, MatchDetail } from '@krikbuzz/shared'
import { useEffect, useState } from 'react'
import { getBalls, getMatch } from '@/lib/api'

const POLL_MS = 1500
/** How many recent balls to load at first and to keep on screen. */
const FEED_SIZE = 60

export interface LiveMatch {
  match: MatchDetail | null
  /** Oldest first. */
  balls: BallMessage[]
  /** Set while the server can't be reached. The last known score stays on screen. */
  error: string | null
}

/** Keeps a match up to date by asking for new balls. WebSockets replace the polling in the next step. */
export function useLiveMatch(matchId: string): LiveMatch {
  const [state, setState] = useState<LiveMatch>({ match: null, balls: [], error: null })

  useEffect(() => {
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let lastSeq: number | null = null

    async function refresh() {
      try {
        const match = await getMatch(matchId, abort.signal)
        const since: number = lastSeq ?? Math.max(0, match.lastSeq - FEED_SIZE)
        const fresh = await getBalls(matchId, since, abort.signal)
        lastSeq = fresh.at(-1)?.seq ?? since
        setState((old) => ({ match, balls: [...old.balls, ...fresh].slice(-FEED_SIZE), error: null }))
      } catch {
        if (abort.signal.aborted) return
        setState((old) => ({ ...old, error: 'Can’t reach the server. Trying again…' }))
      }
      // Set after the reply arrives, so slow requests never pile up.
      if (!abort.signal.aborted) timer = setTimeout(refresh, POLL_MS)
    }
    void refresh()

    return () => {
      abort.abort()
      clearTimeout(timer)
      setState({ match: null, balls: [], error: null })
    }
  }, [matchId])

  return state
}
