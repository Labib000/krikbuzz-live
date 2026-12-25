import { type ChatMessage, isSticker } from '@krikbuzz/shared'
import { faCircleExclamation, faSpinner, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { toast } from 'sonner'
import { formatMoment } from '@/admin/dates'
import { Icon } from '@/admin/Icon'
import { MATCH_ID } from '@/admin/match'
import { Modal, ModalBody, ModalFooter } from '@/admin/Modal'
import { Sticker } from '@/components/Sticker'
import { Button } from '@/components/ui/button'
import { deleteChat, RequestError } from '@/lib/api'

interface Props {
  /** Null: closed. */
  message: ChatMessage | null
  onClose: () => void
  onDeleted: (id: number) => void
}

/** Asks first, because a deleted message can't be brought back. */
export function DeleteMessageModal({ message, onClose, onDeleted }: Props) {
  // While the window fades out, it should still show the message it was about.
  const [shown, setShown] = useState(message)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (message && message !== shown) {
    setShown(message)
    setError(null)
  }

  /** Not while deleting, so the answer always belongs to the window that is open. */
  function close() {
    if (!deleting) onClose()
  }

  async function onDelete() {
    if (!shown || deleting) return
    setDeleting(true)
    setError(null)
    try {
      await deleteChat(MATCH_ID, shown.id)
      toast.success('Message deleted')
      onDeleted(shown.id)
      onClose()
    } catch (err) {
      if (err instanceof RequestError && err.status === 404) {
        // Another admin was faster. The result is what we wanted.
        toast.success('This message was already deleted')
        onDeleted(shown.id)
        onClose()
      } else setError(err instanceof Error ? err.message : 'Something went wrong')
    }
    setDeleting(false)
  }

  return (
    <Modal open={message !== null} onClose={close} title="Delete this message?">
      {shown && (
        <>
          <ModalBody>
            <figure className="rounded-lg border bg-muted/50 p-4">
              <figcaption className="flex justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-semibold">{shown.name}</span>
                <time dateTime={shown.ts} className="shrink-0 text-muted-foreground tabular-nums">
                  {formatMoment(shown.ts)}
                </time>
              </figcaption>
              <blockquote className="mt-2 text-sm wrap-anywhere">
                {isSticker(shown.text) ? <Sticker text={shown.text} className="w-20" /> : shown.text}
              </blockquote>
            </figure>
            <p className="mt-4 text-sm text-muted-foreground">It disappears for everyone and can’t be brought back.</p>
            <div role="alert">
              {error && (
                <p className="mt-4 flex items-center gap-2 text-sm font-medium text-destructive-foreground">
                  <Icon icon={faCircleExclamation} /> {error}
                </p>
              )}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button onClick={onDelete} aria-disabled={deleting} className="bg-wicket text-wicket-foreground hover:bg-wicket/90 aria-disabled:opacity-60">
              <Icon icon={deleting ? faSpinner : faTrashCan} className={deleting ? 'animate-spin' : undefined} />
              {deleting ? 'Deleting…' : 'Delete'}
            </Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  )
}
