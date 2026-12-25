import type { AdminCharts, AdminStatus, AiFeature, ChartRange } from '@krikbuzz/shared'
import { faBullseye, faEye, faRobot, faUsers } from '@fortawesome/free-solid-svg-icons'
import { useCallback, useState } from 'react'
import { ActivityChart } from '@/admin/ActivityChart'
import { formatTime, stepName } from '@/admin/dates'
import { NewestFans } from '@/admin/NewestFans'
import { OversChart } from '@/admin/OversChart'
import { plural } from '@/admin/plural'
import { Sparkline } from '@/admin/Sparkline'
import { APPEAR, Tile } from '@/admin/Tile'
import { usage } from '@/admin/usage'
import { UsageMeter } from '@/admin/UsageMeter'
import { usePolling } from '@/admin/use-polling'
import { useStatus } from '@/admin/use-status'
import { useAuth } from '@/auth/context'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { getCharts } from '@/lib/api'
import { cn } from '@/lib/utils'

const CHARTS_MS = 10_000

const RANGES: { value: ChartRange; label: string }[] = [
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
]
const FEATURE_NAMES: Record<AiFeature, string> = {
  commentary: 'Commentary',
  ask: 'Ask the match',
  summary: 'Innings summary',
}

/** The first page of the admin area: how the site is doing right now. */
export function OverviewPage() {
  const { user } = useAuth()
  const [range, setRange] = useState<ChartRange>('24h')
  const status = useStatus()
  // The answer remembers its range: until the new numbers are here, the old ones must keep their old labels.
  const ask = useCallback(async (signal: AbortSignal) => ({ range, ...(await getCharts(range, signal)) }), [range])
  const charts = usePolling(ask, CHARTS_MS)
  const failed = status.failed || charts.failed

  return (
    <div className="grid grid-cols-1 gap-4 lg:gap-5">
      <title>Overview | Admin | Krikbuzz Live</title>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-lg font-semibold">
            {greeting()}, {user?.name}
          </p>
          <LiveNote failed={failed} at={status.at} />
        </div>
        <ToggleGroup label="Time range" value={range} onChange={setRange} options={RANGES} className="max-sm:w-full" />
      </div>
      {status.data && charts.data ? (
        <Numbers status={status.data} charts={charts.data} range={charts.data.range} isOld={charts.isOld} />
      ) : (
        <Loading failed={failed} />
      )}
    </div>
  )
}

function greeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

function LiveNote({ failed, at }: { failed: boolean; at: Date | null }) {
  return (
    <p role="status" className={cn('mt-0.5 flex items-center gap-2 text-sm', failed ? 'font-medium text-destructive-foreground' : 'text-muted-foreground')}>
      <span aria-hidden="true" className="relative flex size-2">
        {!failed && <span className="absolute inset-0 animate-ping rounded-full bg-primary opacity-60 motion-reduce:hidden" />}
        <span className={cn('relative size-2 rounded-full', failed ? 'bg-wicket' : 'bg-primary')} />
      </span>
      {!failed && 'Updates by itself every few seconds'}
      {failed && (at ? `Can’t reach the server. These numbers are from ${formatTime(at.toISOString())}. Trying again…` : 'Can’t load the numbers. Trying again…')}
    </p>
  )
}

