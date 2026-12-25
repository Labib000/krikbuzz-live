import type {
  AdminCharts,
  AdminStatus,
  AdminUserDetail,
  AdminUserPage,
  ApiError,
  AskResponse,
  AuthResponse,
  Avatar,
  BallMessage,
  ChartRange,
  Bucket,
  ChatMessage,
  InningsSummary,
  LeaderboardRow,
  MatchDetail,
  Prediction,
  PublicUser,
  UserChanges,
  UserFilter,
  Votes,
} from '@krikbuzz/shared'

// Kept in localStorage so a reload doesn't log the fan out. A script injected into the page could
// read it, so the server's security headers only allow scripts from our own site.
const TOKEN_KEY = 'krikbuzz-token'
export const getToken = () => localStorage.getItem(TOKEN_KEY)
export function saveToken(token: string | null) {
  if (token === null) localStorage.removeItem(TOKEN_KEY)
  else localStorage.setItem(TOKEN_KEY, token)
}

/** `status` is the HTTP status, or 0 when the server could not be reached. */
export class RequestError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}) {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch {
    throw new RequestError(0, 'Can’t reach the server. Check your connection and try again.')
  }
  if (!res.ok) {
    // A proxy error page isn't JSON, so fall back to the status code.
    const body = (await res.json().catch(() => null)) as ApiError | null
    throw new RequestError(res.status, body?.error ?? `Request failed (${res.status})`)
  }
  return (await res.json()) as T
}

export const getMatch = (id: string, signal?: AbortSignal) => request<MatchDetail>(`/matches/${id}`, { signal })

export const signup = (body: { email: string; password: string; name: string; avatar: Avatar | null }) =>
  request<AuthResponse>('/auth/signup', { method: 'POST', body })
export const login = (body: { email: string; password: string }) =>
  request<AuthResponse>('/auth/login', { method: 'POST', body })
export const getMe = (signal?: AbortSignal) => request<{ user: PublicUser }>('/auth/me', { signal })

export const getLeaderboard = async (id: string, signal?: AbortSignal) =>
  (await request<{ leaderboard: LeaderboardRow[] }>(`/matches/${id}/leaderboard`, { signal })).leaderboard
export const getMyPredictions = async (id: string, signal?: AbortSignal) =>
  (await request<{ predictions: Prediction[] }>(`/matches/${id}/predictions/me`, { signal })).predictions
export const predict = async (id: string, body: { innings: number; over: number; bucket: Bucket }) =>
  (await request<{ prediction: Prediction }>(`/matches/${id}/predictions`, { method: 'POST', body })).prediction

/** How all fans voted on an over. Refused until you have voted on it yourself. */
export const getVotes = async (id: string, { innings, over }: { innings: number; over: number }, signal?: AbortSignal) =>
  (await request<{ votes: Votes }>(`/matches/${id}/predictions/votes?innings=${innings}&over=${over}`, { signal })).votes

export const getChat = async (id: string, signal?: AbortSignal) =>
  (await request<{ messages: ChatMessage[] }>(`/matches/${id}/chat`, { signal })).messages
/** The messages just before this one, oldest first. */
export const getOlderChat = async (id: string, before: number) =>
  (await request<{ messages: ChatMessage[] }>(`/matches/${id}/chat?before=${before}`)).messages
export const sendChat = (id: string, text: string) =>
  request<{ message: ChatMessage }>(`/matches/${id}/chat`, { method: 'POST', body: { text } })
/** Admin only. */
export const deleteChat = (id: string, messageId: number) =>
  request<{ deleted: number }>(`/matches/${id}/chat/${messageId}`, { method: 'DELETE' })

/** The two innings that ended last, newest first. */
export const getSummaries = async (id: string, signal?: AbortSignal) =>
  (await request<{ summaries: InningsSummary[] }>(`/matches/${id}/summaries`, { signal })).summaries

/** Needs no login. The answer comes only from the stored balls. */
export const askMatch = (id: string, question: string, signal?: AbortSignal) =>
  request<AskResponse>(`/matches/${id}/ask`, { method: 'POST', body: { question }, signal })

/** Admin only: bowls extra balls right now. */
export const simulate = (id: string, balls: number) =>
  request<{ balls: BallMessage[] }>(`/matches/${id}/simulate`, { method: 'POST', body: { balls } })

/** Admin only, like everything below. */
export const getStatus = (signal?: AbortSignal) => request<AdminStatus>('/admin/status', { signal })
/** `offset`: how many minutes this computer's clock is ahead of UTC, so that a day starts at midnight here. */
export const getCharts = (range: ChartRange, signal?: AbortSignal) =>
  request<AdminCharts>(`/admin/charts?range=${range}&offset=${-new Date().getTimezoneOffset()}`, { signal })
export const getUsers = (query: { search: string; filter: UserFilter; page: number }, signal?: AbortSignal) =>
  request<AdminUserPage>(`/admin/users?${new URLSearchParams({ ...query, page: String(query.page) })}`, { signal })
export const getUser = async (id: number, signal?: AbortSignal) =>
  (await request<{ user: AdminUserDetail }>(`/admin/users/${id}`, { signal })).user
export const changeUser = async (id: number, body: UserChanges) =>
  (await request<{ user: AdminUserDetail }>(`/admin/users/${id}`, { method: 'PATCH', body })).user
