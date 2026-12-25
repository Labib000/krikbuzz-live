import { ChevronDown, LogOut, SlidersHorizontal } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/context'
import { FanAvatar } from '@/components/FanAvatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

/** At the right end of the header: the account menu, or the buttons to log in and sign up. */
export function AccountMenu() {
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
              <SlidersHorizontal /> Admin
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
