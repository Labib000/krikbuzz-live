import type { AdminUser, AdminUserPage, UserFilter } from '@krikbuzz/shared'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faBan, faChevronLeft, faChevronRight, faCommentDots, faEye, faMagnifyingGlass, faPen, faRotateRight, faXmark } from '@fortawesome/free-solid-svg-icons'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { BanModal } from '@/admin/BanModal'
import { formatDay } from '@/admin/dates'
import { Icon } from '@/admin/Icon'
import { UserBadge } from '@/admin/UserBadge'
import { type OpenUser, UserModal } from '@/admin/UserModal'
import { useStatus } from '@/admin/use-status'
import { useUsers } from '@/admin/use-users'
import { FanAvatar } from '@/components/FanAvatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { Tooltip } from '@/components/ui/tooltip'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

const FILTERS: { value: UserFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'fans', label: 'Fans' },
  { value: 'banned', label: 'Banned' },
]
/** Wait until the typing stops, instead of searching after every letter. */
const TYPING_MS = 300

/** All users, with search, filter and pages. These three are in the address, so a reload and the Back button keep them. */
export function UsersPage() {
  const [params, setParams] = useSearchParams()
  const search = params.get('search') ?? ''
  const filter = FILTERS.find(({ value }) => value === params.get('filter'))?.value ?? 'all'
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1)
  const { data, isOld, error, reload } = useUsers(search, filter, page)
  const [open, setOpen] = useState<OpenUser | null>(null)
  const [toBan, setToBan] = useState<number | null>(null)
  const { reload: reloadStatus } = useStatus()
  const isTable = useMediaQuery('(min-width: 48rem)')

  /** The list, and the number of banned users in the menu. */
  function onSaved() {
    reload()
    reloadStatus()
  }

  /** Changes the address. Only what differs from the normal list is written there. */
  function show(next: { search?: string; filter?: UserFilter; page?: number }, replace = false) {
    const all = { search, filter, page: 1, ...next }
    const address = new URLSearchParams()
    if (all.search) address.set('search', all.search)
    if (all.filter !== 'all') address.set('filter', all.filter)
    if (all.page > 1) address.set('page', String(all.page))
    setParams(address, { replace })
  }

  return (
    // grid-cols-1: a column is never wider than the screen, however long an email is.
    <div className="grid grid-cols-1 gap-4">
      <title>Users | Admin | Krikbuzz Live</title>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_20rem]">
        <SearchField search={search} onSearch={(text) => show({ search: text }, true)} />
        <ToggleGroup label="Show" value={filter} onChange={(id) => show({ filter: id })} options={FILTERS} />
      </div>

      {/* Always present, so screen readers hear the new number after a search. */}
      <p role="status" className="sr-only">
        {data && !isOld && !error && `${data.total} ${data.total === 1 ? 'user' : 'users'} found`}
      </p>

      {error ? (
        <Message text={error}>
          <Button variant="outline" onClick={reload}>
            <Icon icon={faRotateRight} /> Try again
          </Button>
        </Message>
      ) : !data ? (
        <div className="grid gap-px overflow-hidden rounded-lg border bg-card p-4">
          <p className="sr-only">Loading the users</p>
          {[1, 2, 3, 4, 5, 6].map((row) => (
            <Skeleton key={row} className="my-2 h-12" />
          ))}
        </div>
      ) : data.users.length === 0 ? (
        <NoUsers search={search} filter={filter} total={data.total} onReset={() => show({ search: '', filter: 'all' })} />
      ) : (
        <div className={cn('grid grid-cols-1 gap-4 transition-opacity', isOld && 'opacity-60')}>
          {isTable ? <UserTable users={data.users} onOpen={setOpen} onBan={setToBan} /> : <UserCards users={data.users} onOpen={setOpen} onBan={setToBan} />}
          <Pages data={data} onPage={(next) => show({ page: next })} />
        </div>
      )}

      <UserModal target={open} onChange={setOpen} onSaved={onSaved} />
      <BanModal userId={toBan} onClose={() => setToBan(null)} onSaved={onSaved} />
    </div>
  )
}

function SearchField({ search, onSearch }: { search: string; onSearch: (text: string) => void }) {
  const [text, setText] = useState(search)
  const input = useRef<HTMLInputElement>(null)
  /** The search we put in the address ourselves. A different one there comes from the Back button or a link. */
  const sent = useRef(search)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    if (search === sent.current) return
    sent.current = search
    setText(search)
  }, [search])
  useEffect(() => () => clearTimeout(timer.current), [])

  function type(value: string, waitMs = TYPING_MS) {
    setText(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const next = value.trim()
      if (next === sent.current) return
      sent.current = next
      onSearch(next)
    }, waitMs)
  }

  return (
    <div role="search" className="relative">
      <Icon icon={faMagnifyingGlass} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={input}
        aria-label="Search name or email"
        placeholder="Search name or email"
        value={text}
        onChange={(event) => type(event.target.value)}
        maxLength={100}
        autoComplete="off"
        enterKeyHint="search"
        className="h-13 rounded-lg bg-card pr-12 pl-11"
      />
      {text && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Clear the search"
          onClick={() => {
            type('', 0)
            input.current?.focus()
          }}
          className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
        >
          <Icon icon={faXmark} className="size-4" />
        </Button>
      )}
    </div>
  )
}

interface ListProps {
  users: AdminUser[]
  onOpen: (target: OpenUser) => void
  onBan: (id: number) => void
}

