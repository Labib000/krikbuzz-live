import type { ActivityPoint, ChartRange } from '@krikbuzz/shared'
import { useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { AXIS_TEXT, axisTop, LINES } from '@/admin/axis'
import { stepName } from '@/admin/dates'
import { plural } from '@/admin/plural'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTable, ChartTooltip } from '@/components/ui/chart'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

type Measure = 'predictions' | 'messages' | 'users'

const MEASURES: { id: Measure; label: string; word: string }[] = [
  { id: 'predictions', label: 'Predictions', word: 'prediction' },
  { id: 'messages', label: 'Messages', word: 'message' },
  { id: 'users', label: 'New users', word: 'new user' },
]

/** What fans did, one measure at a time: they have very different sizes, so together the small ones would look flat. */
export function ActivityChart({ points, range, isOld }: { points: ActivityPoint[]; range: ChartRange; isOld: boolean }) {
  const [measure, setMeasure] = useState<Measure>('predictions')
  const isStill = useReducedMotion()
  const { label, word } = MEASURES.find(({ id }) => id === measure)!
  const total = points.reduce((sum, point) => sum + point[measure], 0)
  const period = range === '24h' ? 'the last 24 hours' : 'the last 7 days'

  return (
    <Card aria-labelledby="activity-title">
      <CardHeader>
        <div>
          <CardTitle id="activity-title">Activity</CardTitle>
          <CardDescription>
            {plural(total, word)} in {period}
          </CardDescription>
        </div>
        <ToggleGroup
          label="Show"
          value={measure}
          onChange={setMeasure}
          options={MEASURES.map(({ id, label }) => ({ value: id, label }))}
          className="max-sm:w-full"
        />
      </CardHeader>
      <CardContent className="relative">
        <div className={cn('transition-opacity', isOld && 'opacity-50')}>
          <ChartContainer className="h-64">
            <AreaChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--primary)" stopOpacity={0.35} />
                  <stop offset="1" stopColor="var(--primary)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="at" tickFormatter={(at: string) => tick(at, range)} tick={AXIS_TEXT} tickLine={false} axisLine={false} tickMargin={10} minTickGap={28} />
              <YAxis allowDecimals={false} tick={AXIS_TEXT} tickLine={false} axisLine={false} width={36} tickFormatter={(value: number) => value.toLocaleString()} tickCount={LINES} domain={[0, (highest: number) => axisTop(highest, 4)]} />
              <ChartTooltip<ActivityPoint>
                cursor={{ stroke: 'var(--input)' }}
                describe={(point) => ({
                  title: stepName(point.at, range),
                  value: plural(point[measure], word),
                  // Otherwise the end of the line looks as if everyone just left.
                  note: point === points.at(-1) ? 'So far' : undefined,
                })}
              />
              <Area
                dataKey={measure}
                name={label}
                type="monotone"
                stroke="var(--primary)"
                strokeWidth={2}
                fill="url(#activity-fill)"
                activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }}
                isAnimationActive={!isStill}
                animationDuration={600}
              />
            </AreaChart>
          </ChartContainer>
        </div>
        {total === 0 && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center pb-8 text-sm text-muted-foreground">
            {/* The background keeps the lines of the graph out of the words. */}
            <span className="bg-card px-3 py-1">
              No {word}s in {period}.
            </span>
          </p>
        )}
        <ChartTable
          caption={`${label} in ${period}`}
          head={[range === '24h' ? 'Hour' : 'Day', label]}
          rows={points.map((point) => [stepName(point.at, range), point[measure]])}
        />
      </CardContent>
    </Card>
  )
}

/** Below the graph: "18:00" or "Fri". */
const tick = (at: string, range: ChartRange) =>
  range === '24h' ? at.slice(11) : new Date(at).toLocaleDateString([], { weekday: 'short' })
