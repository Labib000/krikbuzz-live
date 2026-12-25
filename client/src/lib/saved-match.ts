import type { BallMessage, InningsSummary, MatchDetail } from '@krikbuzz/shared'

/** Raise the number when the shape of a ball or a match changes, so older saves are ignored. */
const KEY = 'krikbuzz-last-match-1'

/** What a fan can still see without internet. No chat or leaderboard: those hold other fans' names. */
export interface SavedMatch {
  match: MatchDetail
  /** Oldest first, and never empty. */
  balls: BallMessage[]
  summary?: InningsSummary | null
}

export function saveMatch(saved: SavedMatch) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {
    // Storage is full or blocked. The live match works without it.
  }
}

export function loadSavedMatch(matchId: string): SavedMatch | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SavedMatch | null
    return saved?.match.id === matchId ? saved : null
  } catch {
    return null
  }
}

/** "12:05", or "25 Dec, 12:05" if it wasn't today. */
export function formatUpdated(ts: string) {
  const date = new Date(ts)
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  if (date.toDateString() === new Date().toDateString()) return time
  return `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`
}

/** Says that the score is old, and how old. The newest ball knows when it was bowled. */
export function offlineText(lastBall: BallMessage | undefined) {
  return lastBall ? `Offline, last updated ${formatUpdated(lastBall.ts)}.` : 'Offline.'
}
