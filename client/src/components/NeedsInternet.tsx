import { WifiOff } from 'lucide-react'
import { Panel } from '@/components/Panel'

/** Stands in for a section that is no use without the server. */
export function NeedsInternet({ title }: { title: string }) {
  return (
    <Panel title={title} bodyClassName="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      <WifiOff aria-hidden="true" className="size-6 text-muted-foreground" />
      <p className="font-medium">This needs the internet</p>
      <p className="text-sm text-balance text-muted-foreground">It opens by itself when you’re back online.</p>
    </Panel>
  )
}
