import { Navigate, Route, Routes } from 'react-router'
import { AdminLayout } from '@/admin/AdminLayout'
import { ChatPage } from '@/admin/ChatPage'
import { MatchControlPage } from '@/admin/MatchControlPage'
import { OverviewPage } from '@/admin/OverviewPage'
import { OVERVIEW } from '@/admin/pages'
import { UsersPage } from '@/admin/UsersPage'

/** Every page under /admin. The build puts all of this in a file of its own (see pages/AdminPage.tsx). */
export default function AdminApp() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<Navigate to={OVERVIEW.to} replace />} />
        <Route path="overview" element={<OverviewPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="match" element={<MatchControlPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

function NotFound() {
  return (
    <>
      <title>Page not found | Admin | Krikbuzz Live</title>
      <p className="text-muted-foreground">There is no admin page at this address. Choose one from the menu.</p>
    </>
  )
}
