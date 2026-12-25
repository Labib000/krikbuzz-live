import { CHAT_PAGE_SIZE, type ChatMessage } from '@krikbuzz/shared'
import { useState } from 'react'
import { MATCH_ID } from '@/admin/match'
import { getOlderChat } from '@/lib/api'

/** Everything we have, oldest first and without gaps. */
interface History {
  /** The live chat this was made from. */
  chat: ChatMessage[] | null
  all: ChatMessage[]
  /** There was a full page, so the server may have older messages. */
  wasFull: boolean
  reachedStart: boolean
  /** How many of the newest are on the screen. */
  shown: number
}

const START: History = { chat: null, all: [], wasFull: false, reachedStart: false, shown: CHAT_PAGE_SIZE }

/** Joins the live chat, which only keeps the newest messages, with the older ones loaded here. */
export function useChatHistory(chat: ChatMessage[] | null) {
  const [history, setHistory] = useState(START)
  /** Hidden at once, without waiting for the news to come back over the WebSocket. */
  const [deleted, setDeleted] = useState<number[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Set while drawing, so a new message is never one draw late.
  if (chat && chat !== history.chat) setHistory(addLive(history, chat))

  async function loadOlder() {
    if (loading) return
    setError(null)
    const shown = history.shown + CHAT_PAGE_SIZE
    // New messages pushed enough old ones down, so we already have the next page.
    if (history.all.length >= shown || history.reachedStart) return setHistory({ ...history, shown })
    const before = history.all[0].id
    setLoading(true)
    try {
      const older = await getOlderChat(MATCH_ID, before)
      setHistory((now) =>
        // Started again while we waited: these messages would leave a gap.
        now.all[0]?.id === before
          ? { ...now, all: [...older, ...now.all], reachedStart: older.length < CHAT_PAGE_SIZE, shown }
          : now,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
    setLoading(false)
  }

  const { all, wasFull, reachedStart, shown } = history
  const isMoreHere = all.length > shown
  return {
    messages: history.chat && all.filter(({ id }) => !deleted.includes(id)).slice(-shown),
    hasOlder: isMoreHere || wasFull,
    reachedStart: reachedStart && !isMoreHere,
    loadOlder,
    loading,
    error,
    remove: (id: number) => setDeleted((old) => [...old, id]),
  }
}

function addLive(old: History, chat: ChatMessage[]): History {
  const first = chat[0]?.id ?? 0
  // After a long break without internet there can be a gap between what we have and the new messages. Then start again.
  const isJoined = old.all.some((message) => message.id >= first)
  if (!isJoined) return { ...START, chat, all: chat, wasFull: chat.length >= CHAT_PAGE_SIZE }
  // From the first live message on, the live chat is right: a message missing there was deleted.
  const all = [...old.all.filter((message) => message.id < first), ...chat]
  return { ...old, chat, all, wasFull: old.wasFull || all.length >= CHAT_PAGE_SIZE }
}
