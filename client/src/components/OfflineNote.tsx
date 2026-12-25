import type { BallMessage } from '@krikbuzz/shared'
import { WifiOff } from 'lucide-react'
import { offlineText } from '@/lib/saved-match'

/** The line above the score. The page announces the same words to screen readers when the connection is lost. */
export function OfflineNote({ lastBall }: { lastBall: BallMessage | undefined }) {
  return (
    <p className="mb-4 flex items-start gap-3 rounded-lg border bg-card px-4 py-3 text-sm">
      <WifiOff aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-six-text" />
      <span className="text-muted-foreground">
        <b className="font-semibold text-foreground tabular-nums">{offlineText(lastBall)}</b> The live score comes back by itself.
      </span>
    </p>
  )
}
