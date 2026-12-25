import { useReducedMotion } from 'motion/react'
import { Area, AreaChart } from 'recharts'
import { ChartContainer, ChartTooltip } from '@/components/ui/chart'

export interface SparkPoint {
  title: string
  value: number
  /** The value in words, such as "3 predictions". */
  text: string
}

/** A small line without numbers. The important one is written above it, so this is for the eye only. */
export function Sparkline({ points }: { points: SparkPoint[] }) {
  const isStill = useReducedMotion()
  return (
    <div aria-hidden="true">
      <ChartContainer className="h-10">
        <AreaChart data={points} margin={{ top: 4, right: 4, bottom: 1, left: 4 }} accessibilityLayer={false}>
          <ChartTooltip<SparkPoint> cursor={{ stroke: 'var(--input)' }} describe={({ title, text }) => ({ title, value: text })} />
          <Area
            dataKey="value"
            type="monotone"
            stroke="var(--primary)"
            strokeWidth={2}
            fill="var(--primary)"
            fillOpacity={0.12}
            activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
            isAnimationActive={!isStill}
            animationDuration={600}
          />
        </AreaChart>
      </ChartContainer>
    </div>
  )
}
