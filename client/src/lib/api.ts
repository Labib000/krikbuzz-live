import type { ApiError, BallMessage, MatchDetail } from '@krikbuzz/shared'

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`/api${path}`, { signal })
  if (!res.ok) {
    // A proxy error page isn't JSON, so fall back to the status code.
    const body = (await res.json().catch(() => null)) as ApiError | null
    throw new Error(body?.error ?? `Request failed (${res.status})`)
  }
  return (await res.json()) as T
}

export const getMatch = (id: string, signal?: AbortSignal) => getJson<MatchDetail>(`/matches/${id}`, signal)

export const getBalls = async (id: string, since: number, signal?: AbortSignal) =>
  (await getJson<{ balls: BallMessage[] }>(`/matches/${id}/balls?since=${since}`, signal)).balls
