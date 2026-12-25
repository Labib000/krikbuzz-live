import type { ConnectionStatus } from '@/hooks/use-match-socket'

/** The one match there is. */
export const MATCH_ID = 'demo'

export const CONNECTION_TEXT: Record<ConnectionStatus, string> = {
  connecting: 'Connecting…',
  live: 'Live',
  reconnecting: 'Reconnecting…',
  offline: 'Offline',
}
