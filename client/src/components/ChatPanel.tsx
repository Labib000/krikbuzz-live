import { type BallMessage, CHAT_MAX_LENGTH, type ChatMessage, type MatchSummary } from '@krikbuzz/shared'
import { CircleAlert, SendHorizontal, Smile } from 'lucide-react'
import { type Dispatch, type FormEvent, type SetStateAction, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/context'
import { ChatList } from '@/components/ChatList'
import { ChatTray } from '@/components/ChatTray'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { deleteChat, sendChat } from '@/lib/api'
import { matchMoments } from '@/lib/moments'
import { cn } from '@/lib/utils'

/** Show how many characters are left once there are this few. */
const NEAR_LIMIT = 50
const ERROR_MS = 8000
/**
 * On phones: the screen minus everything else on it, so the panel reaches down to the tabs. The 22.75rem are the header,
 * the score bar, the title, the message bar and the tabs. Wider screens get a limit.
 */
const LIST_HEIGHT = 'h-[max(10rem,calc(100dvh-22.75rem-env(safe-area-inset-bottom)))] md:max-h-[30rem]'
/** The tray is 11.5rem high. The list gives up that much, so the message bar stays where it is. */
const LIST_HEIGHT_WITH_TRAY =
  'h-[max(2.5rem,calc(max(10rem,calc(100dvh-22.75rem-env(safe-area-inset-bottom)))-11.5rem))] md:max-h-[18.5rem]'

interface Props {
  match: MatchSummary
  balls: BallMessage[]
  messages: ChatMessage[] | null
  /** The messages couldn't be loaded. The page tries again by itself. */
  failed: boolean
  /** What the fan has typed. The page keeps it, so it survives turning the phone sideways. */
  text: string
  setText: Dispatch<SetStateAction<string>>
}

/** A message on its way to the server. */
interface Outgoing {
  text: string
  ts: string
  /** The newest message before this one was sent. */
  afterId: number
}

export function ChatPanel({ match, balls, messages, failed, text, setText }: Props) {
  const { user, loading } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [outgoing, setOutgoing] = useState<Outgoing | null>(null)
  const [busy, setBusy] = useState(false)
  const [trayOpen, setTrayOpen] = useState(false)
  const trayId = useId()
  const trayButton = useRef<HTMLButtonElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const moments = useMemo(() => matchMoments(match, balls), [match, balls])

  // Typing clears the error too, but after a sticker there may be no typing.
  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(null), ERROR_MS)
    return () => clearTimeout(timer)
  }, [error])

  // On a phone held sideways there isn't room for everything, so make sure the message bar is in view.
  useEffect(() => {
    if (trayOpen) form.current?.scrollIntoView({ block: 'nearest' })
  }, [trayOpen])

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

  async function send(body: string) {
    if (busy || !body) return false
    setBusy(true)
    // Show it at once, a little faded. Everyone gets the real one over the WebSocket after the check.
    setOutgoing({ text: body, ts: new Date().toISOString(), afterId: messages?.at(-1)?.id ?? 0 })
    const sent = await attempt(() => sendChat(match.id, body))
    if (!sent) setOutgoing(null)
    setBusy(false)
    return sent
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const body = text.trim()
    if (busy || !body) return
    setText('')
    if (await send(body)) return
    // Refused: put it back so the fan can change it, in front of anything typed in the meantime.
    setText((now) => (now ? `${body} ${now}` : body).slice(0, CHAT_MAX_LENGTH))
  }

  function closeTray() {
    setTrayOpen(false)
    trayButton.current?.focus()
  }

  // Once the real message is here, the faded one goes for good. Set while drawing, so the two are never seen together.
  if (
    outgoing &&
    messages?.some((message) => message.id > outgoing.afterId && message.userId === user?.id && message.text === outgoing.text)
  ) {
    setOutgoing(null)
  }
  const left = CHAT_MAX_LENGTH - text.length
  const listHeight = trayOpen ? LIST_HEIGHT_WITH_TRAY : LIST_HEIGHT

  return (
    <Panel title="Fan chat" bodyClassName="p-0">
      {messages === null ? (
        <div className={cn(listHeight, 'flex flex-col justify-end gap-4 p-4')}>
          {failed ? (
            <p className="m-auto text-sm text-muted-foreground">Couldn’t load the chat. Trying again…</p>
          ) : (
            <>
              <p className="sr-only">Loading the chat</p>
              <Skeleton className="h-10 w-2/3 rounded-2xl" />
              <Skeleton className="h-10 w-1/2 self-end rounded-2xl" />
              <Skeleton className="h-10 w-3/4 rounded-2xl" />
            </>
          )}
        </div>
      ) : (
        <ChatList
          messages={messages}
          moments={moments}
          sending={outgoing}
          userId={user?.id}
          onDelete={user?.role === 'admin' ? (id) => attempt(() => deleteChat(match.id, id)) : undefined}
          className={listHeight}
        />
      )}
      {trayOpen && user && (
        <ChatTray
          id={trayId}
          busy={busy}
          onSticker={(sticker) => void send(sticker)}
          onEmoji={(emoji) => setText((now) => (now.length + emoji.length > CHAT_MAX_LENGTH ? now : now + emoji))}
          onClose={closeTray}
        />
      )}
      <div className="border-t p-3">
        {user && (
          <>
            <form
              ref={form}
              onSubmit={onSubmit}
              // scroll-mb: clear of the tabs at the bottom of a phone.
              className="flex scroll-mb-20 items-center rounded-full border border-input bg-background p-0.5 has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring"
            >
              <Button
                ref={trayButton}
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Stickers and emojis"
                aria-expanded={trayOpen}
                aria-controls={trayOpen ? trayId : undefined}
                onClick={() => setTrayOpen(!trayOpen)}
                className={cn('shrink-0 rounded-full text-muted-foreground', trayOpen && 'bg-muted text-primary')}
              >
                <Smile className="size-6" />
              </Button>
              <input
                aria-label="Your message"
                aria-describedby="chat-hint"
                placeholder="Message"
                value={text}
                onChange={(event) => {
                  setText(event.target.value)
                  setError(null)
                }}
                // The phone's keyboard needs the room.
                onFocus={() => setTrayOpen(false)}
                maxLength={CHAT_MAX_LENGTH}
                autoComplete="off"
                enterKeyHint="send"
                className="h-11 min-w-0 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground"
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send"
                aria-disabled={busy || !text.trim()}
                className="shrink-0 rounded-full aria-disabled:bg-muted aria-disabled:text-muted-foreground"
              >
                <SendHorizontal />
              </Button>
            </form>
            <div id="chat-hint" className="mt-2 flex justify-between gap-2 px-2 text-xs text-muted-foreground">
              <div role="alert">
                {error && (
                  <p className="flex gap-1.5 font-medium text-destructive-foreground">
                    <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
                    {error}
                  </p>
                )}
              </div>
              {!error && <p className="mr-auto">Keep it friendly. Messages are checked.</p>}
              {left <= NEAR_LIMIT && <p className="shrink-0 tabular-nums">{left} left</p>}
            </div>
          </>
        )}
        {!user && loading && <Skeleton className="h-12 rounded-full" />}
        {!user && !loading && (
          <Button asChild className="w-full rounded-full">
            <Link to="/login">Log in to chat</Link>
          </Button>
        )}
      </div>
    </Panel>
  )
}
