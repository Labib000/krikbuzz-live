import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faArrowUpRightFromSquare, faBan, faBaseballBatBall, faComments, faGaugeHigh, faUsers } from '@fortawesome/free-solid-svg-icons'

export interface MenuLink {
  to: string
  label: string
  icon: IconDefinition
}

export interface MenuGroup {
  id: string
  label: string
  links: MenuLink[]
}

export const OVERVIEW: MenuLink = { to: '/admin/overview', label: 'Overview', icon: faGaugeHigh }

/** The parts of the menu that open and close. */
export const MENU_GROUPS: MenuGroup[] = [
  {
    id: 'community',
    label: 'Community',
    links: [
      { to: '/admin/users', label: 'Users', icon: faUsers },
      { to: '/admin/users?filter=banned', label: 'Banned', icon: faBan },
      { to: '/admin/chat', label: 'Chat', icon: faComments },
    ],
  },
  {
    id: 'match',
    label: 'The match',
    links: [
      { to: '/admin/match', label: 'Match control', icon: faBaseballBatBall },
      { to: '/', label: 'Live site', icon: faArrowUpRightFromSquare },
    ],
  },
]

/** The heading of each page. */
export const PAGE_TITLES: Record<string, string> = {
  '/admin/overview': 'Overview',
  '/admin/users': 'Users',
  '/admin/chat': 'Chat',
  '/admin/match': 'Match control',
}
