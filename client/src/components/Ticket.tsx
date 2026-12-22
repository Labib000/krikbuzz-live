import { type BallMessage, type Bucket, BUCKETS, type Prediction } from '@krikbuzz/shared'
import * as m from 'motion/react-m'
import { useVotes } from '@/hooks/use-my-predictions'
import { countVotes, progress } from '@/lib/predictions'
import { cn } from '@/lib/utils'

/** The runs from 0 to 16 share the width of the bar. An over rarely brings more. */
const BAR_RUNS = 17
const PARTS: Record<Bucket, string> = { '0-5': 'flex-6', '6-10': 'flex-5', '11+': 'flex-6' }

interface Props {
  matchId: string
  /** The over being bowled now, or the next one if an over has just ended. */
  over: number
  hasStarted: boolean
  /** The balls of this over so far. */
  balls: BallMessage[]
  prediction: Prediction | undefined
}

/** Follows the over being bowled: what the fan said, and how close it is. */
export function Ticket({ matchId, over, hasStarted, balls, prediction }: Props) {
  const votes = useVotes(matchId, prediction, hasStarted)
  const runs = balls.reduce((sum, ball) => sum + ball.runs, 0)
  const now = prediction && progress(prediction.bucket, runs)
  const sameVotes = prediction && votes ? votes[prediction.bucket] - 1 : 0
  const others = votes ? countVotes(votes) - 1 : 0

  return (
    <section aria-label={`Your ticket for over ${over}`} className="relative rounded-lg border border-dashed border-input bg-muted/50 px-4 py-3 text-sm">
      {/* The two holes at the sides of a paper ticket. */}
      <span aria-hidden="true" className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rounded-full border-r border-dashed border-input bg-card" />
      <span aria-hidden="true" className="absolute top-1/2 -right-2 size-4 -translate-y-1/2 rounded-full border-l border-dashed border-input bg-card" />

      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-muted-foreground tabular-nums">
          Over {over}, {hasStarted ? 'now' : 'up next'}
        </h3>
        <p className="tabular-nums">
          <span className="font-display text-xl leading-none font-semibold">{runs}</span> {runs === 1 ? 'run' : 'runs'} so far
        </p>
      </div>

      <div aria-hidden="true" className="relative my-3 flex h-2 gap-0.5">
        {BUCKETS.map((bucket) => (
          <span
            key={bucket}
            className={cn(
              'rounded-full',
              PARTS[bucket],
              bucket !== prediction?.bucket && 'bg-input/40',
              bucket === prediction?.bucket && (now?.state === 'past' ? 'bg-muted-foreground' : 'bg-primary'),
            )}
          />
        ))}
        {/* The ball slides along the bar as runs are scored. */}
        <m.span
          initial={false}
          animate={{ left: `${((Math.min(runs, BAR_RUNS - 1) + 0.5) / BAR_RUNS) * 100}%` }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          className="absolute top-1/2 -mt-2 -ml-2 size-4 rounded-full border-2 border-white bg-wicket shadow-sm"
        />
      </div>

      {prediction ? (
        <>
          <p className="flex flex-wrap justify-between gap-x-3">
            <span>
              You said <strong className="font-semibold tabular-nums">{prediction.bucket}</strong>
            </span>
            <span className={cn('font-semibold', now?.state === 'in' ? 'text-primary' : 'text-muted-foreground')}>
              {hasStarted ? now?.text : 'Starts on the next ball'}
            </span>
          </p>
          <p className="mt-1 min-h-4 text-xs text-muted-foreground tabular-nums">{votes && agreement(sameVotes, others)}</p>
        </>
      ) : (
        <>
          <p>{hasStarted ? 'You didn’t predict this one.' : 'You haven’t picked yet.'}</p>
          <p className="mt-1 text-xs text-muted-foreground">{hasStarted ? 'The next one is open above.' : 'Last chance: it’s still open above.'}</p>
        </>
      )}
    </section>
  )
}

function agreement(same: number, others: number) {
  if (others === 0) return 'You were the only one to predict this over.'
  return `${same} of ${others} other ${others === 1 ? 'fan' : 'fans'} said the same.`
}
