import type { AdminUserDetail } from '@krikbuzz/shared'
import { faPen, faRotateRight } from '@fortawesome/free-solid-svg-icons'
import { type ReactNode, useEffect, useState } from 'react'
import { formatDay, formatMoment } from '@/admin/dates'
import { EditUserForm } from '@/admin/EditUserForm'
import { Icon } from '@/admin/Icon'
import { Modal, ModalBody, ModalFooter } from '@/admin/Modal'
import { UserBadge } from '@/admin/UserBadge'
import { useAuth } from '@/auth/context'
import { FanAvatar } from '@/components/FanAvatar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getUser, RequestError } from '@/lib/api'
import { cn } from '@/lib/utils'

export interface OpenUser {
  id: number
  mode: 'view' | 'edit'
}

interface Props {
  /** Null: closed. */
  target: OpenUser | null
  onChange: (target: OpenUser | null) => void
  /** After a successful change, so the page can show it. */
  onSaved: (user: AdminUserDetail) => void
}

/** One user in a window: first to look at, and after "Edit" to change. */
export function UserModal({ target, onChange, onSaved }: Props) {
  // While the window fades out, it should still show the user it was about.
  const [shown, setShown] = useState(target)
  if (target && target !== shown) setShown(target)
  const close = () => onChange(null)

  return (
    <Modal open={target !== null} onClose={close} title={shown?.mode === 'edit' ? 'Edit user' : 'User details'} keepOpen={shown?.mode === 'edit'}>
      {shown && (
        <LoadUser key={shown.id} id={shown.id}>
          {(user) =>
            shown.mode === 'edit' ? (
              <EditUserForm
                user={user}
                onCancel={close}
                onSaved={(saved) => {
                  onSaved(saved)
                  close()
                }}
              />
            ) : (
              <UserDetails user={user} onEdit={() => onChange({ id: user.id, mode: 'edit' })} />
            )
          }
        </LoadUser>
      )}
    </Modal>
  )
}

/** Gets the user from the server, and shows what is happening until then. */
export function LoadUser({ id, children }: { id: number; children: (user: AdminUserDetail) => ReactNode }) {
  const { logout } = useAuth()
  const [user, setUser] = useState<AdminUserDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [round, setRound] = useState(0)

  useEffect(() => {
    const abort = new AbortController()
    getUser(id, abort.signal).then(setUser, (err: unknown) => {
      if (abort.signal.aborted) return
      if (err instanceof RequestError && err.status === 401) return logout()
      setError(err instanceof Error ? err.message : 'Something went wrong')
    })
    return () => abort.abort()
  }, [id, round, logout])

  if (user) return children(user)
  return (
    <ModalBody>
      {error ? (
        <div role="alert" className="grid justify-items-center gap-4 py-8 text-center">
          <p className="text-muted-foreground">{error}</p>
          <Button
            variant="outline"
            onClick={() => {
              setError(null)
              setRound(round + 1)
            }}
          >
            <Icon icon={faRotateRight} /> Try again
          </Button>
        </div>
      ) : (
        <div className="grid gap-5">
          <p className="sr-only">Loading the user</p>
          <div className="flex items-center gap-4">
            <Skeleton className="size-16 rounded-full" />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
          <Skeleton className="h-20" />
          <Skeleton className="h-32" />
        </div>
      )}
    </ModalBody>
  )
}

function UserDetails({ user, onEdit }: { user: AdminUserDetail; onEdit: () => void }) {
  const isAdmin = user.role === 'admin'
  return (
    <>
      <ModalBody>
        <div className="grid gap-5">
          <UserHeader user={user} />
          <dl className="grid grid-cols-3 gap-2 sm:gap-3">
            <Stat label="Points">{user.points.toLocaleString()}</Stat>
            <Stat label="Predictions">{user.predictions.toLocaleString()}</Stat>
            <Stat label="Messages">{user.messages.toLocaleString()}</Stat>
          </dl>
          <Results user={user} />

          <dl className="grid gap-2 text-sm">
            <Line label="Joined">{formatDay(user.joinedAt)}</Line>
            <Line label="User number">{user.id}</Line>
            <Line label="Chat">{user.chatBannedAt ? `Banned since ${formatMoment(user.chatBannedAt)}` : 'Can post'}</Line>
          </dl>

          <section aria-labelledby="latest-messages">
            <h3 id="latest-messages" className="font-display text-sm font-semibold">
              Latest messages
            </h3>
            {user.latestMessages.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Nothing in the chat yet.</p>
            ) : (
              <ul className="mt-2 divide-y rounded-lg border">
                {user.latestMessages.map(({ id, text, ts }) => (
                  <li key={id} className="px-3 py-2.5 text-sm">
                    <p className="wrap-anywhere">{text}</p>
                    <time dateTime={ts} className="text-xs text-muted-foreground tabular-nums">
                      {formatMoment(ts)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </ModalBody>
      <ModalFooter>
        {isAdmin ? (
          <p className="text-sm text-muted-foreground">The admin account comes from the server settings, so it can’t be changed here.</p>
        ) : (
          <Button onClick={onEdit}>
            <Icon icon={faPen} /> Edit
          </Button>
        )}
      </ModalFooter>
    </>
  )
}

/** Who it is. Also at the top of the window that asks about a ban. */
export function UserHeader({ user }: { user: AdminUserDetail }) {
  return (
    <div className="flex items-center gap-4">
      <FanAvatar userId={user.id} name={user.name} avatar={user.avatar} className="size-16 text-2xl ring-2 ring-primary/30 ring-offset-2 ring-offset-card" />
      <div className="min-w-0 flex-1">
        <p className="font-display text-lg leading-snug font-semibold wrap-anywhere">{user.name}</p>
        <p className="text-sm wrap-anywhere text-muted-foreground">{user.email}</p>
      </div>
      <UserBadge user={user} showFan />
    </div>
  )
}

/** How good the predictions were: one bar in three parts, with the numbers below it. */
function Results({ user: { exact, close, missed } }: { user: AdminUserDetail }) {
  const all = exact + close + missed
  if (all === 0) return null
  const parts = [
    { label: 'Exact', count: exact, colour: 'bg-primary' },
    { label: 'Close', count: close, colour: 'bg-six' },
    { label: 'Missed', count: missed, colour: 'bg-input' },
  ]
  return (
    <section aria-labelledby="results">
      <h3 id="results" className="font-display text-sm font-semibold">
        How the predictions went
      </h3>
      <div aria-hidden="true" className="mt-3 flex h-3 origin-left gap-0.5 overflow-hidden rounded-sm transition-[scale] duration-500 ease-out starting:scale-x-0">
        {parts.map(({ label, count, colour }) => count > 0 && <span key={label} style={{ flexGrow: count }} className={cn('min-w-1 basis-0', colour)} />)}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {parts.map(({ label, count, colour }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn('size-2.5 rounded-xs', colour)} />
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular-nums">{count.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse items-center rounded-lg bg-muted/60 px-2 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-display text-xl font-semibold">{children}</dd>
    </div>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </div>
  )
}
