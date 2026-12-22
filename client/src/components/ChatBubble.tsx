import { type ChatMessage, isSticker } from '@krikbuzz/shared'
import { Trash2 } from 'lucide-react'
import { FanAvatar } from '@/components/FanAvatar'
import { Sticker } from '@/components/Sticker'
import { Button } from '@/components/ui/button'
import { fanColour } from '@/lib/fans'
import { cn } from '@/lib/utils'

interface Props {
  message: Pick<ChatMessage, 'userId' | 'name' | 'avatar' | 'text' | 'ts'>
  isMine: boolean
  /** The first of several messages in a row from one fan has the name, and the last one has the time. */
  startsGroup: boolean
  endsGroup: boolean
  /** Only given to admins. */
  onDelete?: () => void
}

export function ChatBubble({ message, isMine, startsGroup, endsGroup, onDelete }: Props) {
  const { name, avatar, text, ts, userId } = message
  const time = (
    <time dateTime={ts} className={endsGroup ? 'text-[0.6875rem] tabular-nums' : 'sr-only'}>
      {new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
    </time>
  )

  return (
    <div className={cn('flex gap-2', isMine && 'justify-end')}>
      {/* Keeps its width without the circle, so the bubbles of a group line up. */}
      {!isMine && <div className="w-8 shrink-0">{startsGroup && <FanAvatar userId={userId} name={name} avatar={avatar} />}</div>}
      <div className={cn('flex min-w-0 max-w-[82%] flex-col', isMine ? 'items-end' : 'items-start')}>
        <p
          style={{ '--fan': fanColour(userId) } as React.CSSProperties}
          className={cn(
            'mb-1 max-w-full truncate font-display text-xs font-semibold text-(--fan) dark:text-[color-mix(in_srgb,var(--fan),white_55%)]',
            (isMine || !startsGroup) && 'sr-only',
          )}
        >
          {isMine ? 'You' : name}
        </p>
        <div className="flex max-w-full items-center gap-1">
          {isSticker(text) ? (
            <div className={cn('flex flex-col gap-1 py-1 text-muted-foreground', isMine && 'order-last items-end')}>
              <Sticker text={text} className="w-28" />
              {time}
            </div>
          ) : (
            <p
              className={cn(
                'relative min-w-0 rounded-2xl px-3 py-2 text-sm wrap-anywhere',
                isMine ? 'order-last bg-primary text-primary-foreground' : 'bg-muted',
                // Small corners where two bubbles of a group meet.
                isMine && cn(!startsGroup && 'rounded-tr-sm', !endsGroup && 'rounded-br-sm'),
                !isMine && cn(!startsGroup && 'rounded-tl-sm', !endsGroup && 'rounded-bl-sm'),
              )}
            >
              {text}
              {/* An empty space as wide as the time, so the last word never runs into it. */}
              {endsGroup && <span aria-hidden="true" className="inline-block w-10" />}
              <span className={cn('absolute right-3 bottom-1.5', isMine ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{time}</span>
            </p>
          )}
          {onDelete && (
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 rounded-full text-muted-foreground"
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
