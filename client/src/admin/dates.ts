import type { ChartRange } from '@krikbuzz/shared'

/** "24 Dec 2026", in the style of the visitor's own country. */
export const formatDay = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })

/** "24 Dec, 18:05" */
export const formatMoment = (iso: string) =>
  new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** "18:05" */
export const formatTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** "Today", "Yesterday" or "Wed, 23 Dec" */
export function dayName(iso: string) {
  const date = new Date(iso)
  const isDay = (daysAgo: number) => {
    const day = new Date()
    day.setDate(day.getDate() - daysAgo)
    return date.toDateString() === day.toDateString()
  }
  if (isDay(0)) return 'Today'
  if (isDay(1)) return 'Yesterday'
  return date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

/** "just now", "5 min ago", "3 h ago", "2 days ago" */
export function timeAgo(iso: string) {
  const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}

/** One step of a graph: "Fri, 18:00 to 19:00" or "Fri, 25 Dec". */
export function stepName(at: string, range: ChartRange) {
  const start = new Date(at)
  if (range === '7d') return start.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
  const end = String((start.getHours() + 1) % 24).padStart(2, '0')
  return `${start.toLocaleDateString([], { weekday: 'short' })}, ${at.slice(11)} to ${end}${at.slice(13)}`
}
