import { type FormEvent, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useAuth } from '@/auth/context'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { login, signup } from '@/lib/api'

/** The login and signup pages. They differ only in the name field and a few words. */
export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { user, setSession } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const isSignup = mode === 'signup'
  const title = isSignup ? 'Create your account' : 'Log in'

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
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
    }
  }

  // Someone who is already logged in has nothing to do here.
  if (user) return <Navigate to="/" replace />

  return (
    <main className="mx-auto max-w-sm">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="text-xl">{title}</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="grid gap-4">
            {isSignup && (
              <div className="grid gap-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" name="name" autoComplete="nickname" required maxLength={50} className="h-11" />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required className="h-11" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                required
                minLength={isSignup ? 6 : undefined}
                maxLength={128}
                aria-describedby={isSignup ? 'password-hint' : undefined}
                className="h-11"
              />
              {isSignup && (
                <p id="password-hint" className="text-sm text-muted-foreground">
                  At least 6 characters
                </p>
              )}
            </div>
            <div role="alert">{error && <p className="text-sm text-destructive-foreground">{error}</p>}</div>
            <Button type="submit" disabled={sending} className="h-11">
              {sending ? 'Please wait…' : isSignup ? 'Sign up' : 'Log in'}
            </Button>
          </form>
          <p className="mt-4 text-sm text-muted-foreground">
            {isSignup ? 'Already have an account?' : 'New here?'}{' '}
            <Link to={isSignup ? '/login' : '/signup'} className="font-medium text-primary underline">
              {isSignup ? 'Log in' : 'Create an account'}
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  )
}
