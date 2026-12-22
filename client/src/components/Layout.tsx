import { CircleUser, LogOut, SlidersHorizontal } from 'lucide-react'
import { Link, Outlet } from 'react-router'
import { useAuth } from '@/auth/context'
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

/** The header, and the page below it. */
export function Layout() {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:px-4 focus:py-3 focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[90rem] items-center justify-between gap-2 px-4">
          <Link to="/" className="flex min-h-11 items-center rounded-sm">
            <Logo />
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Account />
          </div>
        </div>
      </header>
      <Outlet />
      <Toaster />
    </>
  )
}

function Account() {
  const { user, loading, logout } = useAuth()
  if (loading) return null
  if (!user) {
    return (
      <nav aria-label="Account" className="flex items-center gap-1">
        {/* On the smallest screens there is room for one button. The signup page links to the login page. */}
        <Button asChild variant="ghost" className="max-[25rem]:hidden">
          <Link to="/login">Log in</Link>
        </Button>
        <Button asChild>
          <Link to="/signup">Sign up</Link>
        </Button>
      </nav>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="min-w-11" aria-label={`Account menu for ${user.name}`}>
          <CircleUser />
          <span className="max-w-32 truncate max-sm:hidden">{user.name}</span>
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
