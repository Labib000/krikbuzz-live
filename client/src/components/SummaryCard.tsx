import type { InningsSummary } from '@krikbuzz/shared'
import { Panel } from '@/components/Panel'
import { Skeleton } from '@/components/ui/skeleton'
import { inningsLabel } from '@/lib/cricket'

interface Props {
  /** Undefined while loading, null if no innings has ended yet. */
  summary: InningsSummary | null | undefined
  failed: boolean
}

/** The innings that ended last, in a few words and 3 highlights. */
export function SummaryCard({ summary, failed }: Props) {
  return (
    <Panel
      title="Innings summary"
      aside={
        summary && (
          <span className="text-right text-xs text-muted-foreground min-[22.5rem]:text-sm">{inningsLabel(summary.innings)}</span>
        )
      }
    >
      {summary === undefined && failed && <p className="text-sm text-muted-foreground">Couldn’t load the summary. Trying again…</p>}
      {summary === undefined && !failed && (
        <div className="grid gap-2">
          <p className="sr-only">Loading the innings summary</p>
          <Skeleton className="h-5" />
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-5 w-3/5" />
        </div>
      )}
      {summary === null && <p className="text-sm text-muted-foreground">The first summary comes when this innings ends.</p>}
      {summary && (
        <>
          <p>{summary.summary}</p>
          <h3 className="mt-4 mb-2 text-sm font-semibold">Highlights</h3>
          <ul className="grid list-disc gap-1.5 pl-5 text-sm marker:text-primary">
            {summary.highlights.map((highlight) => (
              <li key={highlight}>{highlight}</li>
            ))}
          </ul>
          {summary.source === 'ai' && <p className="mt-3 text-xs text-muted-foreground">Written by AI from the balls of this innings</p>}
        </>
      )}
    </Panel>
  )
}
