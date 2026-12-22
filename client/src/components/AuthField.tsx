import type { LucideIcon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

interface Props extends ComponentProps<'input'> {
  /** Also used as the id. */
  name: string
  label: string
  /** A few words after the label. */
  labelNote?: string
  icon: LucideIcon
  /** What is wrong with the value. Takes the place of the hint. */
  problem?: ReactNode
  hint?: ReactNode
  /** Something at the right end of the field, such as a button. */
  children?: ReactNode
}

/** A form field with a label above it, an icon inside it, and a hint or problem below it. */
export function AuthField({ name, label, labelNote, icon: Icon, problem, hint, children, className, ...props }: Props) {
  const note = problem ?? hint
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>
        {label}
        {labelNote && <span className="font-normal text-muted-foreground"> ({labelNote})</span>}
      </Label>
      <div className="relative">
        <Icon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={name}
          name={name}
          aria-invalid={problem ? true : undefined}
          // Screen readers read the note together with the field.
          aria-describedby={note ? `${name}-note` : undefined}
          className={cn('h-12 bg-background pl-11', className)}
          {...props}
        />
        {children}
      </div>
      {note && (
        <div id={`${name}-note`} className={cn('text-sm', problem ? 'font-medium text-destructive-foreground' : 'text-muted-foreground')}>
          {note}
        </div>
      )}
    </div>
  )
}
