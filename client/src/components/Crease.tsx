import type { BallMessage, BattingRow, BowlingRow } from '@krikbuzz/shared'
import type { ReactNode } from 'react'
import { atTheCrease } from '@/lib/cricket'

/** The two batters and the bowler, with their figures. */
export function Crease({ balls }: { balls: BallMessage[] }) {
  const crease = atTheCrease(balls)
  if (!crease) {
    const last = balls.at(-1)
    return (
      // As tall as the three rows, so the page doesn't jump between innings.
      <p className="flex h-23 items-center text-foreground/80">
        {!last && 'Waiting for the next ball.'}
        {last && `The next ${last.innings % 2 === 0 ? 'match' : 'innings'} starts in a moment.`}
      </p>
    )
  }

  // Sorted by name, not by who is on strike, so the rows don't swap places after every single.
  const batters = [crease.striker, crease.nonStriker].sort((a, b) => (a?.player ?? '~').localeCompare(b?.player ?? '~'))
  return (
    <ul className="grid gap-1">
      {batters.map((batter) => (
        <Batter key={batter?.player ?? 'new'} batter={batter} onStrike={batter === crease.striker} />
      ))}
      <Bowler bowler={crease.bowler} />
    </ul>
  )
}

function Batter({ batter, onStrike }: { batter: BattingRow | null; onStrike: boolean }) {
  return (
    <Row
      icon={onStrike && <BatIcon />}
      name={
        <>
          {batter?.player ?? 'New batter coming in'}
          {onStrike && <span className="sr-only"> (on strike)</span>}
        </>
      }
      strong={onStrike}
    >
      {batter && (
        <>
          <b className="font-display text-xl font-bold">{batter.runs}</b>
          <span className="sr-only"> runs from </span>
          <span className="w-9 text-right text-sm text-foreground/75">
            {batter.balls}
            <span aria-hidden="true">b</span>
            <span className="sr-only"> balls</span>
          </span>
        </>
      )}
    </Row>
  )
}

function Bowler({ bowler }: { bowler: BowlingRow }) {
  return (
    <Row icon={<BallIcon />} name={<><span className="sr-only">Bowling: </span>{bowler.player}</>}>
      <b className="font-display text-xl font-bold">
        {bowler.wickets}
        <span aria-hidden="true">-</span>
        <span className="sr-only"> wickets for </span>
        {bowler.runs}
      </b>
      <span className="sr-only"> runs in </span>
      <span className="w-9 text-right text-sm text-foreground/75">
        {bowler.overs}
        <span className="sr-only"> overs</span>
      </span>
    </Row>
  )
}

function Row({ icon, name, strong, children }: { icon: ReactNode; name: ReactNode; strong?: boolean; children: ReactNode }) {
  return (
    <li className="flex h-7 items-center gap-2 tabular-nums">
      {/* Always there, so names line up with and without an icon. */}
      <span className="grid w-5 shrink-0 place-items-center">{icon}</span>
      <span className={strong ? 'min-w-0 flex-1 truncate font-semibold' : 'min-w-0 flex-1 truncate text-foreground/80'}>
        {name}
      </span>
      {children}
    </li>
  )
}

function BatIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 fill-six">
      <g transform="rotate(45 10 10)">
        <rect x="9" y="0" width="2" height="6" rx="1" />
        <path d="M7 6.500h6V17a3 3 0 0 1-6 0z" />
      </g>
    </svg>
  )
}

function BallIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4">
      <circle cx="10" cy="10" r="9" className="fill-wicket" />
      <path d="M7 2.500c3 4.500 3 10.500 0 15M12 2c3 5 3 11 0 16" fill="none" strokeDasharray="2 1.500" className="stroke-wicket-foreground" />
    </svg>
  )
}
