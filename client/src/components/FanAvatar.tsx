import { ADMIN_AVATAR, type Avatar } from '@krikbuzz/shared'
import { fanColour } from '@/lib/fans'
import { cn } from '@/lib/utils'

interface Props {
  userId: number
  name: string
  avatar: Avatar | null
  className?: string
}

/** The picture a fan chose at signup, or the first letter of their name. The name is always written next to it. */
export function FanAvatar({ userId, name, avatar, className }: Props) {
  // The admin's badge is a complete circle, so it needs no colour behind it.
  if (avatar === ADMIN_AVATAR) {
    return <img src="/images/avatars/admin.svg" alt="" className={cn('size-8 shrink-0 rounded-full', className)} />
  }
  const colour = fanColour(userId)
  // [...name] splits by whole characters, so a name that starts with an emoji isn't cut in half.
  const letter = [...name.trim()][0]?.toUpperCase()
  return (
    <span
      aria-hidden="true"
      // Behind a picture the colour is much lighter, so the picture stands out.
      style={{ backgroundColor: avatar ? `color-mix(in srgb, ${colour} 30%, var(--card))` : colour }}
      className={cn('flex size-8 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold text-white', className)}
    >
      {avatar ? <img src={`/images/avatars/${avatar}.webp`} alt="" className="size-[70%]" /> : letter}
    </span>
  )
}
