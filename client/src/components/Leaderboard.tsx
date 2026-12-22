import type { LeaderboardRow } from '@krikbuzz/shared'
import { useAuth } from '@/auth/context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function Leaderboard({ rows }: { rows: LeaderboardRow[] | null }) {
  const { user } = useAuth()
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Leaderboard</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        {rows === null && <p className="text-muted-foreground">Loading…</p>}
        {rows?.length === 0 && <p className="text-muted-foreground">No predictions yet. Be the first!</p>}
        <ol className="grid gap-2">
          {rows?.map((row) => (
            <li key={row.userId} className={cn('flex gap-3', row.userId === user?.id && 'font-bold')}>
              <span className="w-6 tabular-nums">{row.rank}</span>
              <span className="min-w-0 flex-1 truncate">
                {row.name}
                {row.userId === user?.id && ' (you)'}
              </span>
              <span className="tabular-nums">{row.points} pts</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
