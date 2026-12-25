import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { type ReactNode, useRef } from 'react'
import { Icon } from '@/admin/Icon'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  /** A tap next to the window doesn't close it, so nothing that was typed gets lost. */
  keepOpen?: boolean
  /** Usually a ModalBody and a ModalFooter. */
  children: ReactNode
}

/** A window over the page. On phones it comes up from the bottom, where the thumb is. */
export function Modal({ open, onClose, title, keepOpen = false, children }: Props) {
  // Many buttons can open the same window, so remember which one it was and give the focus back to it.
  const opener = useRef<Element | null>(null)
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        onOpenAutoFocus={() => {
          opener.current = document.activeElement
        }}
        onCloseAutoFocus={() => {
          // The button can be gone, for example next to a message that was just deleted. Then start at the page itself.
          const next = opener.current?.isConnected ? opener.current : document.getElementById('main')
          if (next instanceof HTMLElement) next.focus()
        }}
        onPointerDownOutside={(event) => keepOpen && event.preventDefault()}
        className="inset-x-0 bottom-0 max-h-[calc(100dvh-1rem)] rounded-t-2xl border-t max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=open]:slide-in-from-bottom sm:top-1/2 sm:bottom-auto sm:mx-auto sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-y-1/2 sm:rounded-xl sm:border sm:data-[state=closed]:fade-out-0 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:fade-in-0 sm:data-[state=open]:zoom-in-95"
      >
        <div className="flex shrink-0 items-center justify-between border-b py-2 pr-2 pl-4 sm:pl-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close">
              <Icon icon={faXmark} className="size-5" />
            </Button>
          </DialogClose>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  )
}

/** The part that scrolls when there isn't enough room. */
export function ModalBody({ children }: { children: ReactNode }) {
  return <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
}

/** The buttons. They always stay in view. */
export function ModalFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 gap-2 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))] *:flex-1 sm:justify-end sm:px-6 sm:*:flex-none">
      {children}
    </div>
  )
}
