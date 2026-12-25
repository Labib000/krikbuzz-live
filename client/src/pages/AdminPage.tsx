import { type FormEvent, type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/context'
import { BallFeed } from '@/components/BallFeed'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { type ConnectionStatus, useMatchSocket } from '@/hooks/use-match-socket'
import { simulate } from '@/lib/api'
import { inningsLabel } from '@/lib/cricket'

const MATCH_ID = 'demo'

const CONNECTION_TEXT: Record<ConnectionStatus, string> = {
  connecting: 'Connecting…',
  live: 'Live',
  reconnecting: 'Reconnecting…',
  offline: 'Offline',
}

/** This check only decides what to show. The server checks the role again on every admin request. */
export function AdminPage() {
  const { user, loading } = useAuth()
  return (
    <main id="main" className="mx-auto grid max-w-5xl gap-4 p-4">
      <title>Match control | Krikbuzz Live</title>
      {loading && (
        <>
          <h1 className="font-display text-2xl font-semibold md:text-3xl">Match control</h1>
          <p role="status" className="text-muted-foreground">
            Checking your account…
          </p>
        </>
      )}
      {!loading && user?.role === 'admin' && <MatchControl />}
      {!loading && user?.role !== 'admin' && <AdminsOnly isLoggedIn={user !== null} />}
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

function MatchControl() {
  const { match, balls, status } = useMatchSocket(MATCH_ID)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [sending, setSending] = useState(false)
  const last = balls.at(-1)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const count = Number(new FormData(event.currentTarget).get('balls'))
    setSending(true)
    setMessage('')
    setFailed(false)
    try {
      const { balls: bowled } = await simulate(MATCH_ID, count)
      setMessage(`Bowled ${bowled.length} extra ${bowled.length === 1 ? 'ball' : 'balls'}, up to number ${bowled.at(-1)?.seq}.`)
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong')
      setFailed(true)
    }
    setSending(false)
  }

  return (
    <>
      <h1 className="font-display text-2xl font-semibold md:text-3xl">Match control</h1>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Demo match" className="@container" bodyClassName="grid gap-6">
          {/* One line each in a narrow panel. The second column is wider, for "Match 12, 1st innings". */}
          <dl className="grid gap-x-4 gap-y-3 @xs:grid-cols-[2fr_3fr] @xs:gap-y-5">
            <Stat label="Connection">
              <span role="status">{CONNECTION_TEXT[status]}</span>
            </Stat>
            <Stat label="Now playing">{last ? inningsLabel(last.innings) : '–'}</Stat>
            <Stat label="Score">
              {last ? `${last.score.runs}/${last.score.wickets} (${last.score.overs})` : '–'}
            </Stat>
            <Stat label="Last ball number">{last ? last.seq : '–'}</Stat>
          </dl>

          <form onSubmit={onSubmit} className="grid gap-4 border-t pt-5">
            <fieldset>
              <legend className="text-sm font-medium">Extra balls</legend>
              {/* Two rows of three in a narrow panel, so each choice stays big enough for a thumb. */}
              <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 @xs:grid-cols-6">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <label key={n} className="relative cursor-pointer">
                    <input type="radio" name="balls" value={n} defaultChecked={n === 1} className="peer sr-only" />
                    <span className="grid h-11 place-items-center rounded-md font-semibold tabular-nums outline-offset-2 outline-ring peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2 hover:bg-card peer-checked:hover:bg-primary">
                      {n}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {/* Not `disabled`: that would throw the keyboard focus off the button while we wait. */}
            <Button type="submit" size="lg" aria-disabled={sending} className="aria-disabled:opacity-60">
              {sending ? 'Bowling…' : 'Bowl now'}
            </Button>
            <p role="status" className={failed ? 'min-h-5 text-sm text-destructive-foreground' : 'min-h-5 text-sm text-muted-foreground'}>
              {message}
            </p>
          </form>
        </Panel>
        <BallFeed match={match} balls={balls} />
      </div>
    </>
  )
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 @xs:block">
      <dt className="text-xs text-muted-foreground @xs:text-sm">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums @xs:text-base">{children}</dd>
    </div>
  )
}
