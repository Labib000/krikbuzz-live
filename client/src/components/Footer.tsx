import { ArrowUp } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '@/auth/context'
import { Logo } from '@/components/Logo'
import { cn } from '@/lib/utils'

const linkStyle =
  'flex min-h-11 cursor-pointer items-center rounded-sm font-medium transition-colors hover:text-primary hover:underline underline-offset-4'

/** Links, and a note on every page that the match isn't real, because the teams and players are. */
export function Footer() {
  // On phones the match page has its tabs fixed to the bottom of the screen. Leave room for them.
  const { pathname } = useLocation()
  const hasBottomTabs = pathname === '/'
  // The photo on these pages reaches down to the footer, so there must be no gap between them.
  const isAuthPage = pathname === '/login' || pathname === '/signup'
  return (
    <footer className={cn('relative border-t bg-card text-sm', !isAuthPage && 'mt-8', hasBottomTabs && 'max-md:pb-16')}>
      {/* A soft green light on the top edge, brightest in the middle. */}
      <div aria-hidden="true" className="absolute inset-x-0 -top-px h-px bg-linear-to-r from-transparent via-primary to-transparent" />
      <div className="mx-auto max-w-[90rem] px-4">
        <div className="flex justify-between gap-x-12 gap-y-4 py-8 max-md:flex-col max-md:pb-4">
          <div>
            <Logo />
            <p className="mt-4 max-w-md leading-relaxed text-pretty text-muted-foreground">
              A simulated cricket match with made-up results. Not connected with the IPL, its teams or players.
            </p>
          </div>
          <FooterLinks />
        </div>
        <div className="flex items-center justify-between gap-4 border-t py-2 text-muted-foreground">
          <p>
            Built by <span className="font-medium text-foreground">Labib</span>
          </p>
          {/* A normal link to the page's content, so the next Tab press also continues from the top. */}
          <a href="#main" className={cn(linkStyle, 'gap-1.5')}>
            Back to top <ArrowUp aria-hidden="true" className="size-4" />
          </a>
        </div>
      </div>
    </footer>
  )
}

/** Only what this visitor can use. The server checks the admin role again; hiding a link protects nothing. */
function FooterLinks() {
  const { user, loading, logout } = useAuth()
  const links = [
    { to: '/', label: 'Live match' },
    { to: '/credits', label: 'Credits' },
  ]
  if (user?.role === 'admin') links.push({ to: '/admin', label: 'Match control' })
  if (!user && !loading) links.push({ to: '/login', label: 'Log in' }, { to: '/signup', label: 'Sign up' })
  return (
    <nav aria-label="Footer" className="md:shrink-0">
      {/* As high as the logo, so on wide screens both sit on one line. */}
      <ul className="flex flex-wrap gap-x-5 md:-mt-1.5 md:gap-x-8">
        {links.map(({ to, label }) => (
          <li key={to}>
            <Link to={to} className={linkStyle}>
              {label}
            </Link>
          </li>
        ))}
        {user && (
          <li>
            <button type="button" onClick={logout} className={linkStyle}>
              Log out
            </button>
          </li>
        )}
      </ul>
    </nav>
  )
}
