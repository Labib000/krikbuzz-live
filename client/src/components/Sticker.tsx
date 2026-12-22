import type { StickerText } from '@krikbuzz/shared'
import { useId } from 'react'
import { cn } from '@/lib/utils'

interface Design {
  /** The 3D picture, from Microsoft's Fluent Emoji (see the credits page). */
  picture: string
  /** Moves the picture up, when the letters would hide something. */
  up?: number
  lines: string[]
  /** Text height, in a box of 128 x 128. */
  size: number
  /** The letters fade from the first colour to the second, inside an edge of the third. */
  from: string
  to: string
  edge: string
}

const DESIGNS: Record<StickerText, Design> = {
  'SIX!': { picture: 'rocket', lines: ['SIX!'], size: 46, from: '#fff3b0', to: '#ffab1f', edge: '#a3180f' },
  'FOUR!': { picture: 'bat', up: 14, lines: ['FOUR!'], size: 40, from: '#ffffff', to: '#8df29a', edge: '#0b5a25' },
  // An umpire raises one finger when a batter is out.
  'OUT!': { picture: 'finger', lines: ['OUT!'], size: 46, from: '#ffffff', to: '#ffc2c2', edge: '#b3141b' },
  'Howzat!': { picture: 'hands', lines: ['HOWZAT!'], size: 29, from: '#ffffff', to: '#ffd3f0', edge: '#8a1c7c' },
  'What a shot!': { picture: 'star-eyes', lines: ['WHAT A', 'SHOT!'], size: 29, from: '#ffffff', to: '#ffe27a', edge: '#5b1fa6' },
  'So close!': { picture: 'scream', lines: ['SO', 'CLOSE!'], size: 30, from: '#ffffff', to: '#a9e4ff', edge: '#0f4c9c' },
  'Go Mumbai!': { picture: 'blue-heart', lines: ['GO', 'MUMBAI!'], size: 28, from: '#fff6cf', to: '#ffc93c', edge: '#003a70' },
  'Go Kolkata!': { picture: 'purple-heart', lines: ['GO', 'KOLKATA!'], size: 26, from: '#fff6cf', to: '#ffc93c', edge: '#36185f' },
}

/** A 3D picture with big letters across the bottom. */
export function Sticker({ text, className }: { text: StickerText; className?: string }) {
  const { picture, up = 0, lines, size, from, to, edge } = DESIGNS[text]
  // The same sticker can be on the page many times, and an id must be unique.
  const gradient = useId()
  // Only one line: the letters reach a little higher into the picture.
  const bottom = lines.length === 1 ? 112 : 119

  return (
    <svg viewBox="0 0 128 128" role="img" aria-label={text} className={cn('overflow-visible', className)}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.25" stopColor={from} />
          <stop offset="0.85" stopColor={to} />
        </linearGradient>
      </defs>
      <image href={`/images/stickers/${picture}.webp`} x="12" y={-up} width="104" height="104" />
      <g transform="rotate(-6 64 100)" textAnchor="middle" strokeLinejoin="round" className="font-display font-bold italic">
        {/* Drawn three times on top of each other: a wide white edge, a coloured edge, and the letters. */}
        {[
          { fill: '#fff', stroke: '#fff', strokeWidth: size * 0.36 },
          { fill: edge, stroke: edge, strokeWidth: size * 0.2 },
          { fill: `url(#${gradient})` },
        ].map((layer, i) => (
          <g key={i} {...layer}>
            {lines.map((line, n) => (
              <text key={line} x="64" y={bottom - (lines.length - 1 - n) * size * 0.92} fontSize={size}>
                {line}
              </text>
            ))}
          </g>
        ))}
      </g>
    </svg>
  )
}
