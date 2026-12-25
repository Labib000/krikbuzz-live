import { Toaster as Sonner } from 'sonner'

/**
 * Small pop-up messages, in the bottom corner so they never cover the score.
 * On phones they sit above the tabs and the chat box. The colours follow the light/dark switch.
 */
export function Toaster({ mobileBottom = '11rem' }: { mobileBottom?: string }) {
  return (
    <Sonner
      position="bottom-right"
      mobileOffset={{ bottom: mobileBottom }}
      // "!" because the library's own styles would win otherwise. Its grey is too dark to read at night.
      toastOptions={{ className: 'font-sans!', classNames: { description: 'text-muted-foreground!' } }}
      style={
        {
          '--normal-bg': 'var(--card)',
          '--normal-text': 'var(--foreground)',
          '--normal-border': 'var(--border)',
        } as React.CSSProperties
      }
    />
  )
}
