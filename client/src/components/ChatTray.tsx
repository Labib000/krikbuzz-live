import { STICKERS } from '@krikbuzz/shared'
import { useEffect, useRef } from 'react'
import { Sticker } from '@/components/Sticker'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

const EMOJIS: [emoji: string, name: string][] = [
  ['🏏', 'Cricket bat and ball'],
  ['🔥', 'Fire'],
  ['👏', 'Clapping'],
  ['🙌', 'Hands up'],
  ['💪', 'Strong arm'],
  ['🎯', 'Bullseye'],
  ['🏆', 'Trophy'],
  ['🎉', 'Party'],
  ['😂', 'Laughing'],
  ['😍', 'Heart eyes'],
  ['🤩', 'Star eyes'],
  ['😎', 'Cool'],
  ['🥳', 'Celebrating'],
  ['🤯', 'Mind blown'],
  ['😱', 'Screaming'],
  ['😭', 'Crying'],
  ['😬', 'Nervous'],
  ['🤞', 'Fingers crossed'],
  ['🙏', 'Please'],
  ['👍', 'Thumbs up'],
  ['👀', 'Eyes'],
  ['💙', 'Blue heart'],
  ['💜', 'Purple heart'],
  ['⚡', 'Lightning'],
]

interface Props {
  id: string
  /** A message is being checked, so a sticker can't be sent yet. */
  busy: boolean
  onSticker: (text: string) => void
  onEmoji: (emoji: string) => void
  onClose: () => void
}

/** Stickers and emojis, above the message bar. One tap sends a sticker; an emoji goes into the message. */
export function ChatTray({ id, busy, onSticker, onEmoji, onClose }: Props) {
  const tray = useRef<HTMLDivElement>(null)

  // Someone using a keyboard can go on from here, instead of having to find the tray.
  useEffect(() => {
    tray.current?.querySelector<HTMLElement>('[role=tab][data-state=active]')?.focus({ preventScroll: true })
  }, [])

  const itemClass = 'flex items-center justify-center rounded-md transition-[background-color,scale] hover:bg-muted active:scale-90'
  return (
    <Tabs
      ref={tray}
      id={id}
      defaultValue="stickers"
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      className="@container h-46 border-t px-3 pt-2"
    >
      <TabsList aria-label="Stickers and emojis" className="h-10 w-full">
        <TabsTrigger value="stickers">Stickers</TabsTrigger>
        <TabsTrigger value="emojis">Emojis</TabsTrigger>
      </TabsList>
      <TabsContent value="stickers" tabIndex={-1} className="grid min-h-0 grid-cols-4 grid-rows-2 gap-1">
        {STICKERS.map((text) => (
          <button
            key={text}
            type="button"
            aria-disabled={busy}
            onClick={() => onSticker(text)}
            className={`${itemClass} aria-disabled:opacity-60`}
          >
            <span className="sr-only">Send sticker: </span>
            <Sticker text={text} className="size-14 transition-transform hover:scale-110 hover:-rotate-6" />
          </button>
        ))}
      </TabsContent>
      <TabsContent value="emojis" tabIndex={-1} className="grid min-h-0 auto-rows-9 grid-cols-6 overflow-y-auto @min-[18rem]:auto-rows-10 @min-[18rem]:grid-cols-8">
        {EMOJIS.map(([emoji, name]) => (
          <button key={emoji} type="button" aria-label={name} onClick={() => onEmoji(emoji)} className={`${itemClass} text-2xl`}>
            {emoji}
          </button>
        ))}
      </TabsContent>
    </Tabs>
  )
}
