import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface Suggestion {
  text: string
  icon: LucideIcon
}

interface Props {
  suggestions: Suggestion[]
  disabled: boolean
  onPick: (question: string) => void
}

/** One row of questions. Fingers swipe it, a mouse uses the arrows or the wheel, and the Tab key moves it by itself. */
export function SuggestionRow({ suggestions, disabled, onPick }: Props) {
  const row = useRef<HTMLUListElement>(null)
  /** Is there more to see on this side? */
  const [more, setMore] = useState({ left: false, right: false })

  function measure() {
    const { scrollLeft, scrollWidth, clientWidth } = row.current!
    // A pixel of room, because browsers round these numbers.
    const left = scrollLeft > 1
    const right = scrollLeft + clientWidth < scrollWidth - 1
    setMore((old) => (old.left === left && old.right === right ? old : { left, right }))
  }

  useEffect(() => {
    const list = row.current!
    // Also runs once at the start, and when a hidden tab with this row is opened.
    const observer = new ResizeObserver(measure)
    observer.observe(list)

    function onWheel(event: WheelEvent) {
      if (event.deltaX !== 0 || event.ctrlKey) return // Already sideways, or zooming.
      const before = list.scrollLeft
      list.scrollLeft += event.deltaY
      // At either end the page scrolls as usual.
      if (list.scrollLeft !== before) event.preventDefault()
    }
    // Not React's onWheel, which isn't allowed to stop the page from scrolling.
    list.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      observer.disconnect()
      list.removeEventListener('wheel', onWheel)
    }
  }, [])

  // Other questions: back to the start.
  const texts = suggestions.map((suggestion) => suggestion.text).join()
  useEffect(() => {
    row.current!.scrollLeft = 0
    measure()
  }, [texts])

  function move(direction: 1 | -1) {
    const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    row.current!.scrollBy({ left: direction * row.current!.clientWidth * 0.7, behavior: isCalm ? 'instant' : 'smooth' })
  }

  return (
    <div className="relative">
      <ul
        ref={row}
        aria-label="Suggested questions"
        onScroll={measure}
        className={cn(
          'flex h-12 scroll-px-18 items-center gap-2 overflow-x-auto px-3 [scrollbar-width:none]',
          // Fades out only where there is more. With a mouse the text ends before the arrow, so the two never overlap.
          'pointer-fine:[--gone:2.5rem] [--gone:0rem] [--full:calc(var(--gone)+2rem)]',
          more.left && more.right && '[mask-image:linear-gradient(to_right,transparent_var(--gone),black_var(--full),black_calc(100%-var(--full)),transparent_calc(100%-var(--gone)))]',
          more.left && !more.right && '[mask-image:linear-gradient(to_right,transparent_var(--gone),black_var(--full))]',
          !more.left && more.right && '[mask-image:linear-gradient(to_right,black_calc(100%-var(--full)),transparent_calc(100%-var(--gone)))]',
        )}
      >
        {suggestions.map(({ text, icon: Icon }) => (
          <li key={text} className="shrink-0">
            <Button
              variant="outline"
              aria-disabled={disabled}
              onClick={() => onPick(text)}
              onFocus={({ currentTarget: button }) => {
                // Only for the keyboard: moving the row under a mouse would make the click miss.
                if (button.matches(':focus-visible')) button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
              }}
              // Looks small, but the invisible ::after keeps the area you can tap 44px high.
              className="relative h-9 gap-1.5 rounded-full px-3 font-sans text-[0.8125rem] font-normal after:absolute after:inset-x-0 after:-inset-y-1 focus-visible:outline-offset-0 aria-disabled:opacity-60 has-[>svg]:px-3 [&_svg]:size-3.5!"
            >
              <Icon className="text-primary" />
              {text}
            </Button>
          </li>
        ))}
      </ul>
      {more.left && <Arrow side="left" onClick={() => move(-1)} />}
      {more.right && <Arrow side="right" onClick={() => move(1)} />}
    </div>
  )
}

/** Only for a mouse. Keyboards and screen readers reach every question without it. */
function Arrow({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      // Keeps the focus where it was.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        'absolute top-1/2 hidden size-8 -translate-y-1/2 place-items-center rounded-full border border-input bg-card text-foreground shadow-md hover:bg-muted pointer-fine:grid',
        side === 'left' ? 'left-2' : 'right-2',
      )}
    >
      <Icon className="size-4" />
    </button>
  )
}
