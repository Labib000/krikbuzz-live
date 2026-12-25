import { BrowserRouter, Route, Routes } from 'react-router'
import { AuthProvider } from '@/auth/AuthProvider'
import { Layout } from '@/components/Layout'
import { AdminPage } from '@/pages/AdminPage'
import { AuthPage } from '@/pages/AuthPage'
import { CreditsPage } from '@/pages/CreditsPage'
import { MatchPage } from '@/pages/MatchPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<MatchPage />} />
            <Route path="login" element={<AuthPage mode="login" />} />
            <Route path="signup" element={<AuthPage mode="signup" />} />
            <Route path="credits" element={<CreditsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          {/* Has a frame of its own, with a sidebar. */}
          <Route path="admin/*" element={<AdminPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
