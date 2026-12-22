import { BrowserRouter, Link, Route, Routes } from 'react-router'
import { AuthProvider } from '@/auth/AuthProvider'
import { Layout } from '@/components/Layout'
import { AdminPage } from '@/pages/AdminPage'
import { AuthPage } from '@/pages/AuthPage'
import { MatchPage } from '@/pages/MatchPage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<MatchPage />} />
            {/* The keys make React start with an empty form when switching between the two. */}
            <Route path="login" element={<AuthPage key="login" mode="login" />} />
            <Route path="signup" element={<AuthPage key="signup" mode="signup" />} />
            <Route path="admin" element={<AdminPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

function NotFound() {
  return (
    <main>
      <h1 className="text-xl font-bold">Page not found</h1>
      <Link to="/" className="text-primary underline">
        Go to the live match
      </Link>
    </main>
  )
}
