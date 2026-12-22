import { Link, Outlet } from 'react-router'
import { useAuth } from '@/auth/context'
import { Button } from '@/components/ui/button'

export function Layout() {
  const { user, loading, logout } = useAuth()

  return (
    <div className="mx-auto max-w-2xl p-4">
      <header className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-2">
        <Link to="/" className="text-xl font-bold">
          Krikbuzz Live
        </Link>
        <nav aria-label="Account" className="flex items-center gap-1">
          {user && (
            <>
              <span className="max-w-32 truncate px-2 text-sm text-muted-foreground">{user.name}</span>
              {user.role === 'admin' && (
                <Button asChild variant="ghost" className="h-11">
                  <Link to="/admin">Control</Link>
                </Button>
              )}
              <Button variant="ghost" className="h-11" onClick={logout}>
                Log out
              </Button>
            </>
          )}
          {!user && !loading && (
            <>
              <Button asChild variant="ghost" className="h-11">
                <Link to="/login">Log in</Link>
              </Button>
              <Button asChild className="h-11">
                <Link to="/signup">Sign up</Link>
              </Button>
            </>
          )}
        </nav>
      </header>
      <Outlet />
    </div>
  )
}
