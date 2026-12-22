import {
  type BallMessage,
  type BattingRow,
  type BowlingRow,
  buildInningsCard,
  firstInningsOfMatch,
  type InningsCard,
  type MatchDetail,
} from '@krikbuzz/shared'
import { useState } from 'react'
import { Panel } from '@/components/Panel'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { inningsLabel, teamBatting } from '@/lib/cricket'

/** Runs per 100 balls faced, or a dash before the first ball. */
function strikeRate({ runs, balls }: BattingRow) {
  return balls === 0 ? '–' : ((runs / balls) * 100).toFixed(1)
}

/** Runs given away per over, or a dash before the first legal ball. */
function economy({ runs, overs }: BowlingRow) {
  // "3.4" is 3 overs and 4 balls, not 3.4 overs, so count the balls first.
  const [fullOvers = 0, extraBalls = 0] = overs.split('.').map(Number)
  const legalBalls = fullOvers * 6 + extraBalls
  return legalBalls === 0 ? '–' : ((runs / legalBalls) * 6).toFixed(2)
}

/** Both innings of the match being played, worked out again after every ball. */
export function ScorecardPanel({ match, balls }: { match: MatchDetail; balls: BallMessage[] }) {
  const [picked, setPicked] = useState<number | null>(null)
  const playing = balls.at(-1)?.innings ?? match.innings
  const first = firstInningsOfMatch(playing)
  // Innings numbers never reset, so a choice made in an earlier match is always below `first`.
  const shown = picked !== null && picked >= first ? picked : playing

  function cardFor(innings: number) {
    if (balls.length === 0) return match.scorecard.find((card) => card.innings === innings) ?? null
    // `balls` can start with the end of the previous match. Asking for one innings leaves those out.
    const inningsBalls = balls.filter((ball) => ball.innings === innings)
    return buildInningsCard(inningsBalls, teamBatting(match, innings))
  }

  return (
    <Panel
      title="Scorecard"
      aside={<span className="text-sm text-muted-foreground">{inningsLabel(shown)}</span>}
    >
      <Tabs value={String(shown)} onValueChange={(value) => setPicked(Number(value))} className="gap-4">
        <TabsList aria-label="Innings" className="h-auto w-full p-1">
          {[first, first + 1].map((innings) => (
            <TabsTrigger
              key={innings}
              value={String(innings)}
              className="h-11 min-w-0 px-1 leading-tight whitespace-normal text-muted-foreground data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none dark:data-[state=active]:border-border dark:data-[state=active]:bg-card"
            >
              {teamBatting(match, innings)}
            </TabsTrigger>
          ))}
        </TabsList>
        {[first, first + 1].map((innings) => {
          const card = cardFor(innings)
          return (
            <TabsContent key={innings} value={String(innings)} className="rounded-sm focus-visible:ring-2 focus-visible:ring-ring">
              {card ? <Innings card={card} /> : <NotStarted team={teamBatting(match, innings)} isSecond={innings > first} />}
            </TabsContent>
          )
        })}
      </Tabs>
    </Panel>
  )
}

function NotStarted({ team, isSecond }: { team: string; isSecond: boolean }) {
  return (
    <div className="py-8 text-center">
      <p className="font-medium">{team} {isSecond ? 'bat next' : 'bat first'}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {isSecond ? 'Their scorecard starts when this innings ends.' : 'The scorecard starts with the first ball.'}
      </p>
    </div>
  )
}

function Innings({ card }: { card: InningsCard }) {
  const { score } = card
  return (
    <div className="grid gap-6">
      <table className="w-full text-sm">
        <caption className="sr-only">{card.battingTeam} batting</caption>
        <thead>
          <tr className="border-b">
            <NameHeader>Batter</NameHeader>
            <NumberHeader short="R" full="Runs" />
            <NumberHeader short="B" full="Balls faced" />
            <NumberHeader short="4s" full="Fours" />
            <NumberHeader short="6s" full="Sixes" />
            <NumberHeader short="SR" full="Strike rate" />
          </tr>
        </thead>
        <tbody>
          {card.batting.map((row) => (
            <tr key={row.player} className="border-b">
              <th scope="row" className="py-2 text-left font-medium">
                {row.player}
                <span className={row.out ? 'block text-xs font-normal text-muted-foreground' : 'block text-xs text-primary'}>
                  {row.out ?? 'not out'}
                </span>
              </th>
              <NumberCell strong>{row.runs}</NumberCell>
              <NumberCell>{row.balls}</NumberCell>
              <NumberCell>{row.fours}</NumberCell>
              <NumberCell>{row.sixes}</NumberCell>
              <NumberCell>{strikeRate(row)}</NumberCell>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-b">
            <th scope="row" className="py-2 text-left font-normal text-muted-foreground">
              Extras
            </th>
            <td colSpan={5} className="text-right font-medium tabular-nums">
              {card.extras}
            </td>
          </tr>
          <tr>
            <th scope="row" className="py-2 text-left font-medium">
              Total
            </th>
            <td colSpan={5} className="py-2 text-right text-muted-foreground tabular-nums">
              {score.overs} overs{' '}
              <span className="ml-3 font-display text-2xl font-bold text-foreground">
                {score.runs}/{score.wickets}
              </span>
            </td>
          </tr>
        </tfoot>
      </table>

      <table className="w-full text-sm">
        <caption className="sr-only">Bowling against {card.battingTeam}</caption>
        <thead>
          <tr className="border-b">
            <NameHeader>Bowler</NameHeader>
            <NumberHeader short="O" full="Overs" />
            <NumberHeader short="R" full="Runs given away" />
            <NumberHeader short="W" full="Wickets" />
            <NumberHeader short="Econ" full="Economy, runs per over" />
          </tr>
        </thead>
        <tbody>
          {card.bowling.map((row) => (
            <tr key={row.player} className="border-b last:border-b-0">
              <th scope="row" className="py-3 text-left font-medium">
                {row.player}
              </th>
              <NumberCell>{row.overs}</NumberCell>
              <NumberCell>{row.runs}</NumberCell>
              <NumberCell strong>{row.wickets}</NumberCell>
              <NumberCell>{economy(row)}</NumberCell>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function NameHeader({ children }: { children: string }) {
  return (
    <th scope="col" className="pb-2 text-left text-xs font-medium text-muted-foreground">
      {children}
    </th>
  )
}

/** Shows the usual short form. Screen readers get the full name, and so does a mouse resting on it. */
function NumberHeader({ short, full }: { short: string; full: string }) {
  return (
    <th scope="col" title={full} className="relative pb-2 pl-3 text-right text-xs font-medium text-muted-foreground">
      <span aria-hidden="true">{short}</span>
      <span className="sr-only">{full}</span>
    </th>
  )
}

function NumberCell({ children, strong = false }: { children: string | number; strong?: boolean }) {
  return (
    <td className={strong ? 'pl-3 text-right font-bold tabular-nums' : 'pl-3 text-right text-muted-foreground tabular-nums'}>
      {children}
    </td>
  )
}