/** For tablets and wider. */
function UserTable({ users, onOpen, onBan }: ListProps) {
  return (
    <Card className="overflow-hidden">
      <Table className="table-fixed">
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="pl-5">User</TableHead>
            <TableHead className="w-28">Status</TableHead>
            <TableHead className="w-28">Joined</TableHead>
            <TableHead className="w-26 text-right">Predictions</TableHead>
            <TableHead className="w-42">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id} className="hover:bg-muted/40">
              <TableCell className="pl-5">
                <div className="flex items-center gap-3">
                  <FanAvatar userId={user.id} name={user.name} avatar={user.avatar} className="size-10" />
                  <NameAndEmail user={user} />
                </div>
              </TableCell>
              <TableCell>
                <UserBadge user={user} showFan />
              </TableCell>
              <TableCell className="tabular-nums">{formatDay(user.joinedAt)}</TableCell>
              <TableCell className="text-right font-semibold tabular-nums">{user.predictions.toLocaleString()}</TableCell>
              <TableCell>
                {/* From the left, so the eye of the admin stays in line with the others. */}
                <div className="flex">
                  <Action icon={faEye} text="View" name={user.name} onClick={() => onOpen({ id: user.id, mode: 'view' })} />
                  {user.role === 'fan' && (
                    <>
                      <Action icon={faPen} text="Edit" name={user.name} onClick={() => onOpen({ id: user.id, mode: 'edit' })} />
                      <Action {...banAction(user)} name={user.name} onClick={() => onBan(user.id)} />
                    </>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}

const banAction = (user: AdminUser) => (user.chatBannedAt ? { icon: faCommentDots, text: 'Allow chat' } : { icon: faBan, text: 'Ban from chat' })

function Action({ icon, text, name, onClick }: { icon: IconDefinition; text: string; name: string; onClick: () => void }) {
  return (
    <Tooltip content={text}>
      <Button variant="ghost" size="icon" aria-label={`${text}: ${name}`} onClick={onClick} className="text-muted-foreground">
        <Icon icon={icon} />
      </Button>
    </Tooltip>
  )
}

/** For phones: a table would be too wide. */
function UserCards({ users, onOpen, onBan }: ListProps) {
  return (
    <ul className="grid grid-cols-1 gap-3">
      {users.map((user) => (
        <li key={user.id} className="rounded-xl border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <FanAvatar userId={user.id} name={user.name} avatar={user.avatar} className="size-10" />
            <NameAndEmail user={user} />
            <span className="ml-auto">
              <UserBadge user={user} />
            </span>
          </div>
          <p className="mt-3 flex flex-wrap justify-between gap-x-4 text-sm text-muted-foreground tabular-nums">
            <span>
              {user.predictions} {user.predictions === 1 ? 'prediction' : 'predictions'}
            </span>
            <span>Joined {formatDay(user.joinedAt)}</span>
          </p>
          <div className="mt-3 flex gap-2 *:flex-1">
            <Button variant="outline" aria-label={`View: ${user.name}`} onClick={() => onOpen({ id: user.id, mode: 'view' })}>
              <Icon icon={faEye} /> View
            </Button>
            {user.role === 'fan' && (
              <Button variant="outline" aria-label={`Edit: ${user.name}`} onClick={() => onOpen({ id: user.id, mode: 'edit' })}>
                <Icon icon={faPen} /> Edit
              </Button>
            )}
            {user.role === 'fan' && (
              <Button variant="outline" size="icon" aria-label={`${banAction(user).text}: ${user.name}`} onClick={() => onBan(user.id)} className="flex-none!">
                <Icon icon={banAction(user).icon} />
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

function NameAndEmail({ user }: { user: AdminUser }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-semibold" title={user.name}>
        {user.name}
      </p>
      <p className="truncate text-sm text-muted-foreground" title={user.email}>
        {user.email}
      </p>
    </div>
  )
}

function Pages({ data: { total, page, pageSize, users }, onPage }: { data: AdminUserPage; onPage: (page: number) => void }) {
  const first = (page - 1) * pageSize + 1
  const last = Math.ceil(total / pageSize)
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4 text-sm text-muted-foreground tabular-nums">
      <p>
        {first}–{first + users.length - 1} of {total}
      </p>
      {last > 1 && (
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Previous page" disabled={page === 1} onClick={() => onPage(page - 1)}>
            <Icon icon={faChevronLeft} />
          </Button>
          <p className="px-2">
            Page {page} of {last}
          </p>
          <Button variant="outline" size="icon" aria-label="Next page" disabled={page === last} onClick={() => onPage(page + 1)}>
            <Icon icon={faChevronRight} />
          </Button>
        </div>
      )}
    </nav>
  )
}

function NoUsers({ search, filter, total, onReset }: { search: string; filter: UserFilter; total: number; onReset: () => void }) {
  let text = 'There are no users here.'
  if (total > 0) text = 'This page is empty.'
  else if (search) text = `No ${filter === 'banned' ? 'banned user' : 'user'} matches “${search}”.`
  else if (filter === 'banned') text = 'Nobody is banned from the chat.'
  return (
    <Message text={text}>
      <Button variant="outline" onClick={onReset}>
        Show all users
      </Button>
    </Message>
  )
}

function Message({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-4 rounded-xl border bg-card px-4 py-12 shadow-xs text-center">
      <p className="max-w-full wrap-anywhere text-muted-foreground">{text}</p>
      {children}
    </div>
  )
}
