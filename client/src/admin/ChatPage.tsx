import type { ChatMessage, PublicUser } from '@krikbuzz/shared'
import { ADMIN_AVATAR, isSticker } from '@krikbuzz/shared'
import { faBan, faChevronDown, faSpinner, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { BanModal } from '@/admin/BanModal'
import { dayName, formatTime } from '@/admin/dates'
import { DeleteMessageModal } from '@/admin/DeleteMessageModal'
import { Icon } from '@/admin/Icon'
import { CONNECTION_TEXT, MATCH_ID } from '@/admin/match'
import { type OpenUser, UserModal } from '@/admin/UserModal'
import { useChatHistory } from '@/admin/use-chat-history'
import { useStatus } from '@/admin/use-status'
import { FanAvatar } from '@/components/FanAvatar'
import { Sticker } from '@/components/Sticker'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip } from '@/components/ui/tooltip'
import { useMatchSocket } from '@/hooks/use-match-socket'
import { cn } from '@/lib/utils'

/** The chat, newest first and live, to delete a message or to see who wrote it. */
export function ChatPage() {
  const { chat, status, loadFailed } = useMatchSocket(MATCH_ID)
  const history = useChatHistory(chat)
  const [openUser, setOpenUser] = useState<OpenUser | null>(null)
  const [toBan, setToBan] = useState<number | null>(null)
  const [lastAtStart, setLastAtStart] = useState<number | null>(null)
  const { reload: reloadStatus } = useStatus()
  const [toDelete, setToDelete] = useState<ChatMessage | null>(null)
  /** People edited here. Their messages on the screen still carry the old name and picture. */
  const [edited, setEdited] = useState<Record<number, PublicUser>>({})

  const messages = history.messages
    ?.map((message) => {
      const user = edited[message.userId]
      return user ? { ...message, name: user.name, avatar: user.avatar } : message
    })
    .reverse()

  // Everything that was here at the start appears at once. Only what comes in later slides in.
  const newest = messages?.[0]?.id ?? 0
  if (messages && lastAtStart === null) setLastAtStart(newest)

  const days = groupByDay(messages ?? [])

  function onSaved(user: PublicUser) {
    setEdited((old) => ({ ...old, [user.id]: user }))
    reloadStatus()
  }

  return (
    <>
      <title>Chat | Admin | Krikbuzz Live</title>
      <Card aria-labelledby="chat-title">
        <CardHeader className="flex-nowrap border-b pb-4 sm:pb-5">
          <div>
            <CardTitle id="chat-title">Latest messages</CardTitle>
            <CardDescription>Newest first. Choose a name to see that person.</CardDescription>
          </div>
          <p role="status" className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden="true" className={cn('size-2 rounded-full', status === 'live' ? 'bg-primary' : 'bg-six')} />
            {CONNECTION_TEXT[status]}
          </p>
        </CardHeader>
        {!messages ? (
          <Loading failed={loadFailed} />
        ) : messages.length === 0 ? (
          <p className="px-4 py-12 text-center text-muted-foreground">No messages yet. New ones show up here by themselves.</p>
        ) : (
          <>
            {days.map(({ day, ofDay }) => (
              <section key={day} aria-label={day}>
                <h3 className="flex items-center gap-3 px-4 pt-5 pb-1 text-xs font-medium text-muted-foreground after:h-px after:flex-1 after:bg-border sm:px-5">
                  {day}
                </h3>
                <ul>
                  {ofDay.map((message) => (
                    <MessageRow
                      key={message.id}
                      message={message}
                      isNew={lastAtStart !== null && message.id > lastAtStart}
                      onUser={() => setOpenUser({ id: message.userId, mode: 'view' })}
                      onBan={() => setToBan(message.userId)}
                      onDelete={() => setToDelete(message)}
                    />
                  ))}
                </ul>
              </section>
            ))}
            <Older history={history} />
          </>
        )}
      </Card>

      <UserModal target={openUser} onChange={setOpenUser} onSaved={onSaved} />
      <BanModal userId={toBan} onClose={() => setToBan(null)} onSaved={onSaved} />
      <DeleteMessageModal message={toDelete} onClose={() => setToDelete(null)} onDeleted={history.remove} />
    </>
  )
}

