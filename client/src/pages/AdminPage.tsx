import { type FormEvent, useState } from 'react'
import { useAuth } from '@/auth/context'
import { BallFeed } from '@/components/BallFeed'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { useMatchSocket } from '@/hooks/use-match-socket'
import { simulate } from '@/lib/api'
import { inningsLabel } from '@/lib/cricket'

const MATCH_ID = 'demo'

/** This check only decides what to show. The server checks the role again on every admin request. */
export function AdminPage() {
  const { user, loading } = useAuth()
  if (loading) return <main role="status">Checking your account…</main>
  if (user?.role !== 'admin') {
    return (
      <main>
        <h1 className="text-xl font-bold">Admins only</h1>
        <p className="mt-2 text-muted-foreground">Log in with the admin account to control the match.</p>
      </main>
    )
  }
  return <MatchControl />
}

function MatchControl() {
  const { balls, status } = useMatchSocket(MATCH_ID)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const last = balls.at(-1)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const count = Number(new FormData(event.currentTarget).get('balls'))
    setSending(true)
    setMessage('')
    try {
      const { balls: bowled } = await simulate(MATCH_ID, count)
      setMessage(`Bowled ${bowled.length} extra ${bowled.length === 1 ? 'ball' : 'balls'}, up to number ${bowled.at(-1)?.seq}.`)
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong')
    }
    setSending(false)
  }

  return (
    <main className="grid gap-4">
      <h1 className="text-xl font-bold">Match control</h1>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Demo match</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums sm:grid-cols-4">
            <Stat label="Connection" value={status === 'live' ? 'Live' : 'Connecting…'} />
            <Stat label="Now playing" value={last ? inningsLabel(last.innings) : '–'} />
            <Stat label="Score" value={last ? `${last.score.runs}/${last.score.wickets} (${last.score.overs})` : '–'} />
            <Stat label="Last ball number" value={last ? String(last.seq) : '–'} />
          </dl>
          <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
            <div className="grid gap-2">
              <Label htmlFor="balls">Extra balls</Label>
              <select id="balls" name="balls" className="h-11 rounded-md border bg-card px-3 text-base">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={sending} className="h-11">
              {sending ? 'Bowling…' : 'Bowl now'}
            </Button>
          </form>
          <p role="status" className="min-h-5 text-sm text-muted-foreground">
            {message}
          </p>
        </CardContent>
      </Card>
      <BallFeed balls={balls.slice(-10)} />
    </main>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
}