function Numbers({ status, charts, range, isOld }: { status: AdminStatus; charts: AdminCharts; range: ChartRange; isOld: boolean }) {
  const { activity, fans, overs } = charts
  const period = range === '24h' ? 'in 24 hours' : 'in 7 days'
  const added = (measure: 'users' | 'predictions') => activity.reduce((sum, point) => sum + point[measure], 0)
  const line = (measure: 'users' | 'predictions', word: string) =>
    activity.map((point) => ({ title: stepName(point.at, range), value: point[measure], text: plural(point[measure], word) }))
  const mostFans = Math.max(0, ...fans.map((point) => point.fans))
  const used = status.ai.reduce((sum, ai) => sum + ai.used, 0)
  const limit = status.ai.reduce((sum, ai) => sum + ai.limit, 0)
  const runs = overs.reduce((sum, over) => sum + over.runs, 0)
  const wickets = overs.reduce((sum, over) => sum + over.wickets, 0)

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:gap-5 xl:grid-cols-4">
        <Tile order={0} label="Fans online" icon={faEye} value={status.fansOnline} note={fans.length > 1 ? `Most in 24 hours: ${mostFans.toLocaleString()}` : 'Collecting the graph…'}>
          {fans.length > 1 && <Sparkline points={fans.map(({ at, fans }) => ({ title: `From ${formatTime(at)}`, value: fans, text: `Up to ${plural(fans, 'fan')}` }))} />}
        </Tile>
        <Tile order={1} label="AI calls today" icon={faRobot} value={used} note={`of ${limit.toLocaleString()} free ones`}>
          <UsageMeter used={used} limit={limit} />
        </Tile>
        <Tile order={2} label="Users" icon={faUsers} value={status.users} note={<Added count={added('users')} period={period} />} to="/admin/users">
          <Sparkline points={line('users', 'new user')} />
        </Tile>
        <Tile order={3} label="Predictions" icon={faBullseye} value={status.predictions} note={<Added count={added('predictions')} period={period} />}>
          <Sparkline points={line('predictions', 'prediction')} />
        </Tile>
      </div>

      <div style={{ animationDelay: '200ms' }} className={cn(APPEAR, 'grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-3 xl:*:first:col-span-2')}>
        <ActivityChart points={activity} range={range} isOld={isOld} />
        <Card aria-labelledby="ai-title">
          <CardHeader>
            <CardTitle id="ai-title">AI calls by feature</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {status.ai.map(({ feature, used, limit }) => (
              <Feature key={feature} name={FEATURE_NAMES[feature]} used={used} limit={limit} />
            ))}
            <p className="mt-auto border-t pt-4 text-sm text-muted-foreground">
              At the limit, a feature goes on with answers written by code. Google starts counting again at midnight in California. The chat check isn’t
              counted here.
            </p>
          </CardContent>
        </Card>
      </div>

      <div style={{ animationDelay: '280ms' }} className={cn(APPEAR, 'grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-3 xl:*:first:col-span-2')}>
        <Card aria-labelledby="overs-title">
          <CardHeader>
            <div>
              <CardTitle id="overs-title">Runs per over</CardTitle>
              <CardDescription>
                {overs.length === 0 ? 'The innings is about to start' : `This innings: ${runs}/${wickets} in ${plural(overs.length, 'over')}`}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <OversChart overs={overs} />
          </CardContent>
        </Card>
        <NewestFans />
      </div>
    </>
  )
}

function Added({ count, period }: { count: number; period: string }) {
  if (count === 0) return <>None new {period}</>
  return (
    <>
      <span className="font-semibold text-primary">+{count.toLocaleString()}</span> {period}
    </>
  )
}

function Feature({ name, used, limit }: { name: string; used: number; limit: number }) {
  const { isUsedUp, isNearly } = usage(used, limit)
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <p className="font-medium">{name}</p>
        <p className="text-muted-foreground tabular-nums">
          {/* In words too, because not everyone sees the colour. */}
          {isUsedUp && <span className="font-medium text-destructive-foreground">Limit reached: </span>}
          {isNearly && <span className="font-medium text-six-text">Nearly used up: </span>}
          {used.toLocaleString()} of {limit.toLocaleString()}
        </p>
      </div>
      <UsageMeter used={used} limit={limit} label={name} />
    </div>
  )
}

function Loading({ failed }: { failed: boolean }) {
  // The line at the top already says what is wrong.
  if (failed) return null
  return (
    <>
      <p className="sr-only">Loading the numbers</p>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:gap-5 xl:grid-cols-4">
        {[1, 2, 3, 4].map((tile) => (
          <Skeleton key={tile} className="h-40 rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-3 xl:*:first:col-span-2">
        <Skeleton className="h-88 rounded-xl" />
        <Skeleton className="h-88 rounded-xl" />
      </div>
    </>
  )
}
