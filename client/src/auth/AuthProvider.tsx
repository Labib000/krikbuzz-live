import type { AuthResponse, PublicUser } from '@krikbuzz/shared'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { AuthContext } from '@/auth/context'
import { getMe, getToken, RequestError, saveToken } from '@/lib/api'

const RETRY_MS = 3000

/** Knows who is logged in and shares it with every component through useAuth(). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null)
  const [loading, setLoading] = useState(() => getToken() !== null)

  // After a reload we only have the token, so ask the server who it belongs to.
  useEffect(() => {
    if (getToken() === null) return
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined

    async function restore() {
      try {
        const me = await getMe(abort.signal)
        setUser(me.user)
      } catch (err) {
        if (abort.signal.aborted) return
        // Only a 401 means the token is bad. If the server is just unreachable, keep it and try again.
        if (err instanceof RequestError && err.status === 401) saveToken(null)
        else {
          timer = setTimeout(restore, RETRY_MS)
          return
        }
      }
      setLoading(false)
    }
    void restore()

    return () => {
      abort.abort()
      clearTimeout(timer)
    }
  }, [])

  function setSession(session: AuthResponse) {
    saveToken(session.token)
    setUser(session.user)
    setLoading(false)
  }
  // useCallback keeps it the same function, so effects that use it don't run again on every render.
  const logout = useCallback(() => {
    saveToken(null)
    setUser(null)
  }, [])

  return <AuthContext value={{ user, loading, setSession, logout }}>{children}</AuthContext>
}
