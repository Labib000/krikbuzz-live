import { type Avatar, AVATARS } from '@krikbuzz/shared'
import { useState } from 'react'

interface Props {
  /** Chosen at the start. Left out: one by chance, so nobody has to answer. Null: none. */
  initial?: Avatar | null
  note?: string
}

/** Radio buttons that look like round pictures. */
export function AvatarPicker({ initial, note = 'shown next to your name' }: Props) {
  // The function runs only once, so the choice doesn't jump around while the fan is typing.
  const [first] = useState(() => (initial === undefined ? AVATARS[Math.floor(Math.random() * AVATARS.length)] : initial))
  return (
    <fieldset className="@container min-w-0">
      <legend className="mb-2 text-sm font-medium">
        Avatar <span className="font-normal text-muted-foreground">({note})</span>
      </legend>
      {/* 4 x 2 on phones, one row where all 8 fit. */}
      <div className="grid grid-cols-4 justify-items-center gap-2 @min-[23rem]:grid-cols-8 @min-[23rem]:gap-1">
        {AVATARS.map((avatar) => (
          <label
            key={avatar}
            className="flex size-13 cursor-pointer items-center justify-center rounded-full border border-input bg-background transition hover:bg-muted has-checked:border-primary has-checked:bg-primary/15 has-checked:ring-2 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ring @min-[23rem]:size-11 forced-colors:has-checked:border-4 forced-colors:has-checked:border-[Highlight]"
          >
            {/* Hidden from the eye only: keyboard and screen readers use the real radio button. */}
            <input type="radio" name="avatar" value={avatar} defaultChecked={avatar === first} aria-label={avatar} className="sr-only" />
            <img src={`/images/avatars/${avatar}.webp`} alt="" className="size-8 @min-[23rem]:size-7" />
          </label>
        ))}
      </div>
    </fieldset>
  )
}
