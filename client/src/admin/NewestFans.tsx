import type { AdminUser } from '@krikbuzz/shared'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { timeAgo } from '@/admin/dates'
import { type OpenUser, UserModal } from '@/admin/UserModal'
import { usePolling } from '@/admin/use-polling'
import { FanAvatar } from '@/components/FanAvatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { getUsers } from '@/lib/api'

const SHOWN = 5
const REFRESH_MS = 15_000

/** Who joined last. A click opens the same window as on the Users page. */
export function NewestFans({ className }: { className?: string }) {
  const ask = useCallback((signal: AbortSignal) => getUsers({ search: '', filter: 'fans', page: 1 }, signal), [])
  const { data, reload } = usePolling(ask, REFRESH_MS)
  const [open, setOpen] = useState<OpenUser | null>(null)

  return (
    <Card className={className} aria-labelledby="newest-title">
      <CardHeader className="items-center">
        <CardTitle id="newest-title">Newest fans</CardTitle>
        <Button asChild variant="ghost" className="-my-2 -mr-4 text-primary">
          <Link to="/admin/users">See all</Link>
        </Button>
      </CardHeader>
      <CardContent className="px-2 pt-2 pb-2 sm:px-3 sm:pt-2 sm:pb-3">
        {!data ? (
          <div className="grid gap-3 p-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <Skeleton key={n} className="h-10" />
            ))}
          </div>
        ) : data.users.length === 0 ? (
          <p className="px-2 py-10 text-center text-sm text-muted-foreground">Nobody has signed up yet.</p>
        ) : (
          <ul>
            {data.users.slice(0, SHOWN).map((user) => (
              <FanRow key={user.id} user={user} onOpen={() => setOpen({ id: user.id, mode: 'view' })} />
            ))}
          </ul>
        )}
      </CardContent>
      <UserModal target={open} onChange={setOpen} onSaved={reload} />
    </Card>
  )
}

function FanRow({ user, onOpen }: { user: AdminUser; onOpen: () => void }) {
  return (
    <li className="animate-in duration-300 fade-in-0 slide-in-from-top-1">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full cursor-pointer items-center gap-3 rounded-lg p-2 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <FanAvatar userId={user.id} name={user.name} avatar={user.avatar} className="size-9" />
        <span className="min-w-0 flex-1">
          <span className="sr-only">See user </span>
          <span className="block truncate text-sm font-semibold">{user.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{timeAgo(user.joinedAt)}</span>
      </button>
    </li>
  )
}
