import type { Bucket, Votes } from '@krikbuzz/shared'

const LIMITS: Record<Bucket, { from: number; to: number }> = {
  '0-5': { from: 0, to: 5 },
  '6-10': { from: 6, to: 10 },
  '11+': { from: 11, to: Infinity },
}

/** Where an over stands, compared with what the fan said. Runs only go up, so "past" can't be undone. */
export function progress(bucket: Bucket, runs: number): { state: 'below' | 'in' | 'past'; text: string } {
  const { from, to } = LIMITS[bucket]
  if (runs < from) return { state: 'below', text: `${from - runs} more to reach it` }
  if (runs > to) return { state: 'past', text: 'Went past it' }
  return { state: 'in', text: 'In your range' }
}

export const countVotes = (votes: Votes) => votes['0-5'] + votes['6-10'] + votes['11+']

/** 1st, 2nd, 3rd, 4th, 11th, 21st... */
export function ordinal(n: number) {
  const isTeen = n % 100 >= 11 && n % 100 <= 13
  const ending = isTeen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${ending}`
}
