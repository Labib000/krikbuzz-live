import type { AdminUserDetail } from '@krikbuzz/shared'
import { faBan, faCircleExclamation, faCommentDots, faSpinner } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { toast } from 'sonner'
import { formatMoment } from '@/admin/dates'
import { Icon } from '@/admin/Icon'
import { Modal, ModalBody, ModalFooter } from '@/admin/Modal'
import { LoadUser, UserHeader } from '@/admin/UserModal'
import { Button } from '@/components/ui/button'
import { changeUser } from '@/lib/api'

interface Props {
  /** The number of the user. Null: closed. */
  userId: number | null
  onClose: () => void
  onSaved: (user: AdminUserDetail) => void
}

/** Asks before banning someone from the chat, or before allowing them again. */
export function BanModal({ userId, onClose, onSaved }: Props) {
  // While the window fades out, it should still show the user it was about.
  const [shown, setShown] = useState(userId)
  const [saving, setSaving] = useState(false)
  if (userId !== null && userId !== shown) setShown(userId)
  const close = () => !saving && onClose()

  return (
    <Modal open={userId !== null} onClose={close} title="Chat ban">
      {shown !== null && (
        <LoadUser key={shown} id={shown}>
          {(user) => (
            <Question
              user={user}
              saving={saving}
              setSaving={setSaving}
              onCancel={close}
              onSaved={(saved) => {
                onSaved(saved)
                onClose()
              }}
            />
          )}
        </LoadUser>
      )}
    </Modal>
  )
}

interface QuestionProps {
  user: AdminUserDetail
  saving: boolean
  setSaving: (saving: boolean) => void
  onCancel: () => void
  onSaved: (user: AdminUserDetail) => void
}

function Question({ user, saving, setSaving, onCancel, onSaved }: QuestionProps) {
  const [error, setError] = useState<string | null>(null)
  const isBanned = user.chatBannedAt !== null

  async function onConfirm() {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      const saved = await changeUser(user.id, { chatBanned: !isBanned })
      toast.success(`${saved.name} ${isBanned ? 'can chat again' : 'is banned from the chat'}`)
      onSaved(saved)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
    setSaving(false)
  }

  return (
    <>
      <ModalBody>
        <UserHeader user={user} />
        <p className="mt-5 text-sm">
          {isBanned
            ? `Banned since ${formatMoment(user.chatBannedAt!)}. Allow this fan to post in the chat again?`
            : 'Ban this fan from the chat? It counts from their next message. They can still watch and predict, and you can undo it at any time.'}
        </p>
        <div role="alert">
          {error && (
            <p className="mt-4 flex items-center gap-2 text-sm font-medium text-destructive-foreground">
              <Icon icon={faCircleExclamation} /> {error}
            </p>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          onClick={onConfirm}
          aria-disabled={saving}
          className={isBanned ? 'aria-disabled:opacity-60' : 'bg-wicket text-wicket-foreground hover:bg-wicket/90 aria-disabled:opacity-60'}
        >
          <Icon icon={saving ? faSpinner : isBanned ? faCommentDots : faBan} className={saving ? 'animate-spin' : undefined} />
          {saving ? 'Saving…' : isBanned ? 'Allow chat' : 'Ban from chat'}
        </Button>
      </ModalFooter>
    </>
  )
}
