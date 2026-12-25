import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/context'
import { Layout } from '@/components/Layout'
import { Button } from '@/components/ui/button'

/** Downloaded only when an admin opens it, so fans don't wait for code they never use. */
const AdminApp = lazy(() => import('@/admin/AdminApp').catch(() => ({ default: LoadFailed })))

/** The door to the admin area. It only decides what to show: the server checks the role again on every admin request. */
export function AdminPage() {
  const { user, loading } = useAuth()
  if (loading) return <Waiting text="Checking your account…" />
  if (user?.role === 'admin') {
    return (
      <Suspense fallback={<Waiting text="Opening the admin area…" />}>
        <AdminApp />
      </Suspense>
    )
  }
  return (
    <Layout>
      <main id="main" className="min-h-[60svh] p-4">
        <title>Admins only | Krikbuzz Live</title>
        <AdminsOnly isLoggedIn={user !== null} />
      </main>
    </Layout>
  )
}

function Waiting({ text }: { text: string }) {
  return (
    <main id="main" className="grid min-h-svh place-items-center p-4">
      <title>Admin | Krikbuzz Live</title>
      <p role="status" className="text-muted-foreground">
        {text}
      </p>
    </main>
  )
}

/** No internet, or a new version of the site has replaced the file this page asked for. */
function LoadFailed() {
  return (
    <main id="main" className="grid min-h-svh place-content-center justify-items-center gap-4 p-4 text-center">
      <title>Admin | Krikbuzz Live</title>
      <h1 className="font-display text-2xl font-semibold">Couldn’t open the admin area</h1>
      <p className="text-muted-foreground">Check your connection and try again.</p>
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </main>
  )
}

function AdminsOnly({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <section className="mx-auto mt-[10vh] w-full max-w-md rounded-lg border bg-card p-6">
      <h1 className="font-display text-2xl font-semibold">Admins only</h1>
      <p className="mt-2 text-muted-foreground">
        {isLoggedIn
          ? 'Your account can’t control the match, but you can watch it live.'
          : 'Log in with the admin account to control the match.'}
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        {!isLoggedIn && (
          <Button asChild>
            <Link to="/login">Log in</Link>
          </Button>
        )}
        <Button asChild variant={isLoggedIn ? 'default' : 'outline'}>
          <Link to="/">Go to the live match</Link>
        </Button>
      </div>
    </section>
  )
}
