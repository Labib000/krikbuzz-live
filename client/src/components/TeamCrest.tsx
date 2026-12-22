import { cn } from '@/lib/utils'

/** A shield for each of our two made-up teams: a falling meteor, and a comet with its tail. */
export function TeamCrest({ team, className }: { team: string; className?: string }) {
  const isMeteors = team.includes('Meteors')
  return (
    <svg viewBox="0 0 40 46" aria-hidden="true" className={cn('h-12 w-auto shrink-0', className)}>
      <path
        d="M20 1.500 38 7v15c0 11-7 18.500-18 22.500C9 40.500 2 33 2 22V7z"
        fill={isMeteors ? '#1f4fd1' : '#f0b429'}
        stroke={isMeteors ? '#8fb0ff' : '#fff0c2'}
        strokeWidth="1.500"
      />
      {isMeteors ? (
        <g fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="2.200">
          <path d="M31 10 21 20M27 8l-9 9M33 15l-9 9" opacity=".75" />
          <circle cx="15.500" cy="26.500" r="6.500" fill="#ff7a3d" stroke="#fff" />
        </g>
      ) : (
        <g fill="#7a1420">
          <path d="M8 31c4-9 10-15 19-18-5 5-6 8-6 12z" opacity=".55" />
          <path d="m27 9 2.100 4.600 5 .600-3.700 3.400 1 5-4.400-2.500-4.400 2.500 1-5-3.700-3.400 5-.600z" />
        </g>
      )}
    </svg>
  )
}
