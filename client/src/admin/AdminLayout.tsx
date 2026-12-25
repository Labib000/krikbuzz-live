import { faBars, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { Icon } from '@/admin/Icon'
import { PAGE_TITLES } from '@/admin/pages'
import { Menu, Sidebar, SiteLink } from '@/admin/Sidebar'
import { type MenuState, useMenu } from '@/admin/use-menu'
import { usePolling } from '@/admin/use-polling'
import type { StatusState } from '@/admin/use-status'
import { AccountMenu } from '@/components/AccountMenu'
import { SkipLink } from '@/components/SkipLink'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useScrollToTop } from '@/hooks/use-scroll-to-top'
import { getStatus } from '@/lib/api'
import { cn } from '@/lib/utils'

const pageWidth = 'mx-auto max-w-[90rem]'
const STATUS_MS = 5000

/** The frame of the admin area: a sidebar on wide screens, a menu button on smaller ones, and the page. */
export function AdminLayout() {
  useScrollToTop()
  const { pathname } = useLocation()
  const isWide = useMediaQuery('(min-width: 64rem)')
  const menu = useMenu()
  const status = usePolling(getStatus, STATUS_MS)
  const banned = status.data?.banned ?? 0

  return (
    <TooltipProvider delayDuration={300}>
      <div
        className={cn(
          'transition-[grid-template-columns] duration-300 ease-out lg:grid',
          menu.folded ? 'lg:grid-cols-[4.5rem_minmax(0,1fr)]' : 'lg:grid-cols-[16rem_minmax(0,1fr)]',
        )}
      >
        <SkipLink />
        {isWide && <Sidebar menu={menu} banned={banned} />}
        <div className="min-w-0">
          <header className="sticky top-0 z-40 h-(--header-height) border-b bg-background/80 backdrop-blur-md">
            {/* As wide as the page below, so the title and the content start on the same line. */}
            <div className={cn(pageWidth, 'flex h-full items-center gap-1 px-2 lg:px-6')}>
              {!isWide && <MenuDrawer menu={menu} banned={banned} />}
              <h1 className="mr-auto truncate font-display text-xl font-semibold md:text-2xl">{PAGE_TITLES[pathname] ?? 'Page not found'}</h1>
              <ThemeToggle />
              <AccountMenu />
            </div>
          </header>
          {/* tabIndex -1: a script can put the focus here, but the Tab key skips it. */}
          <main id="main" tabIndex={-1} className={cn(pageWidth, 'p-4 outline-none lg:p-6')}>
            {/* A new key is a new element, so every page fades in. */}
            <div key={pathname} className="animate-in duration-200 fade-in-0">
              <Outlet context={status satisfies StatusState} />
            </div>
          </main>
        </div>
        <Toaster mobileBottom="1rem" />
      </div>
    </TooltipProvider>
  )
}

/** The same menu for phones and tablets. It slides in from the left and closes after choosing a page. */
function MenuDrawer({ menu, banned }: { menu: MenuState; banned: number }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open the menu">
          <Icon icon={faBars} className="size-5" />
        </Button>
      </DialogTrigger>
      <DialogContent
        // No description: the title says it all.
        aria-describedby={undefined}
        className="inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto border-r pb-[env(safe-area-inset-bottom)] data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left"
      >
        <DialogTitle className="sr-only">Admin menu</DialogTitle>
        <div className="flex h-(--header-height) shrink-0 items-center justify-between border-b pr-2 pl-5">
          <SiteLink />
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close the menu">
              <Icon icon={faXmark} className="size-5" />
            </Button>
          </DialogClose>
        </div>
        <div className="p-3">
          <Menu id="drawer" menu={menu} banned={banned} onChoose={() => setOpen(false)} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
