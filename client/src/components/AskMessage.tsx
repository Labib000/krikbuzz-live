import { ChevronDown, CircleAlert, RotateCcw, Square, Volume2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { AskItem } from '@/hooks/use-ask'
import { cn } from '@/lib/utils'

interface Props {
  item: AskItem
  onRetry: () => void
  isReading: boolean
  /** Starts or stops reading the answer aloud. Missing if there is nothing to listen to. */
  onListen?: () => void
}

/** One question on the right, and its answer on the left. */
export function AskMessage({ item, onRetry, isReading, onListen }: Props) {
  const { question, reply, error } = item
  return (
    <>
      <div className="flex animate-in justify-end duration-200 fade-in slide-in-from-bottom-2">
        <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm wrap-anywhere text-primary-foreground">
          <span className="sr-only">You asked: </span>
          {question}
        </p>
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex h-5 items-center justify-between gap-3 text-xs leading-5 font-semibold">
          <p className="flex items-center gap-2 font-display">
            <img src="/favicon.svg" alt="" width="20" height="20" className="size-5" />
            Krikbuzz
          </p>
          {onListen && (
            <button
              type="button"
              onClick={onListen}
              // Looks small, but the invisible ::after keeps the area you can tap 44px high.
              className="relative flex items-center gap-1.5 rounded-md px-1 after:absolute after:-inset-x-2 after:-inset-y-3 hover:underline [&_svg]:size-4"
            >
              {isReading ? <Square aria-hidden="true" className="fill-current p-0.5" /> : <Volume2 aria-hidden="true" />}
              {isReading ? 'Stop' : 'Listen'}
              <span className="sr-only"> {isReading ? 'reading' : 'to the answer'}</span>
            </button>
          )}
        </div>
        {/* The key starts the entrance again when the dots become an answer. */}
        <div key={reply ? 'reply' : error ? 'error' : 'waiting'} className="animate-in duration-200 fade-in slide-in-from-bottom-1">
          {reply && (
            <>
              <p className="text-[0.9375rem] leading-relaxed wrap-anywhere">{reply.answer}</p>
              {reply.sources.length > 0 && <Facts answer={reply.answer} asOf={reply.asOf} sources={reply.sources} />}
            </>
          )}
          {error && (
            <>
              <p className="flex gap-1.5 text-sm text-destructive-foreground">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {error}
              </p>
              <Button variant="outline" onClick={onRetry} className="mt-2 rounded-full">
                <RotateCcw /> Try again
              </Button>
            </>
          )}
          {!reply && !error && <Thinking />}
        </div>
      </div>
    </>
  )
}

function Thinking() {
  return (
    <div className="flex h-6 items-center gap-1.5">
      <span className="sr-only">Looking it up</span>
      {[0, 150, 300].map((delay) => (
        <span key={delay} style={{ animationDelay: `${delay}ms` }} className="size-2 animate-bounce rounded-full bg-muted-foreground motion-reduce:animate-none" />
      ))}
    </div>
  )
}

/** The moment the answer belongs to, because the match moves on, and the facts it came from. */
function Facts({ answer, asOf, sources }: { answer: string; asOf: string; sources: string[] }) {
  const [isOpen, setIsOpen] = useState(false)
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  // Without AI the answer already is the facts, word for word. Don't show them twice.
  const hasMore = sources.join(' ') !== answer

  return (
    // scroll-mb: clear of the faded edge of the list.
    <div ref={box} className="scroll-mb-7 text-xs text-muted-foreground">
      <div className="flex min-h-9 flex-wrap items-center gap-x-3">
        <span className="tabular-nums">As of {asOf}</span>
        {hasMore && (
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={id}
            onClick={() => setIsOpen(!isOpen)}
            className="flex h-11 items-center gap-1 rounded-md font-semibold text-foreground hover:underline"
          >
            {isOpen ? 'Hide facts' : 'Show facts'}
            <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform duration-200', isOpen && 'rotate-180')} />
          </button>
        )}
      </div>
      {hasMore && (
        // From 0 to its full height: a grid row can be animated, "height: auto" can't.
        <div
          id={id}
          className={cn('grid transition-[grid-template-rows] duration-200 ease-out', isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}
          onTransitionEnd={() => isOpen && box.current?.scrollIntoView({ block: 'nearest' })}
        >
          <div className={cn('overflow-hidden', !isOpen && 'invisible')}>
            <ul className="grid gap-2 border-l-2 border-primary/50 py-0.5 pl-3">
              {sources.map((source) => (
                <li key={source} className="leading-relaxed wrap-anywhere">
                  {source}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
