import type { AuthResponse, PublicUser } from '@krikbuzz/shared'
import { createContext, useContext } from 'react'

export interface Auth {
  user: PublicUser | null
  /** True while a saved token is being checked after a reload. */
  loading: boolean
  /** Call with the server's reply to a signup or login. */
  setSession: (session: AuthResponse) => void
  logout: () => void
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside AuthProvider')
  return auth
}
