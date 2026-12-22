import type { BallMessage, BattingRow, BowlingRow, MatchDetail } from '@krikbuzz/shared'
import type { ReactNode } from 'react'
import { PlayerPhoto } from '@/components/PlayerPhoto'
import { atTheCrease, teamBatting } from '@/lib/cricket'
import { cn } from '@/lib/utils'

/** The two batters and the bowler, with their figures. */
export function Crease({ match, balls }: { match: MatchDetail; balls: BallMessage[] }) {
  const crease = atTheCrease(balls)
  if (!crease) {
    const last = balls.at(-1)
    return (
      // As tall as the three rows, so the page doesn't jump between innings.
      <p className="flex h-29 items-center text-foreground/80">
        {!last && 'Waiting for the next ball.'}
        {last && `The next ${last.innings % 2 === 0 ? 'match' : 'innings'} starts in a moment.`}
      </p>
    )
  }

  const innings = balls.at(-1)!.innings
  const batting = teamBatting(match, innings)
  const bowling = teamBatting(match, innings + 1)
  // Sorted by name, not by who is on strike, so the rows don't swap places after every single.
  const batters = [crease.striker, crease.nonStriker].sort((a, b) => (a?.player ?? '~').localeCompare(b?.player ?? '~'))
  return (
    <ul className="grid gap-1">
      {batters.map((batter) => (
        <Batter key={batter?.player ?? 'new'} batter={batter} team={batting} onStrike={batter === crease.striker} />
      ))}
      <Bowler bowler={crease.bowler} team={bowling} />
    </ul>
  )
}

function Batter({ batter, team, onStrike }: { batter: BattingRow | null; team: string; onStrike: boolean }) {
  return (
    <Row
      photo={
        batter ? (
          <PlayerPhoto player={batter.player} team={team} badge={onStrike && <BatIcon />} />
        ) : (
          <span className="block size-8 rounded-full border border-dashed border-foreground/35" />
        )
      }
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
          <b className="text-lg font-bold">{batter.runs}</b>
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

function Bowler({ bowler, team }: { bowler: BowlingRow; team: string }) {
  return (
    <Row
      photo={<PlayerPhoto player={bowler.player} team={team} badge={<img src="/favicon.svg" alt="" className="size-3.5" />} />}
      name={<><span className="sr-only">Bowling: </span>{bowler.player}</>}
    >
      <b className="text-lg font-bold">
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

function Row({ photo, name, strong, children }: { photo: ReactNode; name: ReactNode; strong?: boolean; children: ReactNode }) {
  return (
    <li className="flex h-9 items-center gap-3 tabular-nums">
      {photo}
      {/* On small phones a long name takes two smaller lines, which still fit in the row. */}
      <span className={cn('min-w-0 flex-1 leading-tight @max-[22rem]:text-sm', strong ? 'font-semibold' : 'text-foreground/80')}>{name}</span>
      {children}
    </li>
  )
}

function BatIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-3.5 fill-six">
      <g transform="rotate(45 10 10)">
        <rect x="9" y="0" width="2" height="6" rx="1" />
        <path d="M7 6.500h6V17a3 3 0 0 1-6 0z" />
      </g>
    </svg>
  )
}
