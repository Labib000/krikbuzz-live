import type { Highlight, InningsSummary } from '@krikbuzz/shared'
import { ClipboardList } from 'lucide-react'
import { Panel } from '@/components/Panel'
import { PlayerPhoto } from '@/components/PlayerPhoto'
import { TeamCrest } from '@/components/TeamCrest'
import { Skeleton } from '@/components/ui/skeleton'
import { inningsLabel } from '@/lib/cricket'
import { teamInfo } from '@/lib/teams'

interface Props {
  /** Undefined while loading, null if no innings has ended yet. */
  summary: InningsSummary | null | undefined
  failed: boolean
}

/** The innings that ended last: the score, a few words and 3 highlights. */
export function SummaryCard({ summary, failed }: Props) {
  return (
    <Panel
      title="Innings summary"
      bodyClassName="p-0"
      aside={
        summary && (
          <span className="text-xs whitespace-nowrap text-muted-foreground min-[22.5rem]:text-sm">
            <span className="max-[25rem]:hidden">{inningsLabel(summary.innings)}</span>
            {/* Small phones only have room for "1st innings". */}
            <span className="min-[25rem]:hidden">{inningsLabel(summary.innings).split(', ')[1]}</span>
          </span>
        )
      }
    >
      {summary === undefined && failed && <p className="p-4 text-sm text-muted-foreground">Couldn’t load the summary. Trying again…</p>}
      {summary === undefined && !failed && (
        <div className="grid gap-3 p-4">
          <p className="sr-only">Loading the innings summary</p>
          <Skeleton className="h-16" />
          <Skeleton className="h-5" />
          <Skeleton className="h-5 w-3/5" />
        </div>
      )}
      {summary === null && (
        <p className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
          <ClipboardList aria-hidden="true" className="size-6 shrink-0" />
          The first summary comes when this innings ends.
        </p>
      )}
      {/* The key plays the entrance again for each new innings. */}
      {summary && <Result key={summary.innings} summary={summary} />}
    </Panel>
  )
}

function Result({ summary: { battingTeam, score, summary, highlights, source } }: { summary: InningsSummary }) {
  return (
    <div className="animate-in duration-300 fade-in">
      {/* Always dark, like the scoreboard, with a glow in the team's colour. */}
      <div
        className="dark flex items-center gap-3 bg-background px-4 py-4 text-foreground"
        style={{ backgroundImage: `radial-gradient(circle at 0% 50%, ${teamInfo(battingTeam).colour}, transparent 75%)` }}
      >
        <TeamCrest team={battingTeam} className="h-9 min-[22.5rem]:h-11" />
        <h3 className="min-w-0 flex-1 font-display text-sm leading-tight min-[22.5rem]:text-base font-semibold text-balance">{battingTeam}</h3>
        <div className="shrink-0 text-right">
          <p className="font-display text-2xl leading-none min-[22.5rem]:text-3xl font-bold">
            {score.runs}
            <span aria-hidden="true">/</span>
            <span className="sr-only"> for </span>
            {score.wickets}
          </p>
          <p className="mt-1 text-xs text-foreground/80 tabular-nums">{score.overs} overs</p>
        </div>
      </div>
      <p className="px-4 pt-4 pb-3 leading-relaxed">{summary}</p>
      <h4 className="sr-only">Highlights</h4>
      <ul className="px-4 pb-1">
        {highlights.map((highlight, i) => (
          <li
            key={highlight.text}
            // One after another.
            style={{ animationDelay: `${100 + i * 80}ms` }}
            className="flex animate-in items-center gap-3 border-t py-3 text-sm fill-mode-both duration-300 fade-in slide-in-from-bottom-2"
          >
            <Face highlight={highlight} />
            <span className="min-w-0">{highlight.text}</span>
          </li>
        ))}
      </ul>
      {source === 'ai' && <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">Written by AI, checked against the scorecard.</p>}
    </div>
  )
}

/** The player, or a ball when the highlight is about an over or the whole team. */
function Face({ highlight: { player, team } }: { highlight: Highlight }) {
  if (player && team) return <PlayerPhoto player={player} team={team} />
  return (
    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-muted">
      <img src="/favicon.svg" alt="" width="20" height="20" className="size-5" />
    </span>
  )
}
