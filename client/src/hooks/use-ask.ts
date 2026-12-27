import type { AskResponse } from '@krikbuzz/shared'
import { useEffect, useRef, useState } from 'react'
import { useReadAloud } from '@/hooks/use-read-aloud'
import { askMatch } from '@/lib/api'

/** Older questions go. */
const KEPT = 20

export interface AskItem {
  id: number
  question: string
  /** Spoken questions get a spoken answer. */
  byVoice: boolean
  /** Neither a reply nor an error: still waiting. */
  reply?: AskResponse
  error?: string
}

export interface Ask {
  /** Oldest first, like a chat. */
  items: AskItem[]
  /** What the fan has typed. */
  text: string
  setText: (text: string) => void
  waiting: boolean
  ask: (question: string, byVoice?: boolean) => void
  retry: (item: AskItem) => void
  clear: () => void
  /** Can this browser read answers aloud? */
  canRead: boolean
  /** The answer that is being read aloud now. */
  readingId: number | null
  readAloud: (item: AskItem) => void
  /** Stops reading, and keeps an answer that is still on its way silent. */
  stopReading: () => void
}

/** The conversation of "Ask the match". The page keeps it, so it survives switching tabs and turning the phone. */
export function useAsk(matchId: string): Ask {
  const [items, setItems] = useState<AskItem[]>([])
  const [text, setText] = useState('')
  const nextId = useRef(1)
  const abort = useRef<AbortController | null>(null)
  const { canRead, readingId, read, stop } = useReadAloud()
  /** The question whose answer will be read aloud when it arrives. */
  const readNext = useRef<number | null>(null)
  const waiting = items.some((item) => !item.reply && !item.error)

  // Leaving the page: the answer is no longer needed.
  useEffect(() => () => abort.current?.abort(), [])

  async function load({ id, question, byVoice }: AskItem) {
    stop()
    readNext.current = byVoice ? id : null
    const controller = new AbortController()
    abort.current = controller
    let result: Pick<AskItem, 'reply' | 'error'>
    try {
      result = { reply: await askMatch(matchId, question, controller.signal) }
    } catch (err) {
      result = { error: err instanceof Error ? err.message : 'Something went wrong' }
    }
    if (controller.signal.aborted) return
    setItems((old) => old.map((item) => (item.id === id ? { id, question, byVoice, ...result } : item)))
    if (result.reply && readNext.current === id && !document.hidden) read(id, result.reply.answer)
  }

  function ask(question: string, byVoice = false) {
    if (waiting || !question) return
    const item = { id: nextId.current++, question, byVoice }
    setItems((old) => [...old, item].slice(-KEPT))
    void load(item)
  }

  /** Asks again in the same place. */
  function retry({ id, question, byVoice }: AskItem) {
    if (waiting) return
    setItems((old) => old.map((item) => (item.id === id ? { id, question, byVoice } : item)))
    void load({ id, question, byVoice })
  }

  function stopReading() {
    readNext.current = null
    stop()
  }

  function clear() {
    abort.current?.abort()
    stopReading()
    setItems([])
  }

  function readAloud({ id, reply }: AskItem) {
    if (reply) read(id, reply.answer)
  }

  return { items, text, setText, waiting, ask, retry, clear, canRead, readingId, readAloud, stopReading }
}
