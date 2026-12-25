import type { AdminUser } from '@krikbuzz/shared'
import { faBan, faShieldHalved } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '@/admin/Icon'
import { Badge } from '@/components/ui/badge'

/** "Admin", "Banned" or, if `showFan` is set, "Fan". */
export function UserBadge({ user, showFan = false }: { user: AdminUser; showFan?: boolean }) {
  if (user.role === 'admin') {
    return (
      <Badge variant="gold">
        <Icon icon={faShieldHalved} className="size-3" />
        Admin
      </Badge>
    )
  }
  if (user.chatBannedAt) {
    return (
      <Badge variant="wicket">
        <Icon icon={faBan} className="size-3" />
        Banned
      </Badge>
    )
  }
  return showFan ? <Badge variant="muted">Fan</Badge> : null
}
