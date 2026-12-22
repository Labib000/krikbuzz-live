import type { Prediction } from '@krikbuzz/shared'
import * as m from 'motion/react-m'
import { overKey } from '@/hooks/use-my-predictions'
import { cn } from '@/lib/utils'

const SHOWN = 5

/** The last five results as small chips, newest first. */
export function RecentResults({ mine, justScored }: { mine: Prediction[]; justScored: string | null }) {
  const results = mine.filter((prediction) => prediction.status !== 'pending').slice(0, SHOWN)
  return (
    <div>
      <h3 className="mb-2 text-sm text-muted-foreground">Your last results</h3>
      {results.length === 0 ? (
        <p className="flex h-14 items-center justify-center rounded-md border border-dashed border-input text-sm text-muted-foreground">
          They will show up here.
        </p>
      ) : (
        <ul className="grid grid-cols-5 gap-1.5">
          {results.map((prediction) => (
            <ResultChip key={overKey(prediction)} prediction={prediction} isNew={overKey(prediction) === justScored} />
          ))}
        </ul>
      )}
    </div>
  )
}

function ResultChip({ prediction: { over, bucket, status, points }, isNew }: { prediction: Prediction; isNew: boolean }) {
  const isVoid = status === 'void'
  return (
    <m.li
      initial={isNew ? { scale: 0.6, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 400, damping: 18 }}
      className={cn(
        'flex h-14 flex-col items-center justify-center rounded-md border tabular-nums',
        points === 10 && 'border-six bg-six text-six-foreground',
        points === 3 && 'border-primary bg-primary/10',
        !points && 'bg-muted text-muted-foreground',
      )}
    >
      <span aria-hidden="true" className="font-display text-base leading-tight font-semibold">
        {isVoid ? '–' : points ? `+${points}` : 0}
      </span>
      <span aria-hidden="true" className="text-xs">
        Ov {over}
      </span>
      <span className="sr-only">
        Over {over}: you said {bucket}, {isVoid ? 'but it was not bowled' : `${points} points`}
      </span>
    </m.li>
  )
}
