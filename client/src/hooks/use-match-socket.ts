import {
  type BallMessage,
  type ChatMessage,
  firstInningsOfMatch,
  type InningsSummary,
  type LeaderboardRow,
  type MatchDetail,
  type MatchEvent,
  WS_PATH,
} from '@krikbuzz/shared'
import { useEffect, useRef, useState } from 'react'
import { getChat, getLeaderboard, getMatch, getSummaries } from '@/lib/api'
import { loadSavedMatch, saveMatch } from '@/lib/saved-match'

/** Balls to keep from before the current match, so the feed isn't empty when a new match starts. */
const OLDER_BALLS = 30
/** More new balls than this at once means we are catching up, not watching live. */
const LIVE_BATCH = 6
const CHAT_SIZE = 100
/** A ball comes every 2.5 s, so this much silence means the connection is dead. */
const SILENCE_MS = 10_000
/** A tab nobody has looked at for this long disconnects, so the server doesn't write commentary for it. */
const HIDDEN_MS = 60_000
const MAX_RETRY_MS = 10_000
/** How long to wait before loading the leaderboard, chat and summary again after a failure. */
const LOAD_RETRY_MS = 5_000
/** After this many failures in a row (about 5 s) we call it offline. A server restart is usually shorter. */
const OFFLINE_AFTER = 5
/** On a very slow connection, show the saved match after this long. */
const SHOW_SAVED_MS = 3_000
/** How often to save the match for the next time there is no internet. */
const SAVE_MS = 5_000

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline'

export interface LiveMatch {
  match: MatchDetail | null
  /** The current match and a few balls before it, oldest first. */
  balls: BallMessage[]
  /** The newest ball, if it was just bowled. Null after a replay, so old balls are never celebrated. */
  liveBall: BallMessage | null
  /** Null until it has loaded. */
  leaderboard: LeaderboardRow[] | null
  /** Oldest first. Null until it has loaded. */
  chat: ChatMessage[] | null
  /** Of the innings that ended last. Undefined until it has loaded, null if no innings has ended yet. */
  summary: InningsSummary | null | undefined
  /** The batting team of a summary that arrived while watching, for screen readers. */
  newSummaryOf: string | null
  /** The leaderboard, chat or summary couldn't be loaded. It is tried again by itself. */
  loadFailed: boolean
  /** The server hasn't answered yet, so this is the match saved in this browser on the last visit. */
  fromSaved: boolean
  status: ConnectionStatus
}

const EMPTY: LiveMatch = {
  match: null,
  balls: [],
  liveBall: null,
  leaderboard: null,
  chat: null,
  summary: undefined,
  newSummaryOf: null,
  loadFailed: false,
  fromSaved: false,
  status: 'connecting',
}

/**
 * Follows a match over a WebSocket. It remembers the last seq it received, and
 * after a lost connection asks for everything after it, so no ball is missed.
 */
