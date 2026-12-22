import { Eye, EyeOff } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useAuth } from '@/auth/context'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { login, RequestError, signup } from '@/lib/api'

/** The login and signup pages. They differ only in the name field and a few words. */
export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { user, setSession } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const isSignup = mode === 'signup'
  const title = isSignup ? 'Create your account' : 'Log in'

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const field = (name: string) => String(form.get(name) ?? '')
    const credentials = { email: field('email'), password: field('password') }
    setSending(true)
    setError(null)
    try {
      setSession(isSignup ? await signup({ ...credentials, name: field('name') }) : await login(credentials))
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setSending(false)
      // Go to the field to correct: 409 is an email already in use, 401 a wrong email or password.
      const status = err instanceof RequestError ? err.status : 0
      if (status === 409) formElement.querySelector<HTMLInputElement>('#email')?.focus()
      if (status === 401) formElement.querySelector<HTMLInputElement>('#password')?.focus()
    }
  }

  // Someone who is already logged in has nothing to do here.
  if (user) return <Navigate to="/" replace />

  return (
    // Fills the screen below the header, which is 3.5rem high plus a 1px border.
    <main id="main" className="flex min-h-[calc(100svh-3.5rem-1px)] flex-col lg:grid lg:grid-cols-2">
      <title>{`${isSignup ? 'Sign up' : 'Log in'} | Krikbuzz Live`}</title>

      {/* On small screens the photo is a banner, and only when the screen is tall enough for the form too.
          There the words sit on sunlit grass, so the photo is darkened to keep them readable. */}
      <div className="dark relative hidden h-28 shrink-0 overflow-hidden md:h-56 lg:block lg:h-auto [@media(min-height:44rem)]:block">
        <img
          src="/images/ball-1400.webp"
          srcSet="/images/ball-800.webp 800w, /images/ball-1400.webp 1400w"
          sizes="(min-width: 64rem) 75vw, 100vw"
          alt=""
          className="absolute inset-0 size-full object-cover object-[100%_45%] brightness-60 lg:object-right lg:brightness-100"
        />
        <p className="relative p-4 font-display text-2xl leading-none font-bold text-foreground md:p-8 md:text-5xl lg:p-12 lg:text-6xl xl:text-7xl">
          Every ball,
          <br />
          as it happens.
        </p>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6 md:py-10 lg:justify-center">
        <h1 className="font-display text-3xl font-bold md:text-4xl">{title}</h1>
        <p className="mt-1 text-muted-foreground">
          {isSignup ? 'Already have an account?' : 'New here?'}{' '}
          <Link
            to={isSignup ? '/login' : '/signup'}
            className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
          >
            {isSignup ? 'Log in' : 'Create an account'}
          </Link>
        </p>

        <form onSubmit={onSubmit} aria-describedby="form-error" className="mt-3 grid gap-4">
          {isSignup && (
            <div className="grid gap-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" autoComplete="nickname" required maxLength={50} />
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                required
                minLength={isSignup ? 6 : undefined}
                maxLength={128}
                aria-describedby={isSignup ? 'password-hint' : undefined}
                className="pr-12"
              />
              {/* type="button", or a click would submit the form. */}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 text-muted-foreground"
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </Button>
            </div>
            {isSignup && (
              <p id="password-hint" className="text-sm text-muted-foreground">
                At least 6 characters
              </p>
            )}
          </div>
          {/* Always present, so screen readers announce the error when it appears. */}
          <div id="form-error" role="alert" className="empty:hidden">
            {error && <p className="text-sm font-medium text-destructive-foreground">{error}</p>}
          </div>
          {/* Not `disabled`: that would throw the keyboard focus off the button while we wait. */}
          <Button type="submit" size="lg" aria-disabled={sending} className="aria-disabled:opacity-60">
            {sending ? 'Please wait…' : isSignup ? 'Sign up' : 'Log in'}
          </Button>
        </form>
      </div>
    </main>
  )
}
