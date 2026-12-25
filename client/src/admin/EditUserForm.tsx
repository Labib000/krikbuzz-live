import { type AdminUserDetail, AVATARS, type UserChanges } from '@krikbuzz/shared'
import { faCircleExclamation, faSpinner } from '@fortawesome/free-solid-svg-icons'
import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { Icon } from '@/admin/Icon'
import { ModalBody, ModalFooter } from '@/admin/Modal'
import { AvatarPicker } from '@/components/AvatarPicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { changeUser } from '@/lib/api'

interface Props {
  user: AdminUserDetail
  onCancel: () => void
  onSaved: (user: AdminUserDetail) => void
}

/** Name, avatar and chat ban. If saving fails, everything stays as it was typed. */
export function EditUserForm({ user, onCancel, onSaved }: Props) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wasBanned = user.chatBannedAt !== null

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    const avatar = AVATARS.find((picture) => picture === form.get('avatar'))
    const chatBanned = form.get('canChat') === null
    if (!name) return setError('Enter a name')

    // Send only what is different, so two admins at the same time don't undo each other's changes.
    const changes: UserChanges = {}
    if (name !== user.name) changes.name = name
    if (avatar && avatar !== user.avatar) changes.avatar = avatar
    if (chatBanned !== wasBanned) changes.chatBanned = chatBanned
    if (Object.keys(changes).length === 0) return onCancel()

    setSaving(true)
    setError(null)
    try {
      const saved = await changeUser(user.id, changes)
      toast.success(changes.chatBanned === undefined ? `Saved ${saved.name}` : `${saved.name} ${chatBanned ? 'is banned from the chat' : 'can chat again'}`)
      onSaved(saved)
    } catch (err) {
      setSaving(false)
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <ModalBody>
        <div className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="user-name">Name</Label>
            <Input
              id="user-name"
              name="name"
              defaultValue={user.name}
              maxLength={50}
              autoComplete="off"
              className="bg-background"
              onChange={() => setError(null)}
            />
            <p className="text-sm wrap-anywhere text-muted-foreground">{user.email}</p>
          </div>
          <AvatarPicker initial={user.avatar} note="shown next to the name" />
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-4 transition-colors hover:bg-muted/40">
            <span>
              <span id="can-chat" className="font-medium">
                Can post in the chat
              </span>
              <span id="can-chat-note" className="mt-0.5 block text-sm text-muted-foreground">
                Turn it off to ban this fan. They can still watch and predict.
              </span>
            </span>
            <Switch name="canChat" defaultChecked={!wasBanned} aria-labelledby="can-chat" aria-describedby="can-chat-note" />
          </label>
          {/* Always present, so screen readers hear the message. The margin takes back the gap while it is empty. */}
          <div role="alert" className="empty:-mt-5">
            {error && (
              <p className="flex items-center gap-2 text-sm font-medium text-destructive-foreground">
                <Icon icon={faCircleExclamation} /> {error}
              </p>
            )}
          </div>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        {/* Not `disabled`: that would throw the keyboard focus off the button while we wait. */}
        <Button type="submit" aria-disabled={saving} className="aria-disabled:opacity-60">
          {saving && <Icon icon={faSpinner} className="animate-spin" />}
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </ModalFooter>
    </form>
  )
}