export function useMatchSocket(matchId: string): LiveMatch {
  const [state, setState] = useState<LiveMatch>(EMPTY)
  useSaveForOffline(state)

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
    let loadTimer: ReturnType<typeof setTimeout> | undefined
    let connectedAt = 0
    let drawnAt = 0
    let connecting = false
    let paused = false
    let hiddenTimer: ReturnType<typeof setTimeout> | undefined
    let showingSaved = false

    async function connect() {
      // Coming back online can ask for a connection while one is already being made.
      if (connecting || ws || paused) return
      connecting = true
      try {
        if (lastSeq === null) {
          const match = await getMatch(matchId, abort.signal)
          // From the first ball of the match, so the browser can work out the whole scorecard.
          lastSeq = Math.max(0, Math.min(match.firstSeq - 1, match.lastSeq - OLDER_BALLS))
          // A saved match was only for looking at. Starting empty means it can't leave a gap or an old ball behind.
          showingSaved = false
          setState({ ...EMPTY, match })
        }
      } catch {
        if (abort.signal.aborted) return
        showSaved()
        retry()
        return
      } finally {
        connecting = false
      }
      if (paused || abort.signal.aborted) return
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
      const query = new URLSearchParams({ matchId, since: String(lastSeq) })
      const socket = new WebSocket(`${scheme}://${location.host}${WS_PATH}?${query}`)
      ws = socket
      watchForSilence()
      socket.onopen = () => {
        connectedAt = Date.now()
        setState((old) => ({ ...old, status: 'live' }))
        // Only balls are replayed, so load the rest again after each connection.
        void loadTheRest()
      }
      socket.onmessage = (message: MessageEvent<string>) => {
        const event = JSON.parse(message.data) as MatchEvent
        if (event.type === 'ball') onBall(event)
        else if (event.type === 'leaderboard') showLeaderboard(event.leaderboard)
        else if (event.type === 'chat') {
          setState((old) => {
            // The history we just loaded may already have this message.
            if (old.chat?.some((message) => message.id === event.id)) return old
            return { ...old, chat: [...(old.chat ?? []), event].slice(-CHAT_SIZE) }
          })
        } else if (event.type === 'chat-deleted') {
          setState((old) => ({ ...old, chat: old.chat?.filter((message) => message.id !== event.id) ?? null }))
        } else if (event.type === 'summary') {
          showSummary(event)
          setState((old) => ({ ...old, newSummaryOf: event.battingTeam }))
        }
      }
      socket.onclose = () => {
        if (ws === socket) retry()
      }
    }

    /** Can't reach the server: show the match from the last visit, if there is one, until we can. */
    function showSaved() {
      if (lastSeq !== null || showingSaved) return
      const saved = loadSavedMatch(matchId)
      if (!saved) return
      showingSaved = true
      setState((old) => ({ ...old, ...saved, loadFailed: true, fromSaved: true, status: 'offline' }))
    }

    async function loadTheRest() {
      clearTimeout(loadTimer)
      try {
        const [leaderboard, history, summaries] = await Promise.all([
          getLeaderboard(matchId, abort.signal),
          getChat(matchId, abort.signal),
          getSummaries(matchId, abort.signal),
        ])
        showLeaderboard(leaderboard)
        showChatHistory(history)
        showSummary(summaries[0] ?? null)
        setState((old) => ({ ...old, loadFailed: false }))
      } catch {
        if (abort.signal.aborted) return
        setState((old) => ({ ...old, loadFailed: true }))
        loadTimer = setTimeout(loadTheRest, LOAD_RETRY_MS)
      }
    }

    function showLeaderboard(leaderboard: LeaderboardRow[]) {
      setState((old) => ({ ...old, leaderboard }))
    }

    /** A newer one can arrive over the WebSocket while the stored one loads, so the later innings wins. */
    function showSummary(summary: InningsSummary | null) {
      setState((old) => (old.summary && old.summary.innings > (summary?.innings ?? 0) ? old : { ...old, summary }))
    }

    function showChatHistory(history: ChatMessage[]) {
      // Messages can arrive over the WebSocket while the history loads. Keep the ones it doesn't have.
      const newest = history.at(-1)?.id ?? 0
      setState((old) => ({ ...old, chat: [...history, ...(old.chat ?? []).filter((message) => message.id > newest)] }))
    }

    function onBall(ball: BallMessage) {
      if (lastSeq !== null && ball.seq <= lastSeq) return
      lastSeq = ball.seq
      failures = 0
      watchForSilence()
      fresh.push(ball)
      // A single live ball is drawn at once. Right after connecting or another draw, more may follow, so collect them.
      const isBusy = Date.now() - Math.max(connectedAt, drawnAt) < 1000
      drawTimer ??= setTimeout(draw, isBusy ? 50 : 0)
    }

    function draw() {
      drawTimer = undefined
      drawnAt = Date.now()
      const added = fresh
      fresh = []
      // What comes in the first second after connecting may be a replay.
      const isLive = Date.now() - connectedAt > 1000 && added.length <= LIVE_BATCH
      setState((old) => ({
        ...old,
        balls: currentMatchBalls([...old.balls, ...added]),
        liveBall: isLive ? (added.at(-1) ?? null) : null,
      }))
    }

    /** Waits longer after each failure. The random part stops every fan reconnecting at the same moment. */
    function retry() {
      ws = null
      clearTimeout(silenceTimer)
      clearTimeout(retryTimer)
      if (paused) return
      const longest = Math.min(MAX_RETRY_MS, 500 * 2 ** failures)
      failures += 1
      // onLine is false only without any network. A dead Wi-Fi or a server that is down shows up as failures.
      const isOffline = !navigator.onLine || showingSaved || failures >= OFFLINE_AFTER
      setState((old) => ({ ...old, status: isOffline ? 'offline' : 'reconnecting' }))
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

    /** Hidden for a while: disconnect. Visible again: reconnect with the last seq, so every missed ball still arrives. */
    function onVisibility() {
      clearTimeout(hiddenTimer)
      if (document.hidden) {
        hiddenTimer = setTimeout(() => {
          paused = true
          if (ws) dropSocket()
          else clearTimeout(retryTimer)
        }, HIDDEN_MS)
      } else if (paused) {
        paused = false
        failures = 0
        void connect()
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('offline', dropSocket)
    window.addEventListener('online', onOnline)
    const savedTimer = setTimeout(showSaved, SHOW_SAVED_MS)
    void connect()

    return () => {
      abort.abort()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('offline', dropSocket)
      window.removeEventListener('online', onOnline)
      for (const timer of [savedTimer, hiddenTimer, retryTimer, silenceTimer, drawTimer, loadTimer]) clearTimeout(timer)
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

/** Saves what is on the screen every few seconds and when the page is left, so it can be shown without internet. */
function useSaveForOffline(state: LiveMatch) {
  // A ref, so the timer below always sees the newest state without starting again after every ball.
  const latest = useRef(state)
  useEffect(() => {
    latest.current = state
  }, [state])

  useEffect(() => {
    let savedSeq: number | undefined
    function save() {
      const { match, balls, summary, fromSaved } = latest.current
      const seq = balls.at(-1)?.seq
      if (!match || seq === undefined || seq === savedSeq || fromSaved) return
      savedSeq = seq
      saveMatch({ match, balls, summary })
    }
    const timer = setInterval(save, SAVE_MS)
    // Phones often close a page in the background without any other warning.
    document.addEventListener('visibilitychange', save)
    window.addEventListener('pagehide', save)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', save)
      window.removeEventListener('pagehide', save)
    }
  }, [])
}

/** Drops balls of earlier matches, apart from the last few. */
function currentMatchBalls(balls: BallMessage[]) {
  const last = balls.at(-1)
  if (!last) return balls
  const start = balls.findIndex((ball) => ball.innings >= firstInningsOfMatch(last.innings))
  return balls.slice(Math.max(0, start - OLDER_BALLS))
}
