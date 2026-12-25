import type { AdminStatus } from '@krikbuzz/shared'
import { useOutletContext } from 'react-router'
import type { usePolling } from '@/admin/use-polling'

export type StatusState = ReturnType<typeof usePolling<AdminStatus>>

/** The live numbers. The frame asks for them once for every page, because the menu shows one of them too. */
export const useStatus = () => useOutletContext<StatusState>()
