import { MessageCircle, Target, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'

const BENEFITS = [
  { icon: Target, title: 'Predict every over', text: '10 points if you’re right.' },
  { icon: Trophy, title: 'Climb the leaderboard', text: 'Updated after every over.' },
  { icon: MessageCircle, title: 'Chat with fans', text: 'Talk about every ball.' },
]

interface Props {
  className?: string
  itemClassName?: string
  /** Three columns with the icon above the words, instead of a list. */
  centred?: boolean
}

/** What an account is good for. Shown to visitors on the match page and next to the login form. */
export function Benefits({ className, itemClassName, centred }: Props) {
  return (
    <ul className={cn(centred ? 'grid-cols-3 gap-4' : 'gap-5', className)}>
      {BENEFITS.map(({ icon: Icon, title, text }, i) => (
        // The delay only matters where itemClassName adds an animation: the lines then appear one after another.
        <li
          key={title}
          className={cn('flex gap-3', centred && 'flex-col items-center text-center', itemClassName)}
          style={{ animationDelay: `${300 + i * 120}ms` }}
        >
          {centred ? (
            <span className="grid size-11 place-items-center rounded-full border border-primary/40 bg-background/70">
              <Icon aria-hidden="true" className="size-5 text-primary" />
            </span>
          ) : (
            <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          )}
          <div>
            <p className={cn('font-medium', centred && 'max-xl:text-sm')}>{title}</p>
            <p className={cn('text-sm text-muted-foreground', centred && 'max-xl:text-xs')}>{text}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
