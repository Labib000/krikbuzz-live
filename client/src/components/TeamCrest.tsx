import { teamInfo } from '@/lib/teams'
import { cn } from '@/lib/utils'

/** The team's logo. The team name is always next to it, so the alt text is empty. */
export function TeamCrest({ team, className }: { team: string; className?: string }) {
  const { logo } = teamInfo(team)
  return logo ? <img src={logo} alt="" className={cn('h-12 w-auto shrink-0', className)} /> : null
}
