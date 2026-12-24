import type { AskResponse } from '@krikbuzz/shared'
import { useEffect, useRef, useState } from 'react'
import { askMatch } from '@/lib/api'

/** Older questions go. */
const KEPT = 20

export interface AskItem {
  id: number
  question: string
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
  ask: (question: string) => void
  retry: (item: AskItem) => void
  clear: () => void
}

/** The conversation of "Ask the match". The page keeps it, so it survives switching tabs and turning the phone. */
export function useAsk(matchId: string): Ask {
  const [items, setItems] = useState<AskItem[]>([])
  const [text, setText] = useState('')
  const nextId = useRef(1)
  const abort = useRef<AbortController | null>(null)
  const waiting = items.some((item) => !item.reply && !item.error)

  // Leaving the page: the answer is no longer needed.
  useEffect(() => () => abort.current?.abort(), [])

  async function load({ id, question }: AskItem) {
    const controller = new AbortController()
    abort.current = controller
    let result: Pick<AskItem, 'reply' | 'error'>
    try {
      result = { reply: await askMatch(matchId, question, controller.signal) }
    } catch (err) {
      result = { error: err instanceof Error ? err.message : 'Something went wrong' }
    }
    if (controller.signal.aborted) return
    setItems((old) => old.map((item) => (item.id === id ? { id, question, ...result } : item)))
  }

  function ask(question: string) {
    if (waiting || !question) return
    const item = { id: nextId.current++, question }
    setItems((old) => [...old, item].slice(-KEPT))
    void load(item)
  }

  /** Asks again in the same place. */
  function retry({ id, question }: AskItem) {
    if (waiting) return
    setItems((old) => old.map((item) => (item.id === id ? { id, question } : item)))
    void load({ id, question })
  }

  function clear() {
    abort.current?.abort()
    setItems([])
  }

  return { items, text, setText, waiting, ask, retry, clear }
}
