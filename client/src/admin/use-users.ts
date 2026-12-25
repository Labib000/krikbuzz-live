import type { AdminUserPage, UserFilter } from '@krikbuzz/shared'
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/auth/context'
import { getUsers, RequestError } from '@/lib/api'

/** One page of the users list. While the next one loads, `data` still holds the old one and `isOld` is true. */
export function useUsers(search: string, filter: UserFilter, page: number) {
  const { logout } = useAuth()
  const wanted = JSON.stringify([search, filter, page])
  const [loaded, setLoaded] = useState<{ wanted: string; data: AdminUserPage } | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Going up by one loads the same page again. */
  const [round, setRound] = useState(0)

  useEffect(() => {
    // Typing fast starts many searches. Leaving one stops it, so an old answer can't replace a newer one.
    const abort = new AbortController()
    getUsers({ search, filter, page }, abort.signal).then(
      (data) => {
        setLoaded({ wanted: JSON.stringify([search, filter, page]), data })
        setError(null)
      },
      (err: unknown) => {
        if (abort.signal.aborted) return
        // The login has expired.
        if (err instanceof RequestError && err.status === 401) return logout()
        setError(err instanceof Error ? err.message : 'Something went wrong')
      },
    )
    return () => abort.abort()
  }, [search, filter, page, round, logout])

  const reload = useCallback(() => setRound((n) => n + 1), [])
  return { data: loaded?.data ?? null, isOld: loaded?.wanted !== wanted, error, reload }
}
