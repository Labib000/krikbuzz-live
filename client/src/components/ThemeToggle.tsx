import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'

/** Switches between night (dark) and day (light). public/theme.js applies the saved choice on the next visit. */
export function ThemeToggle() {
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'))

  function toggle() {
    const next = !isDark
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('krikbuzz-theme', next ? 'dark' : 'light')
    } catch {
      // Storage is blocked: the switch still works until the page is closed.
    }
    setIsDark(next)
  }

  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>
      {isDark ? <Sun /> : <Moon />}
    </Button>
  )
}
