import { faAnglesLeft, faChevronDown } from '@fortawesome/free-solid-svg-icons'
import { LayoutGroup } from 'motion/react'
import * as m from 'motion/react-m'
import { Link, useLocation, useSearchParams } from 'react-router'
import { Icon } from '@/admin/Icon'
import { MENU_GROUPS, type MenuGroup, type MenuLink, OVERVIEW } from '@/admin/pages'
import type { MenuState } from '@/admin/use-menu'
import { Logo } from '@/components/Logo'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

const row = 'relative flex min-h-11 w-full items-center rounded-lg font-display text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring'

/** The menu on wide screens. It can fold to a narrow bar with only the icons. */
export function Sidebar({ menu, banned }: { menu: MenuState; banned: number }) {
  const { folded, setFolded } = menu
  return (
    // layoutRoot: the sidebar stays in place while the page scrolls, so the green highlight must ignore the scrolling.
    <m.aside layoutRoot className="sticky top-0 flex h-dvh min-w-0 flex-col overflow-hidden border-r bg-card">
      <div className={cn('flex h-(--header-height) shrink-0 items-center border-b', folded ? 'justify-center' : 'px-5')}>
        <SiteLink small={folded} />
      </div>
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-3">
        <Menu id="sidebar" menu={menu} banned={banned} folded={folded} />
      </div>
      <div className="shrink-0 border-t p-3">
        <Hint text="Unfold the menu" show={folded}>
          <button
            type="button"
            aria-expanded={!folded}
            aria-label={folded ? 'Unfold the menu' : 'Fold the menu'}
            onClick={() => setFolded(!folded)}
            className={cn(row, 'cursor-pointer text-muted-foreground transition-colors hover:bg-muted hover:text-foreground', folded ? 'justify-center' : 'gap-3 px-3')}
          >
            <Icon icon={faAnglesLeft} className={cn('transition-transform duration-300', folded && 'rotate-180')} />
            {!folded && 'Fold the menu'}
          </button>
        </Hint>
      </div>
    </m.aside>
  )
}

export function SiteLink({ small = false }: { small?: boolean }) {
  return (
    <Link to="/" className="flex min-h-11 min-w-11 items-center justify-center rounded-sm">
      {small ? <img src="/favicon.svg" alt="Krikbuzz Live" className="size-8" /> : <Logo />}
      <span className="sr-only">, to the live match</span>
    </Link>
  )
}

interface MenuProps {
  /** The sidebar and the drawer each have their own highlight. */
  id: string
  menu: MenuState
  banned: number
  folded?: boolean
  onChoose?: () => void
}

/** Overview, and below it the groups. Folded there is no room for group names, so all icons show. */
export function Menu({ id, menu, banned, folded = false, onChoose }: MenuProps) {
  const current = useCurrentLink()
  const link = (item: MenuLink) => (
    <li key={item.to}>
      <MenuItem item={item} isCurrent={item.to === current} count={item.label === 'Banned' ? banned : 0} folded={folded} onChoose={onChoose} />
    </li>
  )

  return (
    <LayoutGroup id={id}>
      <nav aria-label="Admin">
        <ul>{link(OVERVIEW)}</ul>
        {folded ? (
          MENU_GROUPS.map((group) => (
            <ul key={group.id} aria-label={group.label} className="mt-3 grid gap-1 border-t pt-3">
              {group.links.map(link)}
            </ul>
          ))
        ) : (
          <Accordion type="multiple" value={menu.openGroups} onValueChange={menu.setOpenGroups} className="mt-3 grid gap-2">
            {MENU_GROUPS.map((group) => (
              <AccordionItem key={group.id} value={group.id}>
                <GroupTrigger group={group} hasCurrent={group.links.some(({ to }) => to === current)} />
                {/* The padding leaves room for the focus ring, which the closing animation would cut off. */}
                <AccordionContent>
                  <ul className="ml-5 grid gap-1 border-l py-1 pr-1 pl-2">{group.links.map(link)}</ul>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </nav>
    </LayoutGroup>
  )
}

function GroupTrigger({ group, hasCurrent }: { group: MenuGroup; hasCurrent: boolean }) {
  return (
    <AccordionTrigger className={cn(row, 'justify-between px-3 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground')}>
      <span className="flex items-center gap-2">
        {group.label}
        {/* Closed, with the current page inside: a dot shows where you are. */}
        {hasCurrent && <span aria-hidden="true" className="size-1.5 rounded-full bg-primary transition-opacity group-data-[state=open]:opacity-0" />}
      </span>
      <Icon icon={faChevronDown} className="size-3 transition-transform duration-200 group-data-[state=open]:rotate-180" />
    </AccordionTrigger>
  )
}

interface ItemProps {
  item: MenuLink
  isCurrent: boolean
  count: number
  folded: boolean
  onChoose?: () => void
}

function MenuItem({ item: { to, label, icon }, isCurrent, count, folded, onChoose }: ItemProps) {
  return (
    <Hint text={count > 0 ? `${label} (${count})` : label} show={folded}>
      <Link
        to={to}
        onClick={onChoose}
        aria-current={isCurrent ? 'page' : undefined}
        aria-label={folded ? label : undefined}
        className={cn(
          row,
          'transition-colors duration-200',
          folded ? 'justify-center' : 'gap-3 px-3',
          isCurrent ? 'text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )}
      >
        {/* One highlight for the whole menu: it slides to the new link. layoutDependency: only then, not when a group opens. */}
        {isCurrent && (
          <m.span
            layoutId="highlight"
            layoutDependency={to}
            transition={{ type: 'spring', duration: 0.4, bounce: 0.15 }}
            className="absolute inset-0 rounded-lg bg-primary"
          />
        )}
        <Icon icon={icon} className="relative size-4.5" />
        {!folded && <span className="relative mr-auto truncate">{label}</span>}
        {count > 0 &&
          (folded ? (
            <span aria-hidden="true" className="absolute top-2 right-2 size-2 rounded-full bg-wicket ring-2 ring-card" />
          ) : (
            <span className={cn('relative rounded-full px-2 py-0.5 text-xs tabular-nums', isCurrent ? 'bg-primary-foreground/20' : 'bg-muted')}>{count}</span>
          ))}
      </Link>
    </Hint>
  )
}

function Hint({ text, show, children }: { text: string; show: boolean; children: React.ReactElement }) {
  if (!show) return children
  return (
    <Tooltip content={text} side="right">
      {children}
    </Tooltip>
  )
}

/** "Users" and "Banned" are the same page with another filter, so the address alone isn't enough. */
function useCurrentLink() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  return pathname === '/admin/users' && params.get('filter') === 'banned' ? `${pathname}?filter=banned` : pathname
}
