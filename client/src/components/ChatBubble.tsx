import type { ChatMessage } from '@krikbuzz/shared'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Readable on a card in both themes. A fan always gets the same one. */
const NAME_COLORS = [
  'text-primary',
  'text-six-text',
  'text-wicket-text',
  'text-[color-mix(in_srgb,var(--primary),var(--six-text))]',
  'text-muted-foreground',
]

interface Props {
  message: ChatMessage
  isMine: boolean
  /** False when the message before it is from the same fan, so the name isn't repeated. */
  startsGroup: boolean
  /** Only given to admins. */
  onDelete?: () => void
}

export function ChatBubble({ message, isMine, startsGroup, onDelete }: Props) {
  const { name, text, ts, userId } = message
  const color = NAME_COLORS[userId % NAME_COLORS.length]
  const time = new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

  return (
    <div className={cn('flex gap-2', isMine && 'justify-end')}>
      {!isMine && (
        // Keeps its width without the letter, so the bubbles of a group line up.
        <span aria-hidden="true" className={cn('w-7 shrink-0', color)}>
          {startsGroup && (
            <span className="flex size-7 items-center justify-center rounded-full border border-current text-xs font-semibold">
              {name.charAt(0).toUpperCase()}
            </span>
          )}
        </span>
      )}
      <div className={cn('flex min-w-0 max-w-[85%] flex-col', isMine ? 'items-end' : 'items-start')}>
        <p className={cn('mb-1 flex max-w-full items-baseline gap-2 text-xs', !startsGroup && 'sr-only')}>
          <span className={cn('truncate font-semibold', isMine ? 'sr-only' : color)}>{isMine ? 'You' : name}</span>
          <time dateTime={ts} className="text-muted-foreground tabular-nums">
            {time}
          </time>
        </p>
        <div className="flex max-w-full items-center gap-1">
          <p className={cn('min-w-0 rounded-lg px-3 py-2 text-sm wrap-anywhere', isMine ? 'order-last bg-primary/15' : 'bg-muted')}>
            {text}
          </p>
          {onDelete && (
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 text-muted-foreground"
              aria-label={`Delete message from ${name}`}
              onClick={onDelete}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
