import { type Bucket, BUCKETS } from '@krikbuzz/shared'
import { Lock } from 'lucide-react'
import * as m from 'motion/react-m'
import { cn } from '@/lib/utils'

const WORDS: Record<Bucket, string> = { '0-5': 'Quiet', '6-10': 'Steady', '11+': 'Big' }

interface Props {
  over: number | null
  /** The bucket the fan picked. It can't be changed any more. */
  chosen?: Bucket
  sending?: boolean
  /** Left out when the fan can't choose, e.g. when logged out. */
  onChoose?: (bucket: Bucket) => void
}

/** The three big buttons: how many runs will the over bring? */
export function BucketChoices({ over, chosen, sending = false, onChoose }: Props) {
  const locked = sending || chosen !== undefined
  return (
    <div role="group" aria-label={over ? `Runs in over ${over}` : 'Runs in the next over'} className="grid grid-cols-3 gap-2">
      {BUCKETS.map((bucket) => {
        const isChosen = bucket === chosen
        return (
          <button
            key={bucket}
            type="button"
            disabled={!onChoose}
            // Not `disabled` here: that would take the keyboard focus away right after choosing.
            aria-disabled={locked}
            aria-pressed={isChosen}
            onClick={() => !locked && onChoose?.(bucket)}
            className={cn(
              'flex h-20 flex-col items-center justify-center rounded-md border transition-colors',
              isChosen && 'border-primary bg-primary text-primary-foreground',
              !isChosen && (locked || !onChoose) && 'text-muted-foreground',
              !isChosen && !locked && onChoose && 'border-input bg-muted hover:border-primary active:bg-card',
              (locked || !onChoose) && 'cursor-default',
            )}
          >
            <span className="font-display text-3xl leading-none font-bold">{bucket}</span>
            <span className="sr-only"> runs, </span>
            <span className="mt-1 flex items-center gap-1 text-sm">
              {isChosen && (
                <m.span
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  <Lock className="size-3.5" aria-hidden="true" />
                </m.span>
              )}
              {WORDS[bucket]}
            </span>
          </button>
        )
      })}
    </div>
  )
}
