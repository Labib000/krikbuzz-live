import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/auth/context'
import { RequestError } from '@/lib/api'

/**
 * Asks the server again and again while somebody is looking. `ask` must stay the same function between draws
 * (useCallback): a new one means a new question. Until its answer is here, `data` still has the old one.
 */
export function usePolling<T>(ask: (signal: AbortSignal) => Promise<T>, everyMs: number) {
  const { logout } = useAuth()
  const [answer, setAnswer] = useState<{ ask: typeof ask; data: T; at: Date } | null>(null)
  const [failed, setFailed] = useState(false)
  /** Going up by one asks at once. */
  const [round, setRound] = useState(0)

  useEffect(() => {
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let busy = false

    async function load() {
      clearTimeout(timer)
      if (busy || document.hidden) return
      busy = true
      try {
        const data = await ask(abort.signal)
        setAnswer({ ask, data, at: new Date() })
        setFailed(false)
      } catch (err) {
        if (abort.signal.aborted) return
        // The login has expired.
        if (err instanceof RequestError && err.status === 401) return logout()
        setFailed(true)
      }
      busy = false
      // Counted from the answer, so a slow server never gets several requests at once.
      timer = setTimeout(load, everyMs)
    }

    void load()
    // Hidden: `load` stops asking. Visible again: ask at once.
    document.addEventListener('visibilitychange', load)
    return () => {
      abort.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [ask, everyMs, round, logout])

  const reload = useCallback(() => setRound((n) => n + 1), [])
  return { data: answer?.data ?? null, at: answer?.at ?? null, isOld: answer?.ask !== ask, failed, reload }
}
