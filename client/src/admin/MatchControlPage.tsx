import type { BallMessage, MatchDetail } from '@krikbuzz/shared'
import { faBaseball, faSpinner } from '@fortawesome/free-solid-svg-icons'
import { type FormEvent, useCallback, useState } from 'react'
import { Icon } from '@/admin/Icon'
import { CONNECTION_TEXT, MATCH_ID } from '@/admin/match'
import { OversChart } from '@/admin/OversChart'
import { PicksChart } from '@/admin/PicksChart'
import { plural } from '@/admin/plural'
import { APPEAR } from '@/admin/Tile'
import { usePolling } from '@/admin/use-polling'
import { BallFeed } from '@/components/BallFeed'
import { RollingNumber } from '@/components/RollingNumber'
import { TeamCrest } from '@/components/TeamCrest'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { type ConnectionStatus, useMatchSocket } from '@/hooks/use-match-socket'
import { getCharts, simulate } from '@/lib/api'
import { inningsLabel, situation, teamBatting } from '@/lib/cricket'
import { cn } from '@/lib/utils'

const CHARTS_MS = 5000

/** Watch the match and bowl extra balls. */
export function MatchControlPage() {
  const { match, balls, status } = useMatchSocket(MATCH_ID)
  const ask = useCallback((signal: AbortSignal) => getCharts('7d', signal), [])
  const { data: charts, failed, reload } = usePolling(ask, CHARTS_MS)
  const waiting = failed ? <p className="py-10 text-center text-sm text-muted-foreground">Can’t load this graph. Trying again…</p> : <Skeleton className="h-56" />

  return (
    <div className="grid grid-cols-1 gap-4 lg:gap-5">
      <title>Match control | Admin | Krikbuzz Live</title>
      <ScoreCard match={match} last={balls.at(-1)} status={status} />
      <div className="grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-2">
        <div className="grid grid-cols-1 grid-rows-[auto_1fr] gap-4 lg:gap-5">
          <ExtraBalls onBowled={reload} />
          <Card aria-labelledby="overs-title" className={APPEAR}>
            <CardHeader>
              <CardTitle id="overs-title">Runs per over</CardTitle>
            </CardHeader>
            <CardContent>{charts ? <OversChart overs={charts.overs} /> : waiting}</CardContent>
          </Card>
        </div>
        {/* On phones above the feed, because that is very long. */}
        <Card aria-labelledby="picks-title" className={cn(APPEAR, 'xl:order-last xl:col-span-2')}>
          <CardHeader>
            <div>
              <CardTitle id="picks-title">What fans predict</CardTitle>
              <CardDescription>Runs in an over, last 7 days</CardDescription>
            </div>
          </CardHeader>
          <CardContent>{charts ? <PicksChart picks={charts.picks} /> : waiting}</CardContent>
        </Card>
        {/* The feed also belongs to the fan page. Here it gets the rounder corners of the cards. */}
        <div className="grid grid-cols-1 *:rounded-xl *:shadow-xs">
          <BallFeed match={match} balls={balls} />
        </div>
      </div>
    </div>
  )
}

function ScoreCard({ match, last, status }: { match: MatchDetail | null; last: BallMessage | undefined; status: ConnectionStatus }) {
  if (!match) return <Skeleton className="h-36 rounded-xl" />
  const innings = last?.innings ?? match.innings
  const score = last?.score ?? match.score
  const batting = teamBatting(match, innings)
  const bowling = teamBatting(match, innings + 1)
  return (
    <Card aria-label="Score" className={cn(APPEAR, 'gap-4 p-4 sm:p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <p>{inningsLabel(innings)}, simulated</p>
        <p role="status" className="flex items-center gap-2">
          <span aria-hidden="true" className={cn('size-2 rounded-full', status === 'live' ? 'bg-primary' : 'bg-six')} />
          {CONNECTION_TEXT[status]}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
        <div className="flex min-w-0 items-center gap-4">
          <TeamCrest team={batting} className="h-12 sm:h-14" />
          <div className="min-w-0">
            <h2 className="font-display text-lg leading-tight font-semibold sm:text-xl">{batting}</h2>
            <p className="text-sm text-muted-foreground">v {bowling}</p>
          </div>
        </div>
        <p className="font-display text-4xl leading-none font-bold sm:text-5xl">
          <RollingNumber value={score.runs} />
          <span aria-hidden="true">/</span>
          <span className="sr-only"> for </span>
          <RollingNumber value={score.wickets} />
        </p>
        <dl className="flex flex-wrap gap-x-7 gap-y-2">
          <Figure label="Overs" value={score.overs} />
          <Figure label="Run rate" value={score.runRate.toFixed(2)} />
          <Figure label="Last ball number" value={(last?.seq ?? match.lastSeq).toLocaleString()} />
        </dl>
      </div>
      {/* Always there, so the page doesn't jump when an innings ends. */}
      <p className="min-h-5 text-sm font-medium text-six-text">{situation(match, last) ?? 'First innings: no target yet'}</p>
    </Card>
  )
}

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg leading-tight font-bold tabular-nums">{value}</dd>
    </div>
  )
}

function ExtraBalls({ onBowled }: { onBowled: () => void }) {
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [sending, setSending] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const count = Number(new FormData(event.currentTarget).get('balls'))
    setSending(true)
    setMessage('')
    setFailed(false)
    try {
      const { balls: bowled } = await simulate(MATCH_ID, count)
      setMessage(`Bowled ${plural(bowled.length, 'extra ball')}, up to number ${bowled.at(-1)?.seq}.`)
      onBowled()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong')
      setFailed(true)
    }
    setSending(false)
  }

  return (
    <Card aria-labelledby="extra-title" className={cn(APPEAR, '@container')}>
      <CardHeader>
        <div>
          <CardTitle id="extra-title">Bowl extra balls</CardTitle>
          <CardDescription>They come on top of the one every 2.5 seconds.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4">
          <fieldset>
            <legend className="sr-only">How many</legend>
            {/* Two rows of three in a narrow card, so each choice stays big enough for a thumb. */}
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 @xs:grid-cols-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <label key={n} className="relative cursor-pointer">
                  <input type="radio" name="balls" value={n} defaultChecked={n === 1} className="peer sr-only" />
                  <span className="grid h-11 place-items-center rounded-md font-semibold tabular-nums outline-offset-2 outline-ring transition-colors peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2 hover:bg-card peer-checked:hover:bg-primary">
                    {n}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {/* Not `disabled`: that would throw the keyboard focus off the button while we wait. */}
          <Button type="submit" size="lg" aria-disabled={sending} className="aria-disabled:opacity-60">
            <Icon icon={sending ? faSpinner : faBaseball} className={sending ? 'animate-spin' : undefined} />
            {sending ? 'Bowling…' : 'Bowl now'}
          </Button>
          <p role="status" className={cn('min-h-5 text-sm', failed ? 'text-destructive-foreground' : 'text-muted-foreground')}>
            {message}
          </p>
        </form>
      </CardContent>
    </Card>
  )
}
