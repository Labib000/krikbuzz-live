import type { ReactNode } from 'react'
import { PLAYER_PHOTOS, photoUrl } from '@/lib/player-photos'
import { teamInfo } from '@/lib/teams'

interface Props {
  player: string
  team: string
  /** A small icon on the corner of the photo, such as the bat of the batter on strike. */
  badge?: ReactNode
}

/** A player's face, or their initials in the team colour. The name is always next to it, so screen readers skip this. */
export function PlayerPhoto({ player, team, badge }: Props) {
  return (
    <span aria-hidden="true" className="relative block size-8 shrink-0">
      {PLAYER_PHOTOS[player] ? (
        <img src={photoUrl(player)} alt="" width="32" height="32" loading="lazy" className="size-8 rounded-full bg-muted" />
      ) : (
        <span
          className="grid size-8 place-items-center rounded-full text-xs font-semibold text-white [text-shadow:none]"
          style={{ backgroundColor: teamInfo(team).colour }}
        >
          {initials(player)}
        </span>
      )}
      {badge && (
        <span className="absolute -right-1.5 -bottom-1 grid size-4.5 place-items-center rounded-full bg-background">{badge}</span>
      )}
    </span>
  )
}

/** 'Naman Dhir' → 'ND' */
function initials(player: string) {
  const names = player.split(' ')
  return `${names[0]?.charAt(0)}${names.at(-1)?.charAt(0)}`
}
