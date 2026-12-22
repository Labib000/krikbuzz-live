import { type BallMessage, type LeaderboardRow, type MatchDetail, type MatchEvent, WS_PATH } from '@krikbuzz/shared'
import { useEffect, useState } from 'react'
import { getLeaderboard, getMatch } from '@/lib/api'

/** How many recent balls to load at first and to keep on screen. */
const FEED_SIZE = 60
/** A ball comes every 2.5 s, so this much silence means the connection is dead. */
const SILENCE_MS = 10_000
const MAX_RETRY_MS = 10_000

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting'

export interface LiveMatch {
  match: MatchDetail | null
  /** Oldest first. */
  balls: BallMessage[]
  /** Null until it has loaded. */
  leaderboard: LeaderboardRow[] | null
  status: ConnectionStatus
}

const EMPTY: LiveMatch = { match: null, balls: [], leaderboard: null, status: 'connecting' }

/**
 * Follows a match over a WebSocket. It remembers the last seq it received, and
 * after a lost connection asks for everything after it, so no ball is missed.
 */
export function useMatchSocket(matchId: string): LiveMatch {
  const [state, setState] = useState<LiveMatch>(EMPTY)

  useEffect(() => {
    const abort = new AbortController()
    let ws: WebSocket | null = null
    let lastSeq: number | null = null
    let failures = 0
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let silenceTimer: ReturnType<typeof setTimeout> | undefined
    // A long replay can be thousands of balls. Collecting them avoids redrawing the page for each one.
    let fresh: BallMessage[] = []
    let drawTimer: ReturnType<typeof setTimeout> | undefined

    async function connect() {
      clearTimeout(retryTimer)
      try {
        if (lastSeq === null) {
          const match = await getMatch(matchId, abort.signal)
          lastSeq = Math.max(0, match.lastSeq - FEED_SIZE)
          setState((old) => ({ ...old, match }))
        }
      } catch {
        if (!abort.signal.aborted) retry()
        return
      }
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
      const query = new URLSearchParams({ matchId, since: String(lastSeq) })
      const socket = new WebSocket(`${scheme}://${location.host}${WS_PATH}?${query}`)
      ws = socket
      watchForSilence()
      socket.onopen = () => {
        setState((old) => ({ ...old, status: 'live' }))
        // Only balls are replayed, so load the leaderboard again after each connection.
        // If this fails, the next one arrives by itself at the end of the over.
        getLeaderboard(matchId, abort.signal).then(showLeaderboard, () => {})
      }
      socket.onmessage = (message: MessageEvent<string>) => {
        const event = JSON.parse(message.data) as MatchEvent
        if (event.type === 'ball') onBall(event)
        else if (event.type === 'leaderboard') showLeaderboard(event.leaderboard)
      }
      socket.onclose = () => {
        if (ws === socket) retry()
      }
    }

    function showLeaderboard(leaderboard: LeaderboardRow[]) {
      setState((old) => ({ ...old, leaderboard }))
    }

    function onBall(ball: BallMessage) {
      if (lastSeq !== null && ball.seq <= lastSeq) return
      lastSeq = ball.seq
      failures = 0
      watchForSilence()
      fresh.push(ball)
      drawTimer ??= setTimeout(draw, 50)
    }

    function draw() {
      drawTimer = undefined
      const added = fresh
      fresh = []
      setState((old) => ({ ...old, balls: [...old.balls, ...added].slice(-FEED_SIZE) }))
    }

    /** Waits longer after each failure. The random part stops every fan reconnecting at the same moment. */
    function retry() {
      ws = null
      clearTimeout(silenceTimer)
      clearTimeout(retryTimer)
      setState((old) => ({ ...old, status: 'reconnecting' }))
      const longest = Math.min(MAX_RETRY_MS, 500 * 2 ** failures)
      failures += 1
      retryTimer = setTimeout(connect, longest / 2 + (Math.random() * longest) / 2)
    }

    /** A phone changing networks often gets no "close" event, so silence counts as one. */
    function watchForSilence() {
      clearTimeout(silenceTimer)
      silenceTimer = setTimeout(dropSocket, SILENCE_MS)
    }

    function dropSocket() {
      const old = ws
      if (!old) return
      retry() // Clears `ws`, so the old socket's own close event is ignored.
      old.onmessage = null
      old.close()
    }

    /** Back online: don't wait for the timer. */
    function onOnline() {
      failures = 0
      if (ws) dropSocket()
      else retry()
    }

    window.addEventListener('offline', dropSocket)
    window.addEventListener('online', onOnline)
    void connect()

    return () => {
      abort.abort()
      window.removeEventListener('offline', dropSocket)
      window.removeEventListener('online', onOnline)
      for (const timer of [retryTimer, silenceTimer, drawTimer]) clearTimeout(timer)
      const old = ws
      ws = null
      if (old) {
        old.onmessage = null
        old.close()
      }
      setState(EMPTY)
    }
  }, [matchId])

  return state
}
