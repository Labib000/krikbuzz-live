import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '@/admin/Icon'
import { RollingNumber } from '@/components/RollingNumber'
import { Card } from '@/components/ui/card'

interface Props {
  label: string
  icon: IconDefinition
  value: number
  note: ReactNode
  /** The page with more about this number. */
  to?: string
  /** Tiles appear one after another: 0 is the first. */
  order: number
  /** A small graph or bar at the bottom. */
  children?: ReactNode
}

/** One important number. */
export function Tile({ label, icon, value, note, to, order, children }: Props) {
  return (
    <Card style={{ animationDelay: `${order * 60}ms` }} className={`${APPEAR} relative p-4 transition-[border-color] has-[a:hover]:border-input sm:p-5`}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm text-muted-foreground">
          {to ? (
            // The ::after covers the whole tile, so all of it can be tapped.
            <Link to={to} className="rounded-xs after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-[3px] focus-visible:after:ring-ring">
              {label}
            </Link>
          ) : (
            label
          )}
        </h2>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary max-[24rem]:hidden">
          <Icon icon={icon} />
        </span>
      </div>
      <p className="mt-1 font-display text-3xl font-semibold">
        <RollingNumber value={value} grouped />
      </p>
      <p className="mt-2 text-xs text-muted-foreground sm:text-sm">{note}</p>
      {children && <div className="mt-auto pt-3">{children}</div>}
    </Card>
  )
}

/** Cards come up softly, once. Without animation for people who asked for less motion, or they would wait for nothing. */
export const APPEAR = 'animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-backwards duration-400 motion-reduce:animate-none'