function groupByDay(messages: ChatMessage[]) {
  const days: { day: string; ofDay: ChatMessage[] }[] = []
  for (const message of messages) {
    const day = dayName(message.ts)
    const last = days.at(-1)
    if (last?.day === day) last.ofDay.push(message)
    else days.push({ day, ofDay: [message] })
  }
  return days
}

interface RowProps {
  message: ChatMessage
  /** Came in while this page was open. */
  isNew: boolean
  onUser: () => void
  onBan: () => void
  onDelete: () => void
}

function MessageRow({ message: { userId, name, avatar, text, ts }, isNew, onUser, onBan, onDelete }: RowProps) {
  return (
    <li className={cn('flex items-start gap-3 py-2 pr-2 pl-4 transition-colors hover:bg-muted/40 sm:pr-3 sm:pl-5', isNew && 'animate-in duration-300 fade-in-0 slide-in-from-top-3')}>
      <FanAvatar userId={userId} name={name} avatar={avatar} className="mt-1 size-9" />
      {/* On phones the time goes below the text, so the name has more room. */}
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-3 pb-1 sm:grid-cols-[minmax(0,1fr)_auto]">
        {/* The text is small, but the button is 44 px high for thumbs. */}
        <button
          type="button"
          onClick={onUser}
          className="h-11 max-w-full min-w-11 cursor-pointer justify-self-start truncate rounded-md text-left font-semibold underline-offset-4 outline-ring hover:underline focus-visible:outline-2"
        >
          <span className="sr-only">See user </span>
          {name}
        </button>
        <div className="-mt-1 text-sm wrap-anywhere sm:col-span-2 sm:row-start-2">
          {isSticker(text) ? <Sticker text={text} className="mt-1 mb-1 w-20" /> : text}
        </div>
        <time dateTime={ts} className="mt-1 text-xs text-muted-foreground tabular-nums sm:col-start-2 sm:row-start-1 sm:mt-0 sm:self-center">
          {formatTime(ts)}
        </time>
      </div>
      <div className="flex shrink-0">
        {/* The admin can't be banned. */}
        {avatar !== ADMIN_AVATAR && (
          <Tooltip content="Chat ban">
            <Button variant="ghost" size="icon" aria-label={`Chat ban for ${name}`} onClick={onBan} className="text-muted-foreground">
              <Icon icon={faBan} />
            </Button>
          </Tooltip>
        )}
        <Tooltip content="Delete">
          <Button variant="ghost" size="icon" aria-label={`Delete the message from ${name}`} onClick={onDelete} className="text-muted-foreground">
            <Icon icon={faTrashCan} />
          </Button>
        </Tooltip>
      </div>
    </li>
  )
}

/** Outside the component, so React calls it once when the text appears and not on every draw. */
const focusOnce = (element: HTMLElement | null) => element?.focus({ preventScroll: true })

function Older({ history: { hasOlder, loadOlder, loading, error, reachedStart } }: { history: ReturnType<typeof useChatHistory> }) {
  // The button that had the focus is gone now, so this text takes it over.
  if (reachedStart) {
    return (
      <p ref={focusOnce} tabIndex={-1} className="border-t px-4 py-5 text-center text-sm text-muted-foreground outline-none">
        This is the start of the chat.
      </p>
    )
  }
  if (!hasOlder) return null
  return (
    <div className="grid justify-items-center gap-3 border-t p-4">
      <p role="alert" className="text-center text-sm font-medium text-destructive-foreground empty:hidden">
        {error}
      </p>
      <Button variant="outline" onClick={loadOlder} aria-disabled={loading} className="aria-disabled:opacity-60">
        <Icon icon={loading ? faSpinner : faChevronDown} className={loading ? 'animate-spin' : undefined} />
        {loading ? 'Loading…' : 'Load older'}
      </Button>
    </div>
  )
}

function Loading({ failed }: { failed: boolean }) {
  if (failed) return <p className="px-4 py-12 text-center text-muted-foreground">Couldn’t load the chat. Trying again…</p>
  return (
    <div className="grid gap-4 p-4">
      <p className="sr-only">Loading the chat</p>
      {[1, 2, 3, 4].map((row) => (
        <Skeleton key={row} className="h-14" />
      ))}
    </div>
  )
}
