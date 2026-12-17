import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import { BabiesProvider } from './babies'
import { AppLayout } from './components/AppLayout'
import { LoadingState } from './components/Feedback'
import { AuthPage } from './pages/AuthPage'
import { BabyAlbumPage } from './pages/BabyAlbumPage'
import { BabyDetailPage } from './pages/BabyDetailPage'
import { BabyLogPage } from './pages/BabyLogPage'
import { BabyFirstsPage } from './pages/BabyFirstsPage'
import { BabyGrowthStoryPage } from './pages/BabyGrowthStoryPage'
import { BabyWeekSheetPage } from './pages/BabyWeekSheetPage'
import { BabyRoutinePage } from './pages/BabyRoutinePage'
import { BabyWrappedPage } from './pages/BabyWrappedPage'
import { HomePage } from './pages/HomePage'
import { InvitePage } from './pages/InvitePage'
import { MusicPage } from './pages/MusicPage'
import { AdminAccessPage } from './pages/AdminAccessPage'
import { PublicAlbumSharePage } from './pages/PublicAlbumSharePage'
import { SettingsPage } from './pages/SettingsPage'
import { TokensPage } from './pages/TokensPage'

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) {
    return <LoadingState fullscreen />
  }
  if (!user) return <Navigate to="/login" replace />
  return <BabiesProvider key={user.id}>{children}</BabiesProvider>
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/invite/:token" element={<InvitePage />} />
      <Route path="/share/album/:token" element={<PublicAlbumSharePage />} />
      <Route
        element={
          <Protected>
            <AppLayout />
          </Protected>
        }
      >
        <Route path="/" element={<HomePage />} />
        <Route path="/babies/:babyId" element={<BabyDetailPage />} />
        <Route path="/babies/:babyId/log" element={<BabyLogPage />} />
        <Route path="/babies/:babyId/week" element={<BabyWeekSheetPage />} />
        <Route path="/babies/:babyId/album" element={<BabyAlbumPage />} />
        <Route path="/babies/:babyId/firsts" element={<BabyFirstsPage />} />
        <Route path="/babies/:babyId/growth-story" element={<BabyGrowthStoryPage />} />
        <Route path="/babies/:babyId/wrapped" element={<BabyWrappedPage />} />
        <Route path="/babies/:babyId/routine" element={<BabyRoutinePage />} />
        <Route path="/music" element={<MusicPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/admin" element={<AdminAccessPage />} />
        <Route path="/tokens" element={<TokensPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
