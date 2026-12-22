import { type Bucket, BUCKETS, type Votes } from '@krikbuzz/shared'
import { Lock } from 'lucide-react'
import * as m from 'motion/react-m'
import { countVotes } from '@/lib/predictions'
import { cn } from '@/lib/utils'

const WORDS: Record<Bucket, string> = { '0-5': 'Quiet', '6-10': 'Steady', '11+': 'Big' }

interface Props {
  over: number | null
  /** The bucket the fan picked. It can't be changed any more. */
  chosen?: Bucket
  /** The one being saved right now. */
  sending?: Bucket | null
  /** How everyone voted. Only known after choosing. */
  votes?: Votes | null
  /** Left out when the fan can't choose, e.g. when logged out. */
  onChoose?: (bucket: Bucket) => void
}

/** The three big buttons: how many runs will the over bring? */
export function BucketChoices({ over, chosen, sending = null, votes = null, onChoose }: Props) {
  const locked = sending !== null || chosen !== undefined
  return (
    <div role="group" aria-label={over ? `Runs in over ${over}` : 'Runs in the next over'} className="grid grid-cols-3 gap-2">
      {BUCKETS.map((bucket) => {
        const isChosen = bucket === chosen
        const share = votes && Math.round((votes[bucket] / countVotes(votes)) * 100)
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
              'relative flex h-32 flex-col items-center justify-center overflow-hidden rounded-lg border bg-muted transition-[color,background-color,border-color,scale,padding]',
              // Makes room for the votes at the bottom.
              votes && 'pb-6',
              isChosen && 'border-primary bg-primary text-primary-foreground',
              !isChosen && locked && 'text-muted-foreground',
              bucket === sending && 'animate-pulse border-primary',
              !locked && onChoose && 'border-input hover:border-primary active:scale-[0.97]',
              (locked || !onChoose) && 'cursor-default',
            )}
          >
            <BallPath bucket={bucket} isChosen={isChosen} />
            <span className="mt-1 font-display text-2xl leading-none font-semibold">{bucket}</span>
            <span className="sr-only"> runs, </span>
            <span className="mt-1 flex items-center gap-1 text-sm leading-tight">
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
            {share !== null && (
              <span className="absolute inset-x-0 bottom-0 h-6 text-xs leading-6 font-semibold tabular-nums">
                <m.span
                  aria-hidden="true"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: share / 100 }}
                  transition={{ duration: 0.5, ease: 'easeOut' }}
                  className={cn('absolute inset-0 origin-left', isChosen ? 'bg-primary-foreground/20' : 'bg-primary/20')}
                />
                <span className="sr-only">, chosen by </span>
                <span className="relative">{share}%</span>
                <span className="sr-only"> of fans</span>
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** What the ball does: it rolls, bounces, or flies over the rope. `steps` is its way there, seen from where it ends. */
const PATHS: Record<Bucket, { line: string; x: number; y: number; steps: { x: number[]; y: number[] } }> = {
  '0-5': { line: 'M8 31H40', x: 48, y: 30, steps: { x: [-40, 0], y: [0, 0] } },
  '6-10': { line: 'M8 31Q19 4 30 31Q38 14 46 31', x: 51, y: 25, steps: { x: [-43, -32, -21, -13, 0], y: [5, -9, 5, -4, 0] } },
  '11+': { line: 'M8 31Q24 -4 50 8', x: 55, y: 11, steps: { x: [-47, -28, 0], y: [19, -4, 0] } },
}

function BallPath({ bucket, isChosen }: { bucket: Bucket; isChosen: boolean }) {
  const { line, x, y, steps } = PATHS[bucket]
  return (
    <svg viewBox="0 0 72 40" aria-hidden="true" className="h-10 w-18">
      <path d="M4 36H68" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
      <path d={line} fill="none" stroke="currentColor" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" strokeDasharray="0.1 4.5" />
      {/* The rope at the edge of the field. */}
      {bucket === '11+' && <path d="M46 36V29M46 30Q53 34 60 30M60 36V29" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
      {/* The ball travels once, when it is chosen. initial={false}: not when an old choice is loaded. */}
      <m.g initial={false} animate={isChosen ? steps : { x: 0, y: 0 }} transition={{ duration: 0.6, ease: 'easeOut' }}>
        <circle cx={x} cy={y} r="5.5" fill="#c8232a" stroke="#fff" strokeWidth="1.25" />
        <path d={`M${x - 2} ${y - 4}Q${x + 1.5} ${y} ${x - 2} ${y + 4}`} fill="none" stroke="#fff" strokeWidth="1" />
      </m.g>
    </svg>
  )
}
