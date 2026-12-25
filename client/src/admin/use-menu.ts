import { useState } from 'react'
import { useLocation } from 'react-router'
import { MENU_GROUPS } from '@/admin/pages'

const FOLDED_KEY = 'krikbuzz-admin-folded'
const GROUPS_KEY = 'krikbuzz-admin-groups'

function read<T>(key: string, otherwise: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? otherwise
  } catch {
    return otherwise
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage is blocked: the menu still works, it just forgets.
  }
}

const groupOf = (path: string) => MENU_GROUPS.find(({ links }) => links.some(({ to }) => to.split('?')[0] === path))?.id

/** Which groups of the menu are open, and whether the sidebar is folded. The browser remembers both. */
export function useMenu() {
  const { pathname } = useLocation()
  const [folded, setFoldedState] = useState(() => read(FOLDED_KEY, false))
  const [openGroups, setGroupsState] = useState(() => read(GROUPS_KEY, MENU_GROUPS.map(({ id }) => id)))
  const [lastPath, setLastPath] = useState('')

  function setOpenGroups(ids: string[]) {
    setGroupsState(ids)
    write(GROUPS_KEY, ids)
  }
  function setFolded(next: boolean) {
    setFoldedState(next)
    write(FOLDED_KEY, next)
  }

  // Going to a page opens its group, so you can always see where you are. After that it may be closed again.
  if (pathname !== lastPath) {
    setLastPath(pathname)
    const group = groupOf(pathname)
    if (group && !openGroups.includes(group)) setGroupsState([...openGroups, group])
  }

  return { folded, setFolded, openGroups, setOpenGroups }
}

export type MenuState = ReturnType<typeof useMenu>
