import { CHAT_MAX_LENGTH, type ChatMessage } from '@krikbuzz/shared'
import { ArrowDown, CircleAlert, LoaderCircle, SendHorizontal } from 'lucide-react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { type Dispatch, type FormEvent, type SetStateAction, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/context'
import { ChatBubble } from '@/components/ChatBubble'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { deleteChat, sendChat } from '@/lib/api'
import { cn } from '@/lib/utils'

/** Show how many characters are left once there are this few. */
const NEAR_LIMIT = 50
/** After this long, the same fan's next message gets its own name and time again. */
const GROUP_MS = 5 * 60 * 1000
/** On a small phone this leaves room for the header, the score, the input and the tabs at the bottom. */
const LIST_HEIGHT = 'h-[clamp(14rem,calc(100dvh-21rem),28rem)]'

interface Props {
  matchId: string
  messages: ChatMessage[] | null
  /** The messages couldn't be loaded. The page tries again by itself. */
  failed: boolean
  /** What the fan has typed. The page keeps it, so it survives turning the phone sideways. */
  text: string
  setText: Dispatch<SetStateAction<string>>
}

export function ChatPanel({ matchId, messages, failed, text, setText }: Props) {
  const { user, loading } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  /** Runs a request and shows its error, if any. */
  async function attempt(action: () => Promise<unknown>) {
    setError(null)
    try {
      await action()
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      return false
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (sending || !text.trim()) return
    setSending(true)
    // The message appears when it comes back over the WebSocket, the same way everyone else sees it.
    // If it is refused, the text stays in the box so the fan can change it.
    const sent = await attempt(() => sendChat(matchId, text))
    // The check can take a second. Keep what the fan typed in the meantime.
    if (sent) setText((now) => (now === text ? '' : now))
    setSending(false)
  }

  const left = CHAT_MAX_LENGTH - text.length

  return (
    <Panel title="Fan chat" bodyClassName="p-0">
      {messages === null ? (
        <div className={cn(LIST_HEIGHT, 'flex flex-col justify-end gap-4 p-4')}>
          {failed ? (
            <p className="m-auto text-sm text-muted-foreground">Couldn’t load the chat. Trying again…</p>
          ) : (
            <>
              <p className="sr-only">Loading the chat</p>
              <Skeleton className="h-12 w-2/3" />
              <Skeleton className="h-12 w-1/2 self-end" />
              <Skeleton className="h-12 w-3/4" />
            </>
          )}
        </div>
      ) : (
        <MessageList
          messages={messages}
          userId={user?.id}
          onDelete={user?.role === 'admin' ? (id) => attempt(() => deleteChat(matchId, id)) : undefined}
        />
      )}
      <div className="border-t px-4 pt-3 pb-2">
        {user && (
          <form onSubmit={onSubmit} className="flex gap-2">
            <Input
              aria-label="Your message"
              aria-describedby="chat-hint"
              placeholder="Say something nice"
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                setError(null)
              }}
              maxLength={CHAT_MAX_LENGTH}
              autoComplete="off"
              enterKeyHint="send"
            />
            <Button type="submit" size="icon" aria-label="Send" aria-disabled={sending} className="shrink-0">
              {sending ? <LoaderCircle className="animate-spin" /> : <SendHorizontal />}
            </Button>
          </form>
        )}
        {!user && loading && <Skeleton className="h-11" />}
        {!user && !loading && (
          <Button asChild className="mb-2 w-full">
            <Link to="/login">Log in to chat</Link>
          </Button>
        )}
        {/* As tall as a two-line error, so the panel doesn't grow when there is one. */}
        {user && (
          <div className="mt-2 min-h-10">
            <div role="alert">
              {error && (
                <p className="flex gap-2 text-sm text-destructive-foreground">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {error}
                </p>
              )}
            </div>
            <p id="chat-hint" className="flex justify-between gap-2 text-xs text-muted-foreground">
              {!error && <span>Keep it friendly. Messages are checked.</span>}
              {left <= NEAR_LIMIT && <span className="ml-auto tabular-nums">{left} left</span>}
            </p>
          </div>
        )}
      </div>
    </Panel>
  )
}

interface MessageListProps {
  messages: ChatMessage[]
  userId: number | undefined
  /** Resolves to false if it failed. */
  onDelete?: (id: number) => Promise<boolean>
}

function MessageList({ messages, userId, onDelete }: MessageListProps) {
  const log = useRef<HTMLDivElement>(null)
  // A ref, because it changes on every scroll and nothing on the screen depends on it.
  const atBottom = useRef(true)
  const newestSeen = useRef(0)
  const [hasNew, setHasNew] = useState(false)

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
    if (!newest) return
    const isNew = newest.id > newestSeen.current
    newestSeen.current = newest.id
    if (atBottom.current || (isNew && newest.userId === userId)) showNewest()
    else if (isNew) setHasNew(true)
  }, [messages, userId])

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
        className={cn(LIST_HEIGHT, 'overflow-y-auto overscroll-contain p-4 focus-visible:-outline-offset-2')}
      >
        {/* A few messages sit at the bottom, next to the input. */}
        <div className="flex min-h-full flex-col justify-end">
          {messages.length === 0 && <p className="m-auto text-sm text-muted-foreground">No messages yet. Say hello.</p>}
          <ul>
            {/* initial={false}: only messages that arrive later fade in, not the whole history. */}
            <AnimatePresence initial={false}>
              {messages.map((message, i) => {
                const startsGroup = !isSameGroup(messages[i - 1], message)
                return (
                  <m.li
                    key={message.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className={startsGroup ? 'mt-4 first:mt-0' : 'mt-1'}
                  >
                    <ChatBubble
                      message={message}
                      isMine={message.userId === userId}
                      startsGroup={startsGroup}
                      onDelete={
                        onDelete &&
                        (async () => {
                          // The button is gone then, so give the keyboard a place to continue from.
                          if (await onDelete(message.id)) log.current?.focus({ preventScroll: true })
                        })
                      }
                    />
                  </m.li>
                )
              })}
            </AnimatePresence>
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
            <Button className="pointer-events-auto rounded-full" onClick={showNewest}>
              <ArrowDown /> New messages
            </Button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function isSameGroup(before: ChatMessage | undefined, message: ChatMessage) {
  return before?.userId === message.userId && Date.parse(message.ts) - Date.parse(before.ts) < GROUP_MS
}
