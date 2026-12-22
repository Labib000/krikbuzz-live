import { ChevronDown, LogOut, SlidersHorizontal } from 'lucide-react'
import { useEffect } from 'react'
import { Link, Outlet, useLocation, useNavigationType } from 'react-router'
import { useAuth } from '@/auth/context'
import { FanAvatar } from '@/components/FanAvatar'
import { Footer } from '@/components/Footer'
import { Logo } from '@/components/Logo'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Toaster } from '@/components/ui/sonner'

/** The header, the page below it, and the footer. */
export function Layout() {
  useScrollToTop()
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:px-4 focus:py-3 focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 h-(--header-height) border-b bg-background">
        <div className="mx-auto flex h-full max-w-[90rem] items-center justify-between gap-3 px-4">
          <Link to="/" className="flex min-h-11 shrink-0 items-center rounded-sm">
            <Logo />
          </Link>
          <div className="flex items-center min-[22.5rem]:gap-1">
            <ThemeToggle />
            <span aria-hidden="true" className="mx-2 h-6 w-px bg-border max-md:hidden" />
            <Account />
          </div>
        </div>
      </header>
      <Outlet />
      <Footer />
      <Toaster />
    </>
  )
}

/** A new page opens at its top. Without this it would keep the scroll position of the page before it. */
function useScrollToTop() {
  const { key } = useLocation() // Different after every click on a link, even to the same page.
  const type = useNavigationType()
  useEffect(() => {
    // POP is the browser's Back or Forward button. The browser decides where those land.
    if (type !== 'POP') window.scrollTo(0, 0)
  }, [key, type])
}

function Account() {
  const { user, loading, logout } = useAuth()
  if (loading) return null
  if (!user) {
    return (
      <nav aria-label="Account" className="flex items-center gap-1 md:gap-2">
        {/* Phones only have room for one button. The signup page links to the login page. */}
        <Button asChild variant="ghost" size="header" className="max-md:hidden">
          <Link to="/login">Log in</Link>
        </Button>
        <Button asChild size="header">
          <Link to="/signup">Sign up</Link>
        </Button>
      </nav>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="min-w-11 px-1.5 has-[>svg]:px-1.5">
          <span className="sr-only">Account menu for </span>
          <FanAvatar userId={user.id} name={user.name} avatar={user.avatar} />
          {/* Phones only show the avatar, but screen readers always get the name. */}
          <span className="max-w-32 truncate max-md:sr-only">{user.name}</span>
          <ChevronDown className="text-muted-foreground max-md:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuLabel className="truncate">{user.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user.role === 'admin' && (
          <DropdownMenuItem asChild className="min-h-11">
            <Link to="/admin">
              <SlidersHorizontal /> Match control
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className="min-h-11" onSelect={logout}>
          <LogOut /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
