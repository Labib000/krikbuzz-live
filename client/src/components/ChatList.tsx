import { type ChatMessage, isSticker } from '@krikbuzz/shared'
import { ArrowDown } from 'lucide-react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChatBubble } from '@/components/ChatBubble'
import { MatchMoment } from '@/components/MatchMoment'
import { Sticker } from '@/components/Sticker'
import { Button } from '@/components/ui/button'
import { buildTimeline, type Moment, type TimelineItem } from '@/lib/moments'
import { cn } from '@/lib/utils'

/** After this long, the same fan's next message gets its own name and time again. */
const GROUP_MS = 5 * 60 * 1000

/** How something new comes in: a sticker pops up, everything else slides in. */
const SLIDE = { initial: { opacity: 0, y: 8 }, transition: { duration: 0.2, ease: 'easeOut' } } as const
const POP = { initial: { opacity: 0, scale: 0.3 }, transition: { type: 'spring', stiffness: 420, damping: 16 } } as const
const entrance = (text: string) => (isSticker(text) ? POP : SLIDE)

interface Props {
  messages: ChatMessage[]
  moments: Moment[]
  /** A message of this fan that is still being checked. */
  sending: { text: string; ts: string } | null
  userId: number | undefined
  /** Resolves to false if it failed. */
  onDelete?: (id: number) => Promise<boolean>
  className?: string
}

/** The scrolling part of the chat: messages, with the big moments of the match in between. */
export function ChatList({ messages, moments, sending, userId, onDelete, className }: Props) {
  const log = useRef<HTMLDivElement>(null)
  // A ref, because it changes on every scroll and nothing on the screen depends on it.
  const atBottom = useRef(true)
  const newestSeen = useRef(0)
  const [hasNew, setHasNew] = useState(false)
  const items = useMemo(() => buildTimeline(messages, moments), [messages, moments])

  function showNewest() {
    // This scrolls only the list, not the whole page.
    log.current?.scrollTo({ top: log.current.scrollHeight })
    atBottom.current = true
    setHasNew(false)
  }

  function onScroll() {
    const { scrollHeight, scrollTop, clientHeight } = log.current!
    // A few pixels of room, because browsers round these numbers.
    atBottom.current = scrollHeight - scrollTop - clientHeight < 40
    if (atBottom.current) setHasNew(false)
  }

  // Follow new messages, but never pull a fan away from older ones they are reading.
  // A layout effect runs before the browser paints, so the list doesn't flicker.
  useLayoutEffect(() => {
    const newest = messages.at(-1)
    const isNew = newest !== undefined && newest.id > newestSeen.current
    if (newest) newestSeen.current = newest.id
    if (atBottom.current || (isNew && newest.userId === userId)) showNewest()
    else if (isNew) setHasNew(true)
  }, [messages, items, userId])

  // Your own message should always be in view while it is being sent.
  useLayoutEffect(() => {
    if (!sending) return
    log.current?.scrollTo({ top: log.current.scrollHeight })
    atBottom.current = true
  }, [sending])

  // In a hidden tab the list has no height and can't scroll. Show the newest message when it appears.
  useEffect(() => {
    let wasHidden = log.current!.clientHeight === 0
    const observer = new ResizeObserver(() => {
      const isHidden = log.current?.clientHeight === 0
      if (!isHidden && (wasHidden || atBottom.current)) showNewest()
      wasHidden = isHidden
    })
    observer.observe(log.current!)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="relative">
      {/* role="log" makes screen readers announce new messages politely. tabIndex lets the keyboard scroll it. */}
      <div
        ref={log}
        role="log"
        aria-label="Chat messages"
        tabIndex={0}
        onScroll={onScroll}
        // relative: hidden texts for screen readers would otherwise escape this box and make the page taller.
        className={cn('relative overflow-y-auto overscroll-contain px-3 py-4 focus-visible:-outline-offset-2', className)}
      >
        {/* A few messages sit at the bottom, next to the input. */}
        <div className="flex min-h-full flex-col justify-end">
          {messages.length === 0 && !sending && (
            <div className="m-auto flex flex-col items-center gap-3 p-4 text-center">
              <Sticker text="Howzat!" className="w-32" />
              <p className="text-sm text-muted-foreground">Be the first to say something.</p>
            </div>
          )}
          <ul>
            {/* initial={false}: only messages that arrive later move in, not the whole history. */}
            <AnimatePresence initial={false}>
              {items.map((item, i) => {
                const startsGroup = !isSameGroup(items[i - 1], item)
                const isMine = item.type === 'chat' && item.userId === userId
                const { initial, transition } = item.type === 'chat' ? entrance(item.text) : SLIDE
                const newDay = dayOf(item) !== (items[i - 1] && dayOf(items[i - 1]))
                return (
                  <Fragment key={item.id}>
                    {newDay && <li className="my-3 text-center text-xs text-muted-foreground first:mt-0">{dayLabel(item.ts)}</li>}
                    <m.li
                      // Your own message was already on the screen while it was being sent.
                      initial={isMine ? false : initial}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={transition}
                      className={startsGroup ? 'mt-3' : 'mt-0.5'}
                      // Screen readers get the big news from ScoreAnnouncer, and every ball is in the feed.
                      aria-hidden={item.type === 'moment' || undefined}
                    >
                      {item.type === 'moment' ? (
                        <MatchMoment moment={item} />
                      ) : (
                        <ChatBubble
                          message={item}
                          isMine={isMine}
                          startsGroup={startsGroup}
                          endsGroup={!isSameGroup(item, items[i + 1])}
                          onDelete={
                            onDelete &&
                            (async () => {
                              // The button is gone then, so give the keyboard a place to continue from.
                              if (await onDelete(item.id)) log.current?.focus({ preventScroll: true })
                            })
                          }
                        />
                      )}
                    </m.li>
                  </Fragment>
                )
              })}
            </AnimatePresence>
            {sending && (
              // Hidden from screen readers, which hear the message once, when it has really been sent.
              <m.li
                key={sending.ts}
                aria-hidden="true"
                {...entrance(sending.text)}
                animate={{ opacity: 0.6, y: 0, scale: 1 }}
                className="mt-3"
              >
                <ChatBubble message={{ ...sending, userId: userId ?? 0, name: 'You', avatar: null }} isMine startsGroup endsGroup />
              </m.li>
            )}
          </ul>
        </div>
      </div>
      <AnimatePresence>
        {hasNew && (
          <m.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center"
          >
            <Button className="pointer-events-auto rounded-full shadow-md" onClick={showNewest}>
              <ArrowDown /> New messages
            </Button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Are these two messages from the same fan, right after each other? */
function isSameGroup(before: TimelineItem | undefined, item: TimelineItem | undefined) {
  if (before?.type !== 'chat' || item?.type !== 'chat') return false
  return before.userId === item.userId && dayOf(before) === dayOf(item) && Date.parse(item.ts) - Date.parse(before.ts) < GROUP_MS
}

const dayOf = (item: { ts: string }) => new Date(item.ts).toDateString()

function dayLabel(ts: string) {
  const day = new Date(ts)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (day.toDateString() === new Date().toDateString()) return 'Today'
  if (day.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return day.toLocaleDateString([], { day: 'numeric', month: 'short' })
}
