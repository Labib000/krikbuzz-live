import type { ReactNode } from 'react'
import { Link, Outlet } from 'react-router'
import { AccountMenu } from '@/components/AccountMenu'
import { Footer } from '@/components/Footer'
import { Logo } from '@/components/Logo'
import { SkipLink } from '@/components/SkipLink'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Toaster } from '@/components/ui/sonner'
import { useScrollToTop } from '@/hooks/use-scroll-to-top'

/** The header, the page below it, and the footer. The page is the current route, unless `children` are given. */
export function Layout({ children }: { children?: ReactNode }) {
  useScrollToTop()
  return (
    <>
      <SkipLink />
      <header className="sticky top-0 z-40 h-(--header-height) border-b bg-background">
        <div className="mx-auto flex h-full max-w-[90rem] items-center justify-between gap-3 px-4">
          <Link to="/" className="flex min-h-11 shrink-0 items-center rounded-sm">
            <Logo />
          </Link>
          <div className="flex items-center min-[22.5rem]:gap-1">
            <ThemeToggle />
            <span aria-hidden="true" className="mx-2 h-6 w-px bg-border max-md:hidden" />
            <AccountMenu />
          </div>
        </div>
      </header>
      {children ?? <Outlet />}
      <Footer />
      <Toaster />
    </>
  )
}
