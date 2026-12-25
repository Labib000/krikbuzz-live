import type { OverPoint } from '@krikbuzz/shared'
import { useReducedMotion } from 'motion/react'
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { AXIS_TEXT, axisTop, LINES } from '@/admin/axis'
import { plural } from '@/admin/plural'
import { ChartContainer, ChartTable, ChartTooltip } from '@/components/ui/chart'

const OVERS = 20

/** Runs in each over of an innings, with a red dot for every wicket. Cricket fans call this a Manhattan. */
export function OversChart({ overs }: { overs: OverPoint[] }) {
  const isStill = useReducedMotion()
  // Always 20 places, so you can see how far the innings is and the bars never change their width.
  const all = Array.from({ length: OVERS }, (_, i): OverPoint => overs.find(({ over }) => over === i + 1) ?? { over: i + 1, runs: 0, wickets: 0 })

  return (
    <div className="relative">
      <ChartContainer className="h-56">
        <ComposedChart data={all} margin={{ top: 28, right: 0, bottom: 0, left: 0 }} barCategoryGap="18%">
          <CartesianGrid vertical={false} />
          <XAxis dataKey="over" tick={AXIS_TEXT} tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={12} />
          <YAxis allowDecimals={false} tick={AXIS_TEXT} tickLine={false} axisLine={false} width={28} tickCount={LINES} domain={[0, (highest: number) => axisTop(highest, 12)]} />
          <ChartTooltip<OverPoint>
            cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
            describe={({ over, runs, wickets }) =>
              over > (overs.at(-1)?.over ?? 0)
                ? { title: `Over ${over}`, value: 'Not bowled yet' }
                : { title: `Over ${over}`, value: plural(runs, 'run'), note: wickets > 0 ? plural(wickets, 'wicket') : undefined }
            }
          />
          <Bar dataKey="runs" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={!isStill} animationDuration={500} />
          {/* An invisible line along the tops of the bars, only for its dots. Labels on the bars would be missing in an over without runs. */}
          <Line dataKey="runs" stroke="none" dot={WicketDots} activeDot={false} isAnimationActive={false} />
        </ComposedChart>
      </ChartContainer>
      <p aria-hidden="true" className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-xs bg-primary" /> Runs in the over
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-wicket" /> Wicket
        </span>
      </p>
      <ChartTable caption="Runs and wickets in each over" head={['Over', 'Runs', 'Wickets']} rows={overs.map(({ over, runs, wickets }) => [over, runs, wickets])} />
    </div>
  )
}

/** Recharts calls this for every over and says where the top of its bar is. The dots stand above it. */
function WicketDots({ cx = 0, cy = 0, payload }: { cx?: number; cy?: number; payload?: OverPoint }) {
  return (
    <g key={payload?.over}>
      {Array.from({ length: payload?.wickets ?? 0 }, (_, i) => (
        <circle key={i} cx={cx} cy={cy - 7 - i * 9} r={3.5} fill="var(--wicket)" />
      ))}
    </g>
  )
}
